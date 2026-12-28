// Inline script for the root layout. Each shell view fades in as it mounts, so a page that replaces a
// skeleton would fade in again from blank. This lets the page pick up the skeleton's fade where it had
// reached: a skeleton shown for the whole fade hands over a page at full opacity, and one swapped out
// before it painted (a quick client navigation) still lets the page fade in instead of cutting in.
// It must run as the HTML is parsed: on a hard load the server streams the page in place of the
// skeleton before React hydrates, so an effect would attach too late. The root layout renders once
// per document, so one observer serves every later client navigation as well.
// It belongs in <head>: placed ahead of the theme script in <body>, it let Chrome paint one white
// frame on dark hard loads before the theme script had set the dark class.
// A skeleton's removal and its page's insertion arrive in one batch of records (one React commit, or
// one streamed swap), before the page paints. Elapsed time counts from when the observer saw the
// skeleton inserted, which is at most a frame before its fade starts. A skeleton that replaces another
// (the shell's, then the route's own on a hard load) starts its count where the first had reached.
export const SKELETON_HANDOFF_SCRIPT = `(function () {
  var shown = new WeakMap();
  new MutationObserver(function (records) {
    var now = performance.now(), replaced = new Map();
    records.forEach(function (r) {
      r.removedNodes.forEach(function (n) { if (shown.has(n)) replaced.set(r.target, now - shown.get(n)); });
    });
    records.forEach(function (r) {
      r.addedNodes.forEach(function (n) {
        if (n.nodeType !== 1) return;
        var elapsed = replaced.get(r.target);
        if (n.hasAttribute("data-skeleton")) shown.set(n, now - (elapsed || 0));
        if (elapsed !== undefined) n.getAnimations().forEach(function (a) { a.currentTime = Math.max(Number(a.currentTime) || 0, elapsed); });
      });
    });
  }).observe(document.documentElement, { childList: true, subtree: true });
})();`;
