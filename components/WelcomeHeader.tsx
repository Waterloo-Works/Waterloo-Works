import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";

export function WelcomeHeader({ login = false }: {login?: boolean}) {
  return <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-5 sm:px-10">
    <Link href="/" className="font-header text-xl italic tracking-tight-02">waterloo.app</Link>
    <nav className="flex items-center gap-2 sm:gap-6 text-sm">
      <Link href="/labs" className="px-1 py-2 hover:underline">Labs</Link>
      <ThemeToggle />
      <Link href={login ? "/job-search" : "/login"} className="rounded-full border border-input bg-card px-4 py-2.5 hover:bg-muted">
        {login ? "Jobs" : "Sign in"}
      </Link>
    </nav>
  </header>;
}
