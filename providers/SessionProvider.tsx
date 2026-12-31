"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/client";
import { useRouter } from "next/navigation";
import { ENABLE_AUTO_REDIRECTS } from "@/lib/config";
import { accountIdFromAuthCookie } from "@/lib/jobs/accountCookie";
import { resetSavedMarks } from "@/lib/jobs/savedMarks";
import { authCookieName } from "@/utils/supabase/env";
import posthog from "posthog-js";

export function SessionProvider({ children }: { children: React.ReactNode }) {
	const [user, setUser] = useState<User | null>(null);
	const [loading, setLoading] = useState(true);
	const router = useRouter();
	const supabase = createClient();

	useEffect(() => {
		// Check active session
		supabase.auth.getSession().then(({ data: { session } }) => {
			setUser(session?.user ?? null);
			setLoading(false);
		});

		// Supabase reports the session it finds at start-up as a sign-in. The server drew this page from
		// the same cookie, since every sign-in finishes in a server route (auth callback, email code), so a
		// refresh then would only draw the page again and drop the links' prefetched loading views. Refresh
		// only when the signed-in account changes after that, or its details do.
		let knownUser: string | null | undefined;
    const applyAccount = (id: string | null, detailsChanged = false) => {
      const changed = knownUser !== undefined && id !== knownUser;
      knownUser = id;
      if (!changed && !detailsChanged) return;
      if (changed) resetSavedMarks();
      router.refresh();
    };
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      applyAccount(session?.user?.id ?? null, event === "USER_UPDATED");
    });
    // The client keeps the session it read at load. Another tab's sign-in only changes the cookie,
    // which this tab can see once it is visible again.
    const onVisible = () => {
      if (document.visibilityState === "hidden") return;
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!url) return;
      const fromCookie = accountIdFromAuthCookie(document.cookie, authCookieName(url));
      if (fromCookie !== undefined) applyAccount(fromCookie);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("visibilitychange", onVisible);

		return () => {
			subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("visibilitychange", onVisible);
		};
	}, [router, supabase]);

	useEffect(() => {
		if (!loading && !user && ENABLE_AUTO_REDIRECTS) {
			router.push("/login");
		}
	}, [loading, user, router]);

  // Track login_success once a user is present (first time per mount)
  if (user) {
    try {
      posthog.identify(user.id);
      posthog.capture("login_success");
    } catch {}
  }

  return children;
}
