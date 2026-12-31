import type { ReactNode } from "react";

// The page is a client component, and Next reads a tab title only from a server file.
export const metadata = { title: "Edit profile | Waterloo.app" };

export default function EditProfileLayout({ children }: { children: ReactNode }) {
  return children;
}
