"use client";

import { useEffect, useState } from "react";
import { OnboardingTour } from "@/components/OnboardingTour";
import { useSession } from "@/providers/SessionProvider";

import { useRouter, useSearchParams, usePathname } from "next/navigation";

interface OnboardingWrapperProps {
	initialHasSource: boolean;
	children: React.ReactNode;
}

/**
 * OnboardingWrapper
 *
 * Manages the interactive onboarding tour for new users.
 *
 * DEV TESTING:
 * Add ?onboarding=forced to any URL to trigger the tour for testing
 * Example: http://localhost:3000/explore?onboarding=forced
 */
export function OnboardingWrapper({
    initialHasSource,
    children,
}: OnboardingWrapperProps) {
    const { user, loading } = useSession();
    const [dismissed, setDismissed] = useState(false);
    // Avoid SSR/CSR markup mismatch by deferring modal rendering until mount
    const [mounted, setMounted] = useState(false);
    const sp = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();

	// Check if current route is public (SEO pages) or should skip onboarding
    const isPublicRoute = pathname ? (
        pathname === '/' ||
        pathname === '/login' ||
        pathname === '/signup' ||
        pathname.startsWith('/auth/')
    ) : false;

    useEffect(() => {
      if (loading || !user) return;
      try {
        setDismissed(localStorage.getItem(`tour-dismissed-${user.id}`) === "true");
      } catch { /* Browsers may restrict local storage. */ }
      setMounted(true);
    }, [user, loading]);

	// DEV FEATURE FLAG: Force onboarding with ?onboarding=forced
	const forceOnboarding = sp?.get('onboarding') === 'forced';

	// Show tour if:
	// - Force flag is set (?onboarding=forced), OR
	// - User is logged in, doesn't have source, not on public route, and mounted
	const shouldShowTour = mounted && !loading && user && (
		forceOnboarding || (!initialHasSource && !dismissed && !isPublicRoute && pathname === "/explore")
	);

    return (
        <>
            {children}
            {shouldShowTour && (
                <OnboardingTour
                    onCompleted={() => {
                        setDismissed(true);
                        try {
                          localStorage.setItem(`tour-dismissed-${user.id}`, "true");
                        } catch { /* The in-memory dismissal still applies. */ }
                        if (!sp?.has("onboarding")) return;
                        // Remove onboarding parameter from URL if present
                        const newSearchParams = new URLSearchParams(sp?.toString());
                        newSearchParams.delete('onboarding');
                        const newUrl = newSearchParams.toString()
                            ? `${pathname}?${newSearchParams.toString()}`
                            : pathname;

                        // If forced, just remove the parameter but don't navigate away
                        if (forceOnboarding) {
                            router.replace(newUrl || pathname || '/explore');
                        } else {
                            router.replace(newUrl || pathname || '/explore');
                            router.refresh();
                        }
                    }}
                />
            )}
        </>
    );
}
