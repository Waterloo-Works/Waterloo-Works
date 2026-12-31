import { WelcomeHeader } from "@/components/WelcomeHeader";
import { CampusBackdrop } from "@/components/CampusBackdrop";
import { CampusGoose } from "@/components/CampusGoose";

export function LoginScreen({ children }: { children: React.ReactNode }) {
  return <div className="relative isolate flex min-h-svh flex-col">
    <CampusBackdrop login />
    <WelcomeHeader login />
    <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 pb-8 pt-[max(0px,calc(26svh-5rem))] sm:px-10 md:justify-start md:pb-16 md:pt-2">
      <div className="w-full min-w-0 max-w-md rounded-3xl border bg-card px-6 py-7 shadow-[0_8px_48px_-24px_rgba(87,54,28,.2)] sm:px-10">
        <CampusGoose scene="login" className="mx-auto mb-3 w-44" />
        {children}
      </div>
    </main>
  </div>;
}
