import type { ReactNode } from "react";
import AppSidebar from "@/components/AppSidebar";
import { SidebarProvider, SidebarInset } from "glisse";
import HeaderMobile from "@/components/HeaderMobile";
import GridOverlay from "@/components/ui/GridOverlay";
import { SidebarProfileMenu } from "@/components/SidebarProfileMenu";
import { SignedInProvider } from "@/components/SignedIn";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/utils/prisma";
import { isWaterlooEmail } from "@/lib/auth/waterloo";

export default async function ShellLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  let isAdmin = false;
  if (user) {
    const record = await prisma.user.findUnique({ where: { id: user.id } });
    isAdmin = !!record?.isAdmin;
  }

  return (
    <SidebarProvider className="shell-layout bg-background" shortcut={false} breakpoint={1024}>
      <AppSidebar>
        <SidebarProfileMenu user={user ? {
          email: user.email, user_metadata: { full_name: user.user_metadata?.full_name },
        } : null} isAdmin={isAdmin} waterloo={isWaterlooEmail(user?.email)} />
      </AppSidebar>
      <SidebarInset>
        <div className="pt-14 lg:pt-0">
          <HeaderMobile signedIn={!!user} />
        </div>
        {/* Side rails at container edges for layout separation */}
        <GridOverlay
          className="z-10"
          fullHeight
          variant="sides"
          showTopTicks
          showBottomTicks
          showNodes
          showBottomNodes
          style={{ ['--ticks-top-offset' as any]: '8px', ['--hairline-top' as any]: '0px', ['--hairline-bottom' as any]: '8px' }}
        />
        {/* Each route's loading view and page mount as direct children here, and each fades in on arrival.
            A page that replaces a skeleton continues the skeleton's fade (lib/skeletonHandoff.ts). */}
        <div data-glisse-backdrop="" className="min-w-0 flex-1 motion-safe:[&>*]:animate-view-in">
          <SignedInProvider signedIn={!!user}>{children}</SignedInProvider>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
