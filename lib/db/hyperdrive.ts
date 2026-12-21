/**
 * Request-scoped database runtime for the Cloudflare Worker.
 *
 * The Worker reads its connection string from the `HYPERDRIVE` binding that
 * OpenNext exposes through `getCloudflareContext()`. Each request gets its own
 * client, kept for that request only and disposed once the response has been
 * sent (Next.js `after()`). No Hyperdrive client is cached across requests.
 *
 * This module is intentionally dependency-free so the selection rules can be
 * unit-tested without installing Prisma or the Cloudflare SDK.
 */

export const HYPERDRIVE_BINDING = "HYPERDRIVE";

export class MissingHyperdriveBindingError extends Error {
  constructor() {
    super(
      'Missing required Cloudflare Hyperdrive binding "HYPERDRIVE". ' +
        "Refusing to fall back to the raw DATABASE_URL socket because that path " +
        "is known to fail in production. Attach the Hyperdrive binding before " +
        "serving traffic.",
    );
    this.name = "MissingHyperdriveBindingError";
  }
}

/** Reads `env.HYPERDRIVE.connectionString`, returning null when absent or blank. */
export function readHyperdriveConnectionString(env: unknown): string | null {
  if (!env || typeof env !== "object") return null;

  const binding = (env as Record<string, unknown>)[HYPERDRIVE_BINDING];
  if (!binding || typeof binding !== "object") return null;

  const connectionString = (binding as Record<string, unknown>).connectionString;
  if (typeof connectionString !== "string") return null;

  const trimmed = connectionString.trim();
  return trimmed === "" ? null : trimmed;
}

/** The Cloudflare request context, or null when not handling a Worker request. */
export type RuntimeContext = {
  /** Stable per-request identity; used as the WeakMap key. */
  key: object;
  /** Worker bindings. */
  env: unknown;
  /** Schedules a callback to run after the response has been sent. */
  defer: (task: () => Promise<void>) => void;
};

export type Backend =
  | { kind: "request"; connectionString: string }
  | { kind: "legacy"; reason: string };

export type ResolveInputs = {
  context: RuntimeContext | null;
  isProduction: boolean;
  isBuildPhase: boolean;
};

/**
 * Decides which connection path a request may use.
 *
 * In a production Worker request the binding is mandatory: missing or blank
 * throws instead of falling back to the raw socket. The build phase and
 * Node-only runs keep using `DATABASE_URL`, matching the previous behavior,
 * and `next dev` may run without the binding.
 */
export function resolveBackend(input: ResolveInputs): Backend {
  if (input.isBuildPhase) {
    return { kind: "legacy", reason: "build-phase" };
  }

  if (!input.context) {
    // A production Worker request that cannot even see its context must not
    // paper over the gap with the raw socket.
    if (input.isProduction) {
      throw new MissingHyperdriveBindingError();
    }
    return { kind: "legacy", reason: "no-cloudflare-context" };
  }

  const connectionString = readHyperdriveConnectionString(input.context.env);
  if (!connectionString) {
    if (input.isProduction) {
      throw new MissingHyperdriveBindingError();
    }
    return { kind: "legacy", reason: "no-binding-non-production" };
  }
  return { kind: "request", connectionString };
}

export type ClientSession<T> = {
  client: T;
  dispose: () => Promise<void>;
};

export type RequestScopeConfig<T> = {
  getContext: () => RuntimeContext | null;
  createSession: (connectionString: string) => ClientSession<T>;
  createLegacySession: () => ClientSession<T>;
  isProduction: boolean;
  isBuildPhase: boolean;
};

export class RequestScope<T> {
  private readonly sessions = new WeakMap<object, ClientSession<T>>();
  private legacySession: ClientSession<T> | null = null;
  private readonly config: RequestScopeConfig<T>;

  constructor(config: RequestScopeConfig<T>) {
    this.config = config;
  }

  /** Returns the session for the current request, creating it on first use. */
  getSession(): ClientSession<T> {
    const context = this.config.getContext();
    const backend = resolveBackend({
      context,
      isProduction: this.config.isProduction,
      isBuildPhase: this.config.isBuildPhase,
    });

    if (backend.kind === "legacy") {
      return this.getLegacySession();
    }

    // `resolveBackend` only returns a request backend when context is present.
    const requestContext = context as RuntimeContext;
    const key = requestContext.key;
    const existing = this.sessions.get(key);
    if (existing) return existing;

    const session = this.config.createSession(backend.connectionString);
    this.sessions.set(key, session);
    // Defer cleanup until after the response so the same request keeps one
    // pool for all of its queries and the next request never inherits it.
    requestContext.defer(async () => {
      this.sessions.delete(key);
      await session.dispose();
    });
    return session;
  }

  /** Node-only path: one shared client, matching the previous module cache. */
  private getLegacySession(): ClientSession<T> {
    if (!this.legacySession) {
      this.legacySession = this.config.createLegacySession();
    }
    return this.legacySession;
  }
}
