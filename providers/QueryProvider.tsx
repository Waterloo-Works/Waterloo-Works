"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode, useEffect, useState } from "react";
import { registerSavedMarkReset } from "@/lib/jobs/savedMarks";

export default function QueryProvider({ children }: { children: ReactNode }) {
  // One client per browser tab
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );
  useEffect(() => registerSavedMarkReset(() => {
    client.removeQueries({ queryKey: ["bookmarks"] });
  }), [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

