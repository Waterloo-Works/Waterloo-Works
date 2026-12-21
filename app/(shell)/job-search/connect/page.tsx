import Link from "next/link";
import { PUBLIC_APP_URL } from "@/lib/config";

export const metadata = { title: "Connect your assistant | Waterloo" };

export default function ConnectAssistantPage() {
  const endpoint = new URL("/api/mcp", PUBLIC_APP_URL).href;

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-8 md:px-8 md:py-14">
      <Link href="/job-search" className="text-sm text-muted-foreground hover:underline">
        ← Job search
      </Link>
      <header className="space-y-3">
        <h1 className="font-header text-h2 tracking-tight-04 text-foreground">Connect your assistant</h1>
        <p className="text-muted-foreground">
          Search Waterloo jobs from chat and open a shortlist here to review and save.
        </p>
      </header>

      <section aria-labelledby="setup" className="space-y-5 border-t border-border pt-6">
        <h2 id="setup" className="font-header text-h3 tracking-tight-02">Server URL</h2>
        <code className="block select-all break-all rounded-xl bg-muted px-4 py-3 text-sm">{endpoint}</code>
        <p className="text-muted-foreground">
          Add this URL as a Streamable HTTP MCP server in your assistant. Public job search requires no sign-in.
        </p>
        <div className="space-y-2">
          <p className="text-sm font-medium">Codex CLI</p>
          <pre className="overflow-x-auto rounded-xl bg-muted px-4 py-3 text-sm">
            <code className="select-all">{`codex mcp add waterloo --url ${endpoint}`}</code>
          </pre>
        </div>
      </section>

      <section aria-labelledby="example" className="space-y-3 border-t border-border pt-6">
        <h2 id="example" className="font-header text-h3 tracking-tight-02">Try it</h2>
        <blockquote className="border-l-2 border-border pl-4">
          Find five software internships in Toronto on Waterloo and give me a shortlist I can review.
        </blockquote>
      </section>
    </main>
  );
}
