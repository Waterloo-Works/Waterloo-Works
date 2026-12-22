"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarHeader, Button, useSidebar,
} from "glisse";
import { SidebarNav } from "./SidebarNav";
import { ThemeToggle } from "./ThemeToggle";

export default function AppSidebar({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { setOpenMobile, isMobile } = useSidebar();
  useEffect(() => { setOpenMobile(false); }, [pathname, setOpenMobile]);

  return (
    <Sidebar aria-label="Main navigation" data-tour="sidebar" onClick={event => {
      if (isMobile && (event.target as Element).closest("a[href]")) setOpenMobile(false);
    }}>
      <SidebarHeader>
        <div className="flex items-center justify-between gap-2 pl-2">
          <Link href="/" className="py-3 font-header text-base italic">waterloo.app</Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button size="lg" icon={<X />} aria-label="Close menu" onClick={() => setOpenMobile(false)} className="!size-11 lg:!hidden" />
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarNav />
      </SidebarContent>
      <SidebarFooter>{children}</SidebarFooter>
    </Sidebar>
  );
}
