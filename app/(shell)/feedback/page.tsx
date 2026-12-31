import { createClient } from "@/utils/supabase/server";
import { FeedbackForm } from "./FeedbackForm";

export const metadata = { title: "Send feedback | Waterloo.app" };

export default async function FeedbackPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return <div className="mx-auto w-full min-w-0 max-w-2xl px-5 py-6 sm:px-10 sm:py-10">
    <h1 id="feedback-heading" className="font-header text-4xl tracking-tight-04 sm:text-h2">Send feedback</h1>
    <FeedbackForm labelledBy="feedback-heading" senderEmail={user?.email ?? null} senderId={user?.id ?? null} />
  </div>;
}
