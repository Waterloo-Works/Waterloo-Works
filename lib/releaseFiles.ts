/** The part of a Workers KV namespace this uses. */
export interface ReleaseFileStore {
  getWithMetadata(key: string, type: "arrayBuffer"): Promise<{ value: ArrayBuffer | null; metadata: unknown }>;
}

/** Next puts a content hash or the build's id in every path under here, so one path never means two files. */
export const builtFiles = "/_next/static/";

function fileKey(request: Request) {
  if (request.method !== "GET") return undefined;
  const { pathname, searchParams } = new URL(request.url);
  try {
    // `next/image` asks for a picture through one address, which names the file in `url`.
    const path = decodeURIComponent(pathname === "/_next/image" ? searchParams.get("url") ?? "" : pathname);
    return /\.\w+$/.test(path) ? path : undefined;
  } catch {
    // Not valid percent-encoding, so no stored file has this address.
    return undefined;
  }
}

async function storedFile(key: string, store: ReleaseFileStore) {
  try {
    const { value, metadata } = await store.getWithMetadata(key, "arrayBuffer");
    if (!value) return undefined;
    const { type } = metadata as { type: string };
    // The caching Cloudflare gives a release's own files.
    return new Response(value, { headers: { "content-type": type, "cache-control": "public, max-age=0, must-revalidate" } });
  } catch (error) {
    console.error("Could not read a stored release file", key, error);
    return undefined;
  }
}

/**
 * Answers for a file this release does not have but another one does. Cloudflare serves a release's own files
 * before the Worker runs, so a file request that gets here is for some other release's file, or for none.
 */
export async function withStoredFiles(request: Request, store: ReleaseFileStore, site: () => Promise<Response>) {
  const key = fileKey(request);
  if (!key) return site();
  if (new URL(request.url).pathname.startsWith(builtFiles)) return (await storedFile(key, store)) ?? site();
  // A route can take over a removed public file's address, and `next/image` requests come here even for a file this
  // release has, so the site answers first.
  const response = await site();
  return response.status === 404 ? (await storedFile(key, store)) ?? response : response;
}
