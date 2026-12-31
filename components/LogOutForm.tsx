"use client";

import type { ReactNode } from "react";
import { logOut } from "@/lib/auth/logOut";

type LogOutFormProps = { action: () => Promise<void>; className?: string; children: ReactNode };

export function LogOutForm({ action, className, children }: LogOutFormProps) {
  return <form action={() => logOut(action)} className={className}>{children}</form>;
}
