import Link from "next/link";
import { Toolbar } from "glisse";
import { ThemeToggle } from "./ThemeToggle";

export function WelcomeHeader({ login = false }: {login?: boolean}) {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-5 sm:px-10">
      <Link href="/" className="py-2 font-header text-lg italic tracking-tight-02 sm:text-xl">waterloo.app</Link>
      <Toolbar aria-label="Navigation" items={[
        [{ label: "Labs", href: "/labs" }, login ? { label: "Jobs", href: "/job-search" } : { label: "Sign in", href: "/login" }],
        <ThemeToggle key="theme" />,
      ]} />
    </header>
  );
}
