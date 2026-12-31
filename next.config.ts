import type { NextConfig } from "next";

import { existsSync, writeFileSync } from "node:fs";

// A fresh checkout can run without the optional, server-only jobs:markdown prefetch.
const snapshot = "lib/postings/snapshot.generated.json";
if (!existsSync(snapshot)) writeFileSync(snapshot, "{}", { flag: "wx" });

const nextConfig: NextConfig = {
  // Give each deployed build a fresh URL for its JavaScript and CSS.
  deploymentId: process.env.WATERLOO_RELEASE || process.env.WORKERS_CI_COMMIT_SHA || process.env.GITHUB_SHA,
  // Link previews, including Messages, must see metadata before </head> without JavaScript.
  htmlLimitedBots: /.*/,
  async headers() {
    const rules = [{
      source: "/auth/confirm/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "origin" },
        { key: "Cache-Control", value: "private, no-store" },
      ],
    }];
    if (process.env.NEXT_PUBLIC_IS_PREVIEW) {
      rules.push({ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] });
    }
    return rules;
  },
  async rewrites() {
		return [
			// Preferred short path to bypass some blockers
			{
				source: "/ph/static/:path*",
				destination: "https://us-assets.i.posthog.com/static/:path*",
			},
			{
				source: "/ph/:path*",
				destination: "https://us.i.posthog.com/:path*",
			},
			{
				source: "/ingest/static/:path*",
				destination: "https://us-assets.i.posthog.com/static/:path*",
			},
			{
				source: "/ingest/:path*",
				destination: "https://us.i.posthog.com/:path*",
			},
		];
	},
	// This is required to support PostHog trailing slash API requests
	skipTrailingSlashRedirect: true,
};

export default nextConfig;
