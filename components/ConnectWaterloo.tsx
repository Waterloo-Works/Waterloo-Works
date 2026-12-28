"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight, ChevronDown, MessageCircle, Terminal } from "lucide-react";
import { SegmentedControl } from "glisse";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CopyButton } from "@/components/CopyButton";
import { ProviderIcon, type Provider } from "@/app/(shell)/agents/ProviderIcon";
import { agentLinks, chatgptPluginsURL, claudeDirectoryURL, cursorInstallURL, endpoint, setupPrompts } from "@/lib/mcp/config";
import { cn } from "@/lib/utils";

// Two segments across the tab wrapper's content width: the panel's, less its padding and any scrollbar.
// Glisse sizes every segment from --lg-tab-width, so a percentage would resolve per element; 50cqw
// resolves against the wrapper, the nearest inline-size container.
const fill = {
  "--lg-tab-width": "50cqw",
  "--lg-tab-height": "max(2rem, 24px)",
  // Glisse reads the lift in pixels. The default 24px stretch crosses the panel edge on press.
  "--lg-lens-grow-x": "8px",
  "--lg-lens-grow-y": "8px",
  "--lg-ring": "hsl(var(--sidebar-primary))",
} as CSSProperties;
// An inline flex box picks up Glisse's text-only baseline trim, lifting both icon and label.
const tab = (icon: ReactNode, text: string) => <span className="flex items-center gap-1.5 px-1 text-sm leading-none">{icon}{text}</span>;
const tabs = [
  { value: "chat", label: tab(<MessageCircle className="size-4 shrink-0" aria-hidden />, "AI Chat") },
  { value: "code", label: tab(<Terminal className="size-4 shrink-0" aria-hidden />, "Coding agents") },
];

type App = { icon: Provider; name: string; detail: string; href: string };
const coding: App[] = [
  { icon: "Claude", name: "Claude Code", detail: "Opens in your terminal", href: agentLinks.claudeCode },
  { icon: "Codex", name: "Codex", detail: "Opens in the Codex app", href: agentLinks.codex },
  { icon: "Cursor", name: "Cursor", detail: "Opens in the Cursor agent", href: agentLinks.cursor },
];
const chat: App[] = [
  { icon: "Claude", name: "Claude", detail: "From the Claude directory", href: claudeDirectoryURL },
  { icon: "ChatGPT", name: "ChatGPT", detail: "Paste the URL in Plugins", href: chatgptPluginsURL },
  { icon: "Cursor", name: "Cursor", detail: "One-click install from Cursor", href: cursorInstallURL },
];

const pressable = "hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
// Not hover:bg-accent: the theme's light --accent is near-black, which hides the dark label.
const footer = "w-full rounded-[0.625rem] bg-muted font-medium hover:bg-foreground/15";

// Claude's mark is drawn white on its own orange; the others are white on black.
function Badge({ icon, className }: { icon: Provider; className?: string }) {
  return <span aria-hidden className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-white [&_svg]:size-[18px]",
    icon === "Claude" ? "bg-[#d97757] [&_path]:fill-white" : "bg-black dark:ring-1 dark:ring-white/20", className)}>
    <ProviderIcon name={icon} />
  </span>;
}

function Name({ app }: { app: App }) {
  return <>
    <Badge icon={app.icon} />
    <span className="min-h-11 min-w-0 flex-1 content-center leading-tight">
      <span className="block truncate font-medium">{app.name}</span>
      <span className="block text-pretty text-xs text-muted-foreground">{app.detail}</span>
    </span>
  </>;
}

function Action({ text }: { text: string }) {
  return <span className="inline-flex shrink-0 items-center gap-1 text-sm text-muted-foreground">{text}<ArrowUpRight size={14} aria-hidden /></span>;
}

// Web links open in a new tab so the page stays put; app links hand off to the installed app.
function external(href: string) {
  return href.startsWith("https:") ? { target: "_blank", rel: "noreferrer" } : {};
}

