import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MissingHyperdriveBindingError,
  RequestScope,
  readHyperdriveConnectionString,
  resolveBackend,
  type RuntimeContext,
} from "./hyperdrive.ts";

function makeContext(
  connectionString?: string,
): RuntimeContext & { runDeferred: () => Promise<void> } {
  const deferred: Array<() => Promise<void>> = [];
  return {
    key: {},
    env: connectionString ? { HYPERDRIVE: { connectionString } } : {},
    defer: (task) => deferred.push(task),
    runDeferred: async () => {
      for (const task of deferred.splice(0)) await task();
    },
  };
}

test("reads the Hyperdrive connection string and ignores blanks", () => {
  assert.equal(
    readHyperdriveConnectionString({ HYPERDRIVE: { connectionString: " postgres://h" } }),
    "postgres://h",
  );
  assert.equal(readHyperdriveConnectionString({ HYPERDRIVE: { connectionString: "  " } }), null);
  assert.equal(readHyperdriveConnectionString({}), null);
  assert.equal(readHyperdriveConnectionString(null), null);
});

test("production request with the binding selects the request backend", () => {
  const ctx = makeContext("postgres://hyperdrive");
  assert.deepEqual(
    resolveBackend({ context: ctx, isProduction: true, isBuildPhase: false }),
    { kind: "request", connectionString: "postgres://hyperdrive" },
  );
});

test("missing HYPERDRIVE fails closed in production, never raw fallback", () => {
  const noBinding = makeContext();
  assert.throws(
    () => resolveBackend({ context: noBinding, isProduction: true, isBuildPhase: false }),
    MissingHyperdriveBindingError,
  );
  assert.throws(
    () => resolveBackend({ context: null, isProduction: true, isBuildPhase: false }),
    MissingHyperdriveBindingError,
  );
});

test("build phase and next dev keep the DATABASE_URL path", () => {
  assert.equal(
    resolveBackend({ context: makeContext(), isProduction: true, isBuildPhase: true }).kind,
    "legacy",
  );
  assert.equal(
    resolveBackend({ context: null, isProduction: false, isBuildPhase: false }).kind,
    "legacy",
  );
  assert.equal(
    resolveBackend({ context: makeContext(), isProduction: false, isBuildPhase: false }).kind,
    "legacy",
  );
});

function makeScope(initialContext: RuntimeContext | null) {
  let context = initialContext;
  let created = 0;
  const disposed: string[] = [];
  const scope = new RequestScope<string>({
    getContext: () => context,
    createSession: (connectionString) => {
      created += 1;
      const id = created;
      return {
        client: `session:${id}:${connectionString}`,
        dispose: async () => {
          disposed.push(`session:${id}`);
        },
      };
    },
    createLegacySession: () => ({
      client: "legacy",
      dispose: async () => void disposed.push("legacy"),
    }),
    isProduction: true,
    isBuildPhase: false,
  });
  return { scope, setContext: (c: RuntimeContext | null) => (context = c), stats: () => ({ created, disposed }) };
}

test("repeated calls within one request reuse one session", () => {
  const ctx = makeContext("postgres://a");
  const { scope, stats } = makeScope(ctx);
  const first = scope.getSession();
  const second = scope.getSession();
  assert.equal(first.client, second.client);
  assert.equal(stats().created, 1);
});

test("independent requests get independent sessions, disposed via waitUntil", async () => {
  const ctxA = makeContext("postgres://a");
  const ctxB = makeContext("postgres://b");
  const { scope, setContext, stats } = makeScope(ctxA);

  const a = scope.getSession();
  setContext(ctxB);
  const b = scope.getSession();
  assert.notEqual(a.client, b.client);
  assert.equal(stats().created, 2);

  // Built clients are only disposed after the response has been sent.
  assert.equal(stats().disposed.length, 0);
  await ctxA.runDeferred();
  await ctxB.runDeferred();
  assert.deepEqual(stats().disposed.sort(), ["session:1", "session:2"]);
});

test("a disposed request does not leak into the next request", async () => {
  const ctxA = makeContext("postgres://a");
  const ctxB = makeContext("postgres://b");
  const { scope, setContext, stats } = makeScope(ctxA);
  scope.getSession();
  await ctxA.runDeferred();

  setContext(ctxB);
  scope.getSession();
  assert.equal(stats().created, 2);
  assert.equal(stats().disposed.length, 1);
});

test("legacy path is a single shared client and never throws in production", () => {
  const { scope } = makeScope(null);
  // Null context in production fails closed, so exercise the build-phase switch.
  const buildScope = new RequestScope<string>({
    getContext: () => null,
    createSession: () => assert.fail("must not create a request session"),
    createLegacySession: () => ({ client: "legacy", dispose: async () => {} }),
    isProduction: true,
    isBuildPhase: true,
  });
  assert.equal(buildScope.getSession().client, "legacy");

  assert.throws(() => scope.getSession(), MissingHyperdriveBindingError);
});
