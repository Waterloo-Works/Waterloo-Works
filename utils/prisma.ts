import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { after } from "next/server";
import {
  RequestScope,
  type ClientSession,
  type RuntimeContext,
} from "@/lib/db/request-scope";

const globalForPrisma = global as unknown as {
  prisma?: PrismaClient;
  prismaRequestScope?: RequestScope<PrismaClient>;
};

function createPrismaClient(connectionString: string | undefined): {
  client: PrismaClient;
  dispose: () => Promise<void>;
} {
  const adapter = new PrismaPg({ connectionString });
  const client = new PrismaClient({ adapter });
  return {
    client,
    dispose: async () => {
      // Prisma owns the adapter passed to it and disposes it from $disconnect.
      await client.$disconnect();
    },
  };
}

const isProduction = process.env.NODE_ENV === "production";
const isBuildPhase = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;

/** Reads the per-request OpenNext context; null outside a Worker request. */
function readRuntimeContext(): RuntimeContext | null {
  try {
    const { env, ctx } = getCloudflareContext();
    return {
      key: ctx,
      env,
      // `after` runs once the response is sent, so the request keeps one pool
      // for all of its queries and the next request starts clean.
      defer: (task) => after(task),
    };
  } catch {
    return null;
  }
}

function requestScope(): RequestScope<PrismaClient> {
  if (globalForPrisma.prismaRequestScope) return globalForPrisma.prismaRequestScope;

  const scope = new RequestScope<PrismaClient>({
    getContext: readRuntimeContext,
    createSession: (connectionString): ClientSession<PrismaClient> => {
      const { client, dispose } = createPrismaClient(connectionString);
      return { client, dispose };
    },
    createLegacySession: (): ClientSession<PrismaClient> => {
      const { client } = createPrismaClient(process.env.DATABASE_URL);
      // The Node-only client lives for the process, as before.
      return { client, dispose: async () => {} };
    },
    isProduction,
    isBuildPhase,
  });

  globalForPrisma.prismaRequestScope = scope;
  return scope;
}

/**
 * A Prisma proxy that resolves the backing client per call.
 *
 * Worker requests get a request-scoped Hyperdrive client. Node-side callers
 * (dev, scripts, build) keep the previous single `DATABASE_URL` client. The
 * proxy only forwards a fixed allowlist of model namespaces, so a query can
 * never escape to another property on the underlying client.
 */
const ALLOWED_MODELS = new Set([
  "user",
  "userProfile",
  "job",
  "jobAttachment",
  "application",
  "bookmark",
  "jobAlert",
  "notification",
  "blog",
  "resource",
  "company",
  "directoryMember", "emailProof", "listingToken", "mailLimit", "feedback",
]);

const ALLOWED_CLIENT_METHODS = new Set([
  "$queryRaw",
  "$executeRaw",
  "$transaction",
]);

function makePrismaProxy(): PrismaClient {
  return new Proxy({} as PrismaClient, {
    get(_target, prop, receiver) {
      if (typeof prop !== "string") return undefined;
      if (ALLOWED_CLIENT_METHODS.has(prop)) {
        const client = requestScope().getSession().client;
        const fn = (client as unknown as Record<string, unknown>)[prop];
        return typeof fn === "function" ? fn.bind(client) : fn;
      }
      if (!ALLOWED_MODELS.has(prop)) {
        return Reflect.get({}, prop, receiver);
      }
      return new Proxy({} as Record<string, unknown>, {
        get(_modelTarget, method) {
          if (typeof method !== "string") return undefined;
          const client = requestScope().getSession().client;
          const model = (client as unknown as Record<string, unknown>)[prop];
          if (!model || typeof model !== "object") return undefined;
          const fn = (model as Record<string, unknown>)[method];
          return typeof fn === "function" ? fn.bind(model) : fn;
        },
      });
    },
  });
}

function getPrisma(): PrismaClient {
  if (isBuildPhase || !isProduction) {
    // Node dev/build/scripts: preserve the module-level cache.
    if (!globalForPrisma.prisma) {
      globalForPrisma.prisma = createPrismaClient(process.env.DATABASE_URL).client;
    }
    return globalForPrisma.prisma;
  }
  return makePrismaProxy();
}

export const prisma = getPrisma();
