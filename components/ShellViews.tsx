"use client";

import { createContext, useContext, type ReactNode } from "react";

const SignedIn = createContext(false);

// Lets a loading view draw what the page will show for this visitor, such as Saved's sign-in panel.
export const useSignedIn = () => useContext(SignedIn);

// Each route's loading view and page mount as direct children here, and each fades in on arrival.
// A page that replaces a skeleton continues the skeleton's fade instead of starting again from blank
// (SKELETON_HANDOFF_SCRIPT in lib/skeletonHandoff.ts, run by the root layout).
export function ShellViews({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  return (
    <SignedIn.Provider value={signedIn}>
      <div data-glisse-backdrop="" className="min-w-0 flex-1 motion-safe:[&>*]:animate-view-in">{children}</div>
    </SignedIn.Provider>
  );
}
