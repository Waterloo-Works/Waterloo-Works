"use client";

import { CampusGoose } from "@/components/CampusGoose";
import { EmailCode } from "./EmailCode";
import { useState } from "react";
import posthog from "posthog-js";
import { afterLogin } from "@/lib/auth/provision-user";
import { createClient } from "@/utils/supabase/client";

export default function LoginClient() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [confirmSignup, setConfirmSignup] = useState(false);
  const [passwordMode, setPasswordMode] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [newsletterConsent, setNewsletterConsent] = useState(false);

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

  const handleEmailPassword = async () => {
    try {
      const supabase = createClient();
      setError(null);
      setSuccess(null);
      if (!email || !password) return setError("Please enter email and password.");
      if (mode === "signup" && !newsletterConsent) {
        return setError("Please agree to receive newsletter updates to continue.");
      }
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setError(error.message);
          return;
        }
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) return setError(error.message);
        if (!data.session) {
          setMode("signin");
          setPasswordMode(false);
          setConfirmSignup(true);
          return;
        }
        // Attempt immediate sign-in if confirmations are disabled
        await supabase.auth.signInWithPassword({ email, password }).catch(() => {});
      }
      // Redirect to callback (preserve next)
      const searchParams = new URLSearchParams(window.location.search);
      const next = searchParams.get('next');
      // For new signups, add onboarding parameter to trigger modal
      const target = afterLogin(window.location.origin, next);
      if (mode === 'signup') target.searchParams.set('onboarding', 'true');
      window.location.href = target.href;
    } catch (e: any) {
      setError(e?.message || "Unable to authenticate with email/password.");
    }
  };

  const handleForgotPassword = async () => {
    try {
      const supabase = createClient();
      setError(null);
      setSuccess(null);
      if (!email) return setError("Please enter your email.");

      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?reset=true`,
      });

      if (error) return setError(error.message);

      setSuccess("Check your email for a password reset link!");
      posthog.capture("password_reset_requested");
    } catch (e: any) {
      setError(e?.message || "Unable to send reset link.");
    }
  };

  return (
    <div className="rounded-3xl border bg-card px-6 py-7 shadow-[0_8px_48px_-24px_rgba(87,54,28,.2)] sm:px-10">
      <CampusGoose scene="login" className="mx-auto mb-3 w-44" />
      <h1 className="text-center font-header text-h3 tracking-tight-04">
        {showForgotPassword ? "Reset your password" : mode === "signin" ? "Welcome back" : "Join Waterloo"}
      </h1>
      <p className="mb-6 mt-2 text-center text-sm leading-relaxed text-muted-foreground">
        {showForgotPassword ? "We’ll email you a reset link." : mode === "signin" ? "Sign in to see your saved jobs and alerts." : "Save jobs and follow new openings."}
      </p>
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm font-body mb-4">
          {error}
        </div>
      )}

      {success && (
        <div className="p-3 bg-green-50 border border-green-200 rounded-xl text-green-700 text-sm font-body mb-4">
          {success}
        </div>
      )}

      {/* Show forgot password flow if needed */}
      {showForgotPassword ? (
        <div className="space-y-4 mb-6">
          <input
            type="email"
            aria-label="Email address" autoComplete="email" placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleForgotPassword()}
            className="w-full rounded-xl border border-input bg-background px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground focus:border-transparent transition-all"
          />
          <button
            onClick={handleForgotPassword}
            className="w-full px-6 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-all font-medium text-base"
          >
            Send reset link
          </button>
          <div className="text-center text-xs text-muted-foreground">
            <button
              className="underline hover:text-foreground transition-colors"
              onClick={() => {
                setShowForgotPassword(false);
                setSuccess(null);
                setError(null);
              }}
            >
              Back to sign in
            </button>
          </div>
        </div>
      ) : (
        <>
          {mode === "signin" && <>
            {!passwordMode && <EmailCode initialSent={confirmSignup} email={email} onChange={setEmail} />}
            <button type="button" className="w-full text-center text-sm underline underline-offset-4 mt-4 mb-4" onClick={() => setPasswordMode(!passwordMode)}>
              {passwordMode ? "Use an email code" : "Use a password instead"}
            </button>
          </>}
          {(passwordMode || mode === "signup") && (
          <div className="space-y-4 mb-6">
            <input
              type="email"
              aria-label="Email address" autoComplete="email" placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleEmailPassword()}
              className="w-full rounded-xl border border-input bg-background px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground focus:border-transparent transition-all"
            />
            <input
              type="password"
              aria-label="Password" autoComplete={mode === "signin" ? "current-password" : "new-password"} placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleEmailPassword()}
              className="w-full rounded-xl border border-input bg-background px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground focus:border-transparent transition-all"
            />
            {mode === 'signin' && (
              <div className="text-sm text-right -mt-1">
                <button
                  className="text-muted-foreground hover:text-foreground underline transition-colors"
                  onClick={() => setShowForgotPassword(true)}
                >
                  Forgot password?
                </button>
              </div>
            )}
            {mode === 'signup' && (
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newsletterConsent}
                  onChange={(e) => setNewsletterConsent(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-input text-primary focus:ring-2 focus:ring-foreground focus:ring-offset-0"
                />
                <span className="text-sm text-muted-foreground leading-relaxed">
                  I agree to receive newsletter updates and job alerts from Waterloo App
                </span>
              </label>
            )}
            <button
              onClick={handleEmailPassword}
              className="w-full px-6 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-all font-medium text-base"
            >
              {mode === 'signin' ? 'Sign in' : 'Create account'}
            </button>
            <div className="text-center text-sm text-muted-foreground pt-1">
              {mode === 'signin' ? (
                <>
                  Don&apos;t have an account?{' '}
                  <button className="underline hover:text-foreground transition-colors" onClick={() => {
                    setMode('signup');
                    setError(null);
                    setNewsletterConsent(false);
                  }}>
                    Sign up
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button className="underline hover:text-foreground transition-colors" onClick={() => {
                    setMode('signin');
                    setError(null);
                  }}>
                    Sign in
                  </button>
                </>
              )}
            </div>
          </div>

          )}
          {/* Divider */}
          <div className="relative mb-5 mt-2">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="bg-card px-4 text-muted-foreground">or</span>
            </div>
          </div>

          {/* Google Sign-in */}
          <button
            onClick={handleGoogle}
            className="w-full px-6 py-3 bg-card border border-input text-foreground rounded-xl hover:bg-muted transition-all font-medium text-base flex items-center justify-center gap-3"
          >
            <img src="/google-sign-in.svg" alt="" width={20} height={20} />
            Continue with Google
          </button>
        </>
      )}
    </div>
  );
}
