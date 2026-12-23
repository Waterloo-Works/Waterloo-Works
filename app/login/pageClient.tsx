"use client";

import { CampusGoose } from "@/components/CampusGoose";
import { EmailCode } from "./EmailCode";
import { useState } from "react";
import posthog from "posthog-js";
import { afterLogin } from "@/lib/auth/provision-user";
import { createClient } from "@/utils/supabase/client";

export default function LoginClient() {
  const [error, setError] = useState<string | null>(null);

  const handleGoogle = async () => {
    posthog.capture("google_signin_clicked");
    try {
      const supabase = createClient();

      // Use an exact callback URL. Keep the same-site return path in a short-lived cookie.
      const searchParams = new URLSearchParams(window.location.search);
      const next = searchParams.get('next');
      const target = afterLogin(window.location.origin, next);
      document.cookie = "waterloo_next=" + encodeURIComponent(target.pathname + target.search) +
        "; Path=/auth/callback; SameSite=Lax; Secure; Max-Age=600";
      const callbackUrl = window.location.origin + "/auth/callback";

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) {
        setError(error.message || "Google sign-in is unavailable.");
        return;
      }
      if (data?.url) {
        window.location.href = data.url;
        return;
      }
      // Fallback: Supabase should handle redirect automatically, but guard anyway
      window.location.href = callbackUrl;
    } catch (e) {
      setError("Google sign-in is unavailable.");
    }
  };

  return (
    <div className="rounded-3xl border bg-card px-6 py-7 shadow-[0_8px_48px_-24px_rgba(87,54,28,.2)] sm:px-10">
      <CampusGoose scene="login" className="mx-auto mb-3 w-44" />
      <h1 className="text-center font-header text-h3 tracking-tight-04">Welcome back</h1>
      <p className="mb-6 mt-2 text-center text-sm leading-relaxed text-muted-foreground">
        Sign in to see your saved jobs and alerts.
      </p>
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm font-body mb-4">
          {error}
        </div>
      )}

      <EmailCode />

      <div className="relative mb-5 mt-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border"></div>
        </div>
        <div className="relative flex justify-center text-sm">
          <span className="bg-card px-4 text-muted-foreground">or</span>
        </div>
      </div>

      <button
        onClick={handleGoogle}
        className="w-full px-6 py-3 bg-card border border-input text-foreground rounded-xl hover:bg-muted transition-all font-medium text-base flex items-center justify-center gap-3"
      >
        <img src="/google-sign-in.svg" alt="" width={20} height={20} />
        Continue with Google
      </button>
    </div>
  );
}
