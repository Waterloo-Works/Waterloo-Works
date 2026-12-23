import { WelcomeHeader } from "@/components/WelcomeHeader";
import { CampusBackdrop } from "@/components/CampusBackdrop";
import LoginClient from "./pageClient";

export const metadata = { title: "Sign in · Waterloo.app" };

export default function LoginPage() {
  return <div className="relative isolate flex min-h-svh flex-col">
    <CampusBackdrop login />
    <WelcomeHeader login />
    <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 pb-8 pt-[max(0px,calc(26svh-5rem))] sm:px-10 md:justify-start md:pb-16 md:pt-2">
      <div className="w-full max-w-md">
        <LoginClient />
      </div>
    </main>
  </div>;
}
