import { ArrowUpRight, ChevronDown, Plus } from "lucide-react";
import { claudeDirectoryURL, endpoint } from "@/lib/mcp/config";
import { ProviderIcon, type Provider } from "./ProviderIcon";

// Only use published directory links here. Private review and personal install URLs stay out.
const directory: Partial<Record<Provider, string>> = { Claude: claudeDirectoryURL };
const cursorSetup = "https://cursor.com/install-mcp?name=Waterloo&config="
  + encodeURIComponent(btoa(JSON.stringify({ url: endpoint }))) + "&ref=waterloo.app";
const row = "flex min-h-12 w-full items-center justify-between gap-4 px-4 py-2 transition-colors hover:bg-accent/40";
const action = "inline-flex min-h-8 items-center gap-1.5 rounded-full border bg-background px-3 text-sm font-medium";

function Open({ href, text }: { href: string; text: string }) {
  return <a className="underline underline-offset-4" href={href} target="_blank" rel="noreferrer">{text}</a>;
}

const steps = {
  ChatGPT: <>Open <Open href="https://chatgpt.com/plugins?ref=waterloo.app" text="ChatGPT Plugins" /> and choose <strong>Add → Add custom MCP server</strong>. Name it Waterloo, paste the URL above and choose <strong>No authentication</strong>.</>,
  Gemini: <>Open <Open href="https://gemini.google.com/customize/connectors?ref=waterloo.app" text="Gemini Connectors" /> and add a custom app. Paste the URL above, leave OAuth blank and review both tools before connecting.</>,
  Grok: <>In <Open href="https://grok.com/?ref=waterloo.app" text="Grok" />, choose <strong>Connect apps → Add a custom connector</strong>. Paste the URL above and leave headers blank.</>,
  Perplexity: <>In <Open href="https://www.perplexity.ai/?ref=waterloo.app" text="Perplexity" />, open <strong>Settings → Connectors → Custom connector → Remote</strong>. Name it Waterloo and paste the URL above.</>,
  Cursor: <>Open the <Open href={cursorSetup} text="Cursor installer" /> and confirm the Waterloo URL. To add it manually, use the URL above in your MCP settings.</>,
};

function ProviderRow({ name }: { name: Provider }) {
  const href = directory[name];
  const label = <span className="inline-flex items-center gap-3 font-medium"><ProviderIcon name={name} />{name}</span>;
  if (href) return (
    <a className={row} href={href} target="_blank" rel="noreferrer" aria-label={"Connect Waterloo to " + name}>
      {label}
      <span className={action}>Connect <ArrowUpRight size={15} aria-hidden /></span>
    </a>
  );
  return <details name="provider" className="group">
    <summary className={row + " cursor-pointer list-none"}>
      {label}
      <span className={action}>Set up <ChevronDown size={15} className="transition-transform group-open:rotate-180" aria-hidden /></span>
    </summary>
    <p className="mb-4 ml-12 mr-5 text-sm leading-relaxed">{name !== "Claude" && steps[name]}</p>
  </details>;
}

export function Providers() {
  return <div className="divide-y overflow-hidden rounded-2xl border bg-card">
    <ProviderRow name="ChatGPT" />
    <ProviderRow name="Claude" />
    <ProviderRow name="Gemini" />
    <ProviderRow name="Grok" />
    <ProviderRow name="Perplexity" />
    <ProviderRow name="Cursor" />
    <a className={row} href="https://mcp.waterloo.app/?ref=waterloo.app" target="_blank" rel="noreferrer" aria-label="Set up Waterloo in other apps">
      <span className="inline-flex items-center gap-3 font-medium"><Plus size={24} strokeWidth={1.5} aria-hidden />Other apps</span>
      <span className={action}>Set up <ArrowUpRight size={15} aria-hidden /></span>
    </a>
  </div>;
}
