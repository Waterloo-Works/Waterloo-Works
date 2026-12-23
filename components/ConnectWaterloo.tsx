"use client";

import { useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Button, SegmentedControl } from "glisse";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CopyLine, useCopy } from "@/app/(shell)/agents/CopyLine";
import { ProviderIcon, type Provider } from "@/app/(shell)/agents/ProviderIcon";
import { ProviderRow } from "@/app/(shell)/agents/Providers";
import { claudeCodeCommand, codexCommand, cursorInstallURL, endpoint } from "@/lib/mcp/config";

// Two segments across the panel's inner width (its width less 24px padding and 2px border).
// Glisse sizes every segment from --lg-tab-width, so a percentage would resolve per element.
const fill = { "--lg-tab-width": "calc((min(23rem, 100vw - 2rem) - 26px) / 2)" } as CSSProperties;
const chatApps = ["Claude", "ChatGPT", "Gemini", "Grok", "Perplexity"] as const;
const tabs = [
  { value: "chat", label: "AI chat" },
  { value: "code", label: <span className="whitespace-nowrap">Coding agents</span> },
];

// A command is too long for one line at this width, so it wraps in full under its Copy button
// instead of scrolling inside a field; the $ prompt is decoration and stays out of selections.
function Command({ icon, name, command }: { icon: Provider; name: string; command: string }) {
  const code = useRef<HTMLElement>(null);
  const [status, copy] = useCopy(command, () => { if (code.current) getSelection()?.selectAllChildren(code.current); });
  return <div className="space-y-2 px-4 py-3">
    <div className="flex items-center gap-3 font-medium">
      <ProviderIcon name={icon} />{name}
      <Button size="md" variant="filled" className="ml-auto min-w-20" aria-label={"Copy " + name + " command"} onClick={copy}>
        <span aria-live="polite">{status}</span>
      </Button>
    </div>
    <code ref={code} className="block select-all rounded-xl border bg-card px-3 py-1.5 font-mono text-xs leading-normal shadow-sm [overflow-wrap:anywhere] before:select-none before:text-muted-foreground before:content-['$_']">{command}</code>
  </div>;
}

export function ConnectWaterloo() {
  const [tab, setTab] = useState("chat");
  const panel = useRef<HTMLDivElement>(null);
  return <Popover>
    {/* The tint is painted over an opaque page-colour fill: on desktop the pill sits over the hero
        drawing, and a see-through fill let it pull the label below 4.5:1 contrast. */}
    <PopoverTrigger className="group inline-flex min-h-12 items-center gap-2.5 rounded-full border border-[#8a4525]/30 bg-background bg-[linear-gradient(var(--tint),var(--tint))] py-1.5 pl-2 pr-4 font-medium text-[#8a4525] ring-offset-background [--tint:rgb(138_69_37/0.06)] hover:[--tint:rgb(138_69_37/0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 dark:border-[#ffd49b]/30 dark:text-[#ffd49b] dark:[--tint:rgb(255_212_155/0.07)] dark:hover:[--tint:rgb(255_212_155/0.12)]">
      <span className="flex" aria-hidden>
        {(["Claude", "ChatGPT", "Cursor"] as const).map(name =>
          <span key={name} className="-ml-1.5 flex size-7 items-center justify-center rounded-full border bg-card text-foreground first:ml-0 [&_svg]:size-4">
            <ProviderIcon name={name} />
          </span>)}
      </span>
      Connect Waterloo
      <ChevronDown size={16} aria-hidden className="transition-transform group-data-[state=open]:rotate-180" />
    </PopoverTrigger>
    {/* Focus the panel itself on open: the first control is the URL field, which selects its text on focus. */}
    <PopoverContent ref={panel} tabIndex={-1} align="start" sideOffset={8} collisionPadding={16} aria-label="Connect Waterloo to your AI app"
      onOpenAutoFocus={event => { event.preventDefault(); panel.current?.focus(); }}
      className="max-h-[var(--radix-popover-content-available-height)] w-[min(23rem,100vw-2rem)] overflow-y-auto rounded-2xl p-0 text-left text-foreground">
      <div className="space-y-3 p-3">
        <p className="px-1 text-sm text-muted-foreground">Search Waterloo jobs from your AI app. No login or API key required.</p>
        <CopyLine value={endpoint} label="Waterloo MCP URL" />
        <SegmentedControl aria-label="App type" size="md" items={tabs} value={tab} onValueChange={setTab} style={fill} />
      </div>
      <div className="divide-y border-t">
        {tab === "chat" ? chatApps.map(name => <ProviderRow key={name} name={name} />) : <>
          <Command icon="Claude" name="Claude Code" command={claudeCodeCommand} />
          <Command icon="Codex" name="Codex" command={codexCommand} />
          <ProviderRow name="Cursor" href={cursorInstallURL} />
        </>}
      </div>
      <Link href="/agents" className="flex min-h-11 items-center justify-center gap-1.5 border-t text-sm font-medium hover:bg-muted">
        More setup options <ArrowRight size={15} aria-hidden />
      </Link>
    </PopoverContent>
  </Popover>;
}
