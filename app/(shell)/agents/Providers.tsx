import { Fragment } from "react";
import { ArrowUpRight, ChevronDown, Plus } from "lucide-react";
import { agentLinks, endpoint, cursorInstallURL } from "@/lib/mcp/config";
import { renderSetup, type SetupChoice } from "@/lib/mcp/providerSetup";
import { CopyLine } from "./CopyLine";
import { ProviderIcon, type Provider } from "./ProviderIcon";

const otherApps = "https://mcp.waterloo.app/?ref=waterloo.app";
const row = "flex min-h-12 w-full items-center justify-between gap-4 px-4 py-2 transition-colors hover:bg-accent/40";
const mark = "shrink-0 text-muted-foreground";

function Open({ href, text }: { href: string; text: string }) {
  return <a className="underline underline-offset-4" href={href} target="_blank" rel="noreferrer">{text}</a>;
}

const extras = {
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

function StepRow({ name, children }: { name: Provider; children: React.ReactNode }) {
  return <details name="provider" className="group">
    <summary className={row + " cursor-pointer list-none"}>
      <Label icon={name} name={name} />
      <ChevronDown size={18} aria-hidden className={mark + " transition-transform group-open:rotate-180"} />
    </summary>
    <p className="mb-4 ml-12 mr-5 text-sm leading-relaxed">{children}</p>
  </details>;
}

function providerRow(choice: SetupChoice) {
  const { name } = choice;
  switch (name) {
    case "Claude":
      return <LinkRow icon={name} name={name} href={choice.href} label="Connect Waterloo to Claude" />;
    case "Claude Code":
      return <LinkRow icon="Claude" name={name} href={agentLinks.claudeCode} label="Connect Waterloo to Claude Code" />;
    case "Codex":
      return <LinkRow icon={name} name={name} href={agentLinks.codex} label="Connect Waterloo to Codex" />;
    case "Other":
      return <a className={row} href={otherApps} target="_blank" rel="noreferrer" aria-label="Set up Waterloo in other apps">
        <span className="inline-flex items-center gap-3 font-medium"><Plus size={24} strokeWidth={1.5} aria-hidden />Other apps</span>
        <ArrowUpRight size={18} aria-hidden className={mark} />
      </a>;
    default:
      return <StepRow name={name}><Open href={choice.href} text={"Open " + name} />. {choice.tip}</StepRow>;
  }
}

const order = ["ChatGPT", "Claude", "Gemini", "Grok", "Perplexity", "Claude Code", "Codex", "Cursor", "Other"] as const;

export function Providers() {
  return renderSetup(endpoint, {
    copy: url => <CopyLine value={url} label="Waterloo MCP URL" />,
    choice: choice => [choice.name, providerRow(choice)] as const,
    layout(field, choices) {
      const rows = new Map(choices);
      return <>
        {field}
        <div className="mt-3 overflow-hidden rounded-2xl border bg-card">
          {order.map(name => name === "Cursor" || name === "Perplexity"
            ? <StepRow key={name} name={name}>{extras[name]}</StepRow>
            : <Fragment key={name}>{rows.get(name)}</Fragment>)}
        </div>
      </>;
    },
  });
}
