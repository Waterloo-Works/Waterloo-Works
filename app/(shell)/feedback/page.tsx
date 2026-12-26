import { FeedbackForm } from "./FeedbackForm";

export const metadata = { title: "Send feedback | Waterloo.app" };

export default function FeedbackPage() {
  return <div className="mx-auto w-full min-w-0 max-w-2xl px-5 py-6 sm:px-10 sm:py-10">
    <h1 className="font-header text-4xl tracking-tight-04 sm:text-h2">Send feedback</h1>
    <p className="mt-3 text-pretty text-muted-foreground">
      Tell us what you were looking for, such as a role, company or city we’re missing. Leave out your name and contact details, since we can’t reply to notes.
    </p>
    <FeedbackForm />
  </div>;
}
