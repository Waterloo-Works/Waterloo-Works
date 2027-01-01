import { Menu } from "lucide-react";
import Link from "next/link";
import { SidebarTrigger, Toolbar } from "glisse";

// glisse draws a toolbar button 36px tall when it is alone on its glass, and 28px while glisse keeps its
// own lift copy inside the same glass, so the height changes with glisse's timing. Both are short of
// the 44px menu button and of a 44px tap target, so the account button fills a 44px glass edge to edge.
const accountToolbar =
  "[&_.lg-toolbar-group]:h-11 [&_.lg-toolbar-group]:rounded-[22px] [&_.lg-toolbar-item]:-mx-1 [&_.lg-toolbar-item]:h-11 [&_.lg-toolbar-item]:rounded-[22px] [&_.lg-toolbar-item]:px-3.5";

export default function HeaderMobile({ signedIn }: { signedIn: boolean }) {
  // Glisse can draw the page backdrop inside each button even through an opaque header.
  return (
    <header
      data-glisse-refraction="off"
      className="fixed inset-x-0 top-0 z-[15] flex h-14 items-center justify-between gap-2 bg-background px-3 lg:hidden"
    >
      <SidebarTrigger size="lg" icon={<Menu size={20} aria-hidden />} className="!size-11" aria-label="Open menu" />
      <Link href="/" className="absolute left-1/2 -translate-x-1/2 py-3 font-header text-base italic">
        waterloo.app
      </Link>
      <Toolbar aria-label="Account" className={accountToolbar} items={[[signedIn
        ? { label: "Profile", href: "/profile" }
        : { label: "Sign in", href: "/login" }]]} />
    </header>
  );
}
