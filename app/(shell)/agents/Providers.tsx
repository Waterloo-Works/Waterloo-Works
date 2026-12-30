import { ArrowUpRight, ChevronDown, Plus } from "lucide-react";
import { agentLinks, claudeDirectoryURL, cursorInstallURL } from "@/lib/mcp/config";
import { ProviderIcon, type Provider } from "./ProviderIcon";

const otherApps = "https://mcp.waterloo.app/?ref=waterloo.app";
const row = "flex min-h-12 w-full items-center justify-between gap-4 px-4 py-2 transition-colors hover:bg-accent/40";
const mark = "shrink-0 text-muted-foreground";

function Open({ href, text }: { href: string; text: string }) {
  return <a className="underline underline-offset-4" href={href} target="_blank" rel="noreferrer">{text}</a>;
}

const steps = {
  ChatGPT: <>Open <Open href="https://chatgpt.com/plugins?ref=waterloo.app" text="ChatGPT Plugins" /> and choose <strong>Add → Add custom MCP server</strong>. Name it Waterloo, paste the URL above and choose <strong>No authentication</strong>.</>,
  Gemini: <>Open <Open href="https://gemini.google.com/customize/connectors?ref=waterloo.app" text="Gemini Connectors" /> and add a custom app. Paste the URL above, leave OAuth blank and review both tools before connecting.</>,
  Grok: <>In <Open href="https://grok.com/?ref=waterloo.app" text="Grok" />, choose <strong>Connect apps → Add a custom connector</strong>. Paste the URL above and leave headers blank.</>,
  Perplexity: <>In <Open href="https://www.perplexity.ai/?ref=waterloo.app" text="Perplexity" />, open <strong>Settings → Connectors → Custom connector → Remote</strong>. Name it Waterloo and paste the URL above.</>,
  Cursor: <>Open the <Open href={cursorInstallURL} text="Cursor installer" /> and confirm the Waterloo URL. To add it manually, use the URL above in your MCP settings.</>,
};

function Label({ icon, name }: { icon: Provider; name: string }) {
  return <span className="inline-flex items-center gap-3 font-medium"><ProviderIcon name={icon} />{name}</span>;
}

// Web links open in a new tab so the page stays put; app links hand off to the installed app.
function external(href: string) {
  return href.startsWith("https:") ? { target: "_blank" as const, rel: "noreferrer" } : {};
}

function LinkRow({ icon, name, href, label }: { icon: Provider; name: string; href: string; label: string }) {
  return <a className={row} href={href} {...external(href)} aria-label={label}>
    <Label icon={icon} name={name} />
    <ArrowUpRight size={18} aria-hidden className={mark} />
  </a>;
}

function StepRow({ name }: { name: keyof typeof steps }) {
  return <details name="provider" className="group">
    <summary className={row + " cursor-pointer list-none"}>
      <Label icon={name} name={name} />
      <ChevronDown size={18} aria-hidden className={mark + " transition-transform group-open:rotate-180"} />
    </summary>
    <p className="mb-4 ml-12 mr-5 text-sm leading-relaxed">{steps[name]}</p>
  </details>;
}

// Published directory links and the app links from lib/mcp/config belong here.
// Private review and personal install URLs stay out.
export function Providers() {
  return <div className="overflow-hidden rounded-2xl border bg-card">
    <StepRow name="ChatGPT" />
    <LinkRow icon="Claude" name="Claude" href={claudeDirectoryURL} label="Connect Waterloo to Claude" />
    <StepRow name="Gemini" />
    <StepRow name="Grok" />
    <StepRow name="Perplexity" />
    <LinkRow icon="Claude" name="Claude Code" href={agentLinks.claudeCode} label="Connect Waterloo to Claude Code" />
    <LinkRow icon="Codex" name="Codex" href={agentLinks.codex} label="Connect Waterloo to Codex" />
    <StepRow name="Cursor" />
    <a className={row} href={otherApps} target="_blank" rel="noreferrer" aria-label="Set up Waterloo in other apps">
      <span className="inline-flex items-center gap-3 font-medium"><Plus size={24} strokeWidth={1.5} aria-hidden />Other apps</span>
      <ArrowUpRight size={18} aria-hidden className={mark} />
    </a>
  </div>;
}