export function ConnectWaterloo() {
  const [view, setView] = useState("chat");
  // Share the prompt's 2.75rem and its 0.25rem gap across the three chat rows so switching
  // tabs doesn't move the control under the pointer when the menu opens above its trigger.
  const row = cn("flex items-center gap-3 rounded-[0.625rem] px-2.5",
    view === "chat" ? "basis-[4.25rem]" : "basis-[3.25rem]");
  // Text the clipboard refused, shown selected for copying by hand; n re-selects on each refusal.
  const [manual, setManual] = useState<{ text: string; n: number }>();
  const manualField = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { manualField.current?.focus(); manualField.current?.select(); }, [manual]);
  const refused = (text: string) => setManual(prior => ({ text, n: (prior?.n ?? 0) + 1 }));

  return <Popover onOpenChange={open => { if (!open) setManual(undefined); }}>
    {/* The tint is painted over an opaque page-colour fill: on desktop the pill sits over the hero
        drawing, and a see-through fill let it pull the label below 4.5:1 contrast. */}
    <PopoverTrigger className="group inline-flex min-h-12 items-center gap-2.5 rounded-full border border-[#8a4525]/30 bg-background bg-[linear-gradient(var(--tint),var(--tint))] py-1.5 pl-2 pr-4 font-medium text-[#8a4525] ring-offset-background [--tint:rgb(138_69_37/0.06)] hover:[--tint:rgb(138_69_37/0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 dark:border-[#ffd49b]/30 dark:text-[#ffd49b] dark:[--tint:rgb(255_212_155/0.07)] dark:hover:[--tint:rgb(255_212_155/0.12)]">
      {/* The badges are the AI Chat apps, the tab the panel opens on. */}
      <span className="flex">
        {(["Claude", "ChatGPT", "Cursor"] as const).map(icon =>
          <Badge key={icon} icon={icon} className="-ml-2 size-7 ring-2 ring-background first:ml-0 dark:ring-2 dark:ring-background [&_svg]:size-4" />)}
      </span>
      <span className="whitespace-nowrap">Connect</span>
      <ChevronDown size={16} aria-hidden className="opacity-70 transition-transform group-data-[state=open]:rotate-180" />
    </PopoverTrigger>
    {/* Chromium scrolls a focused control only until its border box meets the panel's edge, which hid
        the bottom of the prompt's 2px focus ring in a short window; scroll-py-1.5 keeps p-1.5's room. */}
    <PopoverContent align="start" sideOffset={8} collisionPadding={16} aria-label="Connect Waterloo to your AI app"
      className="flex max-h-[var(--radix-popover-content-available-height)] w-[min(23.25rem,100vw-2rem)] scroll-py-1.5 flex-col gap-1 overflow-y-auto rounded-2xl p-1.5 text-left text-foreground">
      {/* Glisse reserves space beyond the track for refraction. Clip it at the panel's padding edge
          (-mx matches p-1.5): unlike hidden, clip can't scroll sideways on focus or a swipe. */}
      <div className="-mx-1.5 flex shrink-0 flex-col overflow-x-clip px-1.5 [container-type:inline-size]">
        <SegmentedControl aria-label="App type" size="md" items={tabs} value={view} onValueChange={setView}
          className="[&_.lg-tab:focus-visible]:outline-offset-0" style={fill} />
      </div>
      {view === "chat" ? <>
        {chat.map(app => app.icon === "ChatGPT"
          ? <div key={app.name} className={row}>
            <Name app={app} />
            <CopyButton value={endpoint} label="Copy Waterloo MCP URL" onFallback={refused} className="size-8 text-muted-foreground hover:bg-muted" />
            <a href={app.href} {...external(app.href)} aria-label="Install in ChatGPT" className={cn("-mr-1.5 rounded-md px-1.5 py-1", pressable)}><Action text="Install" /></a>
          </div>
          : <a key={app.name} href={app.href} {...external(app.href)} className={cn(row, pressable)}><Name app={app} /><Action text="Install" /></a>)}
      </> : <>
        {coding.map(app => <a key={app.name} href={app.href} className={cn(row, pressable)}><Name app={app} /><Action text="Open" /></a>)}
        <CopyButton value={setupPrompts.other} label="Copy prompt for another agent" onFallback={refused} className={footer}>
          Prompt for another agent
        </CopyButton>
      </>}
      {manual && <textarea ref={manualField} readOnly value={manual.text} aria-label="Text to copy" rows={3}
        className="w-full resize-none rounded-[0.625rem] border bg-card px-3 py-2 font-mono text-xs" />}
    </PopoverContent>
  </Popover>;
}
