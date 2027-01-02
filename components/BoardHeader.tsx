"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button, TabBar } from "glisse";
import {
  CalendarDays, ChevronDown, FlaskConical, Inbox, Menu, Users,
} from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ThemeToggle } from "./ThemeToggle";
import { labs } from "@/lib/labs";

const icons = { Events: CalendarDays, Directory: Users, Inbox };
const main = [
  { label: "Jobs", href: "/labs/board" },
  { label: "Explore", href: "/explore" },
  { label: "Companies", href: "/companies" },
  { label: "Resources", href: "/resources" },
  { label: "Saved", href: "/bookmarks" },
];
// Glisse gives every tab 84px, and five of them would not fit beside the other links at 1024px.
const narrowTabs = { "--lg-tab-width": "80px" } as CSSProperties;
const secondary = [
  { label: "For agents", href: "/agents" },
  { label: "Post a job", href: "/post-job" },
];

function LabLinks() {
  return <>
    <DropdownMenuItem asChild>
      <Link href="/labs" className="min-h-11 gap-3"><FlaskConical />Labs library</Link>
    </DropdownMenuItem>
    <DropdownMenuSeparator />
    {labs.map(lab => {
      const Icon = icons[lab.title];
      return <DropdownMenuItem key={lab.href} asChild>
        <Link href={lab.href} className="min-h-11 gap-3"><Icon />{lab.title}</Link>
      </DropdownMenuItem>;
    })}
  </>;
}

export function BoardHeader({ signedIn }: { signedIn: boolean }) {
  const path = usePathname();
  return (
    <header className="relative z-30 border-b bg-background">
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-2 px-4 md:px-8">
        <div className="flex items-center gap-2">
          <div className="lg:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button icon={<Menu />} aria-label="Open menu" size="lg" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" sideOffset={8} className="max-h-[76svh] w-60 overflow-y-auto rounded-2xl p-2">
                {main.map(item => <DropdownMenuItem asChild key={item.href}>
                  <Link href={item.href} className="min-h-11">{item.label}</Link>
                </DropdownMenuItem>)}
                <DropdownMenuSeparator />
                <LabLinks />
                <DropdownMenuSeparator />
                {secondary.map(item => <DropdownMenuItem asChild key={item.href}>
                  <Link href={item.href} className="min-h-11">{item.label}</Link>
                </DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <Link href="/" className="flex min-h-11 items-center gap-2 font-header text-xl font-semibold tracking-tight-02">
            <img src="/gooselogo.png" width="27" height="29" alt="" className="hidden mix-blend-multiply sm:block lg:hidden xl:block dark:invert dark:mix-blend-screen" />
            waterloo.app
          </Link>
        </div>
        <div className="hidden items-center gap-2 lg:flex">
          <TabBar aria-label="Main" style={narrowTabs} link={Link} items={main.map(item => ({...item, value:item.href}))}
            value={main.find(item => path === item.href)?.href ?? null} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="lg">Labs <ChevronDown aria-hidden /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={10} className="w-56 rounded-2xl p-2 shadow-lg">
              <LabLinks />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="flex items-center gap-2 text-sm sm:gap-4 lg:gap-3 xl:gap-4">
          {secondary.map(item => <Link key={item.href} className="hidden py-3 hover:underline lg:block" href={item.href}>{item.label}</Link>)}
          <ThemeToggle />
          <Link href={signedIn ? "/profile" : "/login?next=/labs/board"} className="whitespace-nowrap rounded-full bg-primary px-4 py-3 text-primary-foreground">
            {signedIn ? "Profile" : "Sign in"}
          </Link>
        </div>
      </div>
    </header>
  );
}
