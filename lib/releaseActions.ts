/** The part of Next's `server-reference-manifest.json`, its list of a build's server actions, that this uses. */
export interface ActionManifest {
  node: Record<string, { filename: string; exportedName: string }>;
}

/** The part of a Workers KV namespace this uses. */
export interface ReleaseActionStore {
  get(key: string): Promise<string | null>;
}

/** Where the store keeps each action's name, by the id a release gave it. */
export const storedActions = "/_actions/";

/**
 * Names each action by its file and export, which outlast a build. Next's ids do not: they depend on a key made for
 * the build and on the folder it ran in, so a fixed NEXT_SERVER_ACTIONS_ENCRYPTION_KEY does not keep them either.
 * Next names an action written inside a component by its place in the file, which a later release can give to another
 * action, so those are left out.
 */
export function actionNames({ node }: ActionManifest) {
  return Object.entries(node)
    .filter(([, { exportedName }]) => !exportedName.startsWith("$$"))
    .map(([id, { filename, exportedName }]) => ({ id, name: `${filename}#${exportedName}` }));
}

async function actionHere(id: string, store: ReleaseActionStore, manifest: ActionManifest) {
  if (!/^[0-9a-f]{42}$/.test(id)) return undefined;
  try {
    const name = await store.get(storedActions + id);
    // An id starts with a byte for the arguments its action takes. An action that now takes others is not the same one.
    return actionNames(manifest).find(action => action.name === name && action.id.slice(0, 2) === id.slice(0, 2))?.id;
  } catch (error) {
    console.error("Could not read a stored action name", id, error);
    return undefined;
  }
}

/**
 * Lets a page from another release call this release's server actions. Without a match, Next answers that it does not
 * know the action, and the page says to reload.
 */
export async function withStoredActions(
  request: Request, store: ReleaseActionStore, manifest: ActionManifest, site: (request: Request) => Promise<Response>,
) {
  const id = request.headers.get("next-action");
  if (!id || Object.hasOwn(manifest.node, id)) return site(request);
  const action = await actionHere(id, store, manifest);
  if (!action) return site(request);
  const headers = new Headers(request.headers);
  headers.set("next-action", action);
  // After an action that changes data, Next also sends the page drawn again, for scripts the calling page does not
  // have. With this header it sends only the action's result.
  headers.set("x-action-forwarded", "1");
  const response = await site(new Request(request, { headers }));
  if (!response.headers.has("x-action-redirect")) return response;
  // A redirect still brings the next page drawn. Without it, the browser loads that page in full from this release.
  const redirect = new Response(null, response);
  redirect.headers.set("content-type", "text/plain");
  return redirect;
}
