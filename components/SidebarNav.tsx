"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SidebarGroup, SidebarGroupContent, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarSeparator,
} from "glisse";
import { FlaskConical, Terminal, Compass, SquareStack, BriefcaseBusiness, Building2 } from "lucide-react";
import { labs } from "@/lib/labs";
import { useJobsHref } from "@/hooks/useJobsHref";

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

function Links({ items }: { items: typeof primary }) {
  const path = usePathname();
  const jobsHref = useJobsHref();
  const matches = (href: string) => path === href || path.startsWith(href + "/");
  // A job page under a company address is still a job, so Jobs is lit and Companies is not.
  const onJobPage = /^\/(?:companies\/[^/]+\/)?jobs\/[^/]+/.test(path);
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map(({ label, icon: Icon, href, tour }) => (
            <SidebarMenuItem key={href}>
              <SidebarMenuButton
                value={href} size="lg" data-tour={tour}
                isActive={href === "/job-search" ? matches(href) || matches("/jobs") || onJobPage
                  : href === "/labs" ? matches(href) || labs.some(lab => matches(lab.href))
                  : matches(href) && !(href === "/companies" && onJobPage)}
                render={<Link href={href === "/job-search" ? jobsHref : href} />}
              >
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
