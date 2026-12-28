"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  SidebarGroup, SidebarGroupContent, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarSeparator,
} from "glisse";
import { FlaskConical, Terminal, Compass, SquareStack, BriefcaseBusiness, Building2 } from "lucide-react";
import { labs } from "@/lib/labs";

const primary = [
  { label: "Explore", href: "/explore", icon: Compass },
  { label: "Saved", href: "/bookmarks", icon: SquareStack, tour: "bookmarks" },
  { label: "Jobs", href: "/job-search", icon: BriefcaseBusiness, tour: "job-search" },
];
const more = [
  { label: "Companies", href: "/companies", icon: Building2 },
  { label: "For agents", href: "/agents", icon: Terminal },
];
const experiments = [{ label: "Labs", href: "/labs", icon: FlaskConical }];

// Pointing at one of these links fetches its whole page, so the click shows it at once instead of a
// loading state that React keeps up for at least 300ms. A fetched page is reused for 5 minutes, so Saved,
// the visitor's own list, is left out. Touch is left out too: a tap fires its pointer events just before
// the click, so on a phone it would only trade the instant loading state for a wait on the old page.
const warm = new Set(["/explore", "/job-search", "/companies", "/agents", "/labs"]);

// Rendered inside the link, so the row can take the selected fill while its page is still loading. It comes
// first because Glisse styles the label as the row's last span.
function Pending() {
  return useLinkStatus().pending ? <span data-link-pending hidden /> : null;
}

function Links({ items }: { items: typeof primary }) {
  const path = usePathname();
  const router = useRouter();
  const matches = (href: string) => path === href || path.startsWith(href + "/");
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map(({ label, icon: Icon, href, tour }) => (
            <SidebarMenuItem key={href}>
              <SidebarMenuButton
                value={href} size="lg" data-tour={tour}
                isActive={matches(href) || (href === "/job-search" && matches("/jobs")) || (href === "/labs" && labs.some(lab => matches(lab.href)))}
                render={<Link href={href} onPointerEnter={event => {
                  if (event.pointerType === "mouse" && warm.has(href)) router.prefetch(href);
                }} />}
              >
                <Pending />
                <Icon aria-hidden />
                <span className="text-base lg:text-sm">{label}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export function SidebarNav() {
  return <>
    <Links items={primary} />
    <SidebarSeparator />
    <Links items={more} />
    <div className="lg:mt-auto"><Links items={experiments} /></div>
  </>;
}
