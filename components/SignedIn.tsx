"use client";

import { createContext, useContext, type ReactNode } from "react";

const SignedIn = createContext(false);

// Lets a loading view draw what the page will show for this visitor, such as Saved's sign-in panel.
export const useSignedIn = () => useContext(SignedIn);

// Renders no element of its own. The shell's views element stays in the server layout: drawn by this
// client component, it failed to hydrate whenever its streamed children arrived a moment late (React
// claimed it twice on replay), and React then rebuilt the whole shell, so the page faded in again.
export function SignedInProvider({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  return <SignedIn.Provider value={signedIn}>{children}</SignedIn.Provider>;
}
