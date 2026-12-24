"use client";

import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";

const SignedIn = createContext(false);

// Lets a loading view draw what the page will show for this visitor, such as Saved's sign-in panel.
export const useSignedIn = () => useContext(SignedIn);

// Each route's loading view and page mount as direct children here, and each fades in on arrival.
// A page that replaces a skeleton skips its fade: the skeleton already has the page's layout, and
// fading the page in from blank would flash the background between the two.
export function ShellViews({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const views = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // React swaps a loading view for its page in one commit, so its removal and the page's insertion
    // arrive in the same batch, before the page is painted.
    const observer = new MutationObserver(records => {
      const replacedSkeleton = records.some(record => [...record.removedNodes]
        .some(node => node instanceof HTMLElement && node.hasAttribute("data-skeleton")));
      if (!replacedSkeleton) return;
      for (const record of records) for (const node of record.addedNodes)
        if (node instanceof HTMLElement) for (const animation of node.getAnimations()) animation.finish();
    });
    observer.observe(views.current!, { childList: true });
    return () => observer.disconnect();
  }, []);

  return (
    <SignedIn.Provider value={signedIn}>
      <div ref={views} data-glisse-backdrop="" className="min-w-0 flex-1 motion-safe:[&>*]:animate-view-in">{children}</div>
    </SignedIn.Provider>
  );
}
