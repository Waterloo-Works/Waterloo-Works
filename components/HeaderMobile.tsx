import { Menu } from "lucide-react";
import Link from "next/link";
import { SidebarTrigger, Toolbar } from "glisse";

export default function HeaderMobile({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="fixed inset-x-0 top-0 z-[15] flex h-14 items-center justify-between gap-2 px-3 lg:hidden">
      <SidebarTrigger size="lg" icon={<Menu size={20} aria-hidden />} className="!size-11" aria-label="Open menu" />
      <Link href="/" className="absolute left-1/2 -translate-x-1/2 py-3 font-header text-base italic">
        waterloo.app
      </Link>
      <Toolbar aria-label="Account" items={[[signedIn
        ? { label: "Profile", href: "/profile" }
        : { label: "Sign in", href: "/login" }]]} />
    </header>
  );
}
