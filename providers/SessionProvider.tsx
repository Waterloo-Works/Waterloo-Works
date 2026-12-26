"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/client";
import { useRouter } from "next/navigation";
import { ENABLE_AUTO_REDIRECTS } from "@/lib/config";
import posthog from "posthog-js";

type AuthData = {
	user: User | null;
	loading: boolean;
};

const SessionContext = createContext<AuthData>({
	user: null,
	loading: true,
});

export const useSession = () => {
	return useContext(SessionContext);
};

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
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      const id = session?.user?.id ?? null;
      const changed = knownUser !== undefined && id !== knownUser;
      knownUser = id;
      if (changed || event === "USER_UPDATED") router.refresh();
    });

		return () => {
			subscription.unsubscribe();
		};
	}, [router, supabase]);

	useEffect(() => {
		if (!loading && !user && ENABLE_AUTO_REDIRECTS) {
			router.push("/login");
		}
	}, [loading, user, router]);

	const value = {
		user,
		loading,
	};

  // Track login_success once a user is present (first time per mount)
  if (user) {
    try {
      posthog.identify(user.id);
      posthog.capture("login_success");
    } catch {}
  }

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
