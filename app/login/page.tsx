import { WelcomeHeader } from "@/components/WelcomeHeader";
import LoginClient from "./pageClient";

export const metadata = { title: "Sign in · Waterloo.app" };

export default function LoginPage() {
  return <div className="flex min-h-svh flex-col bg-[radial-gradient(ellipse_at_center,#eaa64c18,transparent_70%)]">
    <WelcomeHeader login />
    <main className="flex flex-1 items-center justify-center px-4 pb-12 pt-3 sm:pb-16">
      <div className="w-full max-w-md">
        <LoginClient />
      </div>
    </main>
  </div>;
}
