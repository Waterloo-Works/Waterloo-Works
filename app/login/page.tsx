import { LoginScreen } from "./LoginScreen";
import LoginClient from "./pageClient";

export const metadata = { title: "Sign in · Waterloo.app" };

export default function LoginPage() {
  return <LoginScreen><LoginClient /></LoginScreen>;
}
