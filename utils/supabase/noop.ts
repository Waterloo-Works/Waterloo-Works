import type { SupabaseClient } from "@supabase/supabase-js";

const notConfigured = {
  message: "Supabase is not configured",
  name: "AuthApiError",
  status: 0,
};

function ok<T>(data: T): Promise<{ data: T; error: null }> {
  return Promise.resolve({ data, error: null });
}

function fail<T>(data: T): Promise<{ data: T; error: typeof notConfigured }> {
  return Promise.resolve({ data, error: notConfigured });
}

/** Chainable query builder that resolves to an empty error result when awaited. */
function createQuery(): unknown {
  const proxy: unknown = new Proxy(function query() {}, {
    get(_target, prop) {
      if (prop === "then") {
        return (
          resolve: (value: { data: null; error: typeof notConfigured }) => void,
          reject?: (reason: unknown) => void,
        ) => fail(null).then(resolve, reject);
      }
      return () => proxy;
    },
    apply() {
      return proxy;
    },
  });
  return proxy;
}

function storageBucket() {
  return {
    upload: () => fail(null),
    remove: () => fail(null),
    download: () => fail(null),
    list: () => fail([]),
    createSignedUrl: () => fail(null),
    getPublicUrl: () => ({ data: { publicUrl: "" } }),
    move: () => fail(null),
    copy: () => fail(null),
  };
}

const auth = {
  getSession: () => ok({ session: null }),
  getUser: () => ok({ user: null }),
  getClaims: () => ok(null),
  signOut: () => ok(null),
  signInWithPassword: () => fail({ user: null, session: null }),
  signInWithOAuth: () => fail({ provider: null, url: null }),
  signUp: () => fail({ user: null, session: null }),
  resetPasswordForEmail: () => fail({}),
  updateUser: () => fail({ user: null }),
  exchangeCodeForSession: () => fail({ session: null, user: null }),
  verifyOtp: () => fail({ session: null, user: null }),
  onAuthStateChange: () => ({
    data: {
      subscription: {
        id: "noop",
        unsubscribe: () => {},
      },
    },
  }),
};

/**
 * Stand-in client used when NEXT_PUBLIC_SUPABASE_URL or
 * NEXT_PUBLIC_SUPABASE_ANON_KEY is missing. Auth reads look signed out.
 * Mutations resolve with an error instead of throwing.
 *
 * One instance per module so client effects that depend on client identity
 * (SessionProvider) do not resubscribe on every render.
 */
let noopClient: SupabaseClient | null = null;

export function createNoopSupabaseClient(): SupabaseClient {
  if (noopClient) return noopClient;
  const client = {
    auth,
    storage: { from: () => storageBucket() },
    from: () => createQuery(),
    rpc: () => fail(null),
    channel: () => ({
      on: () => ({ subscribe: () => ({ unsubscribe: () => {} }) }),
      subscribe: () => ({ unsubscribe: () => {} }),
    }),
    removeChannel: () => ok("ok"),
  };
  noopClient = client as unknown as SupabaseClient;
  return noopClient;
}
