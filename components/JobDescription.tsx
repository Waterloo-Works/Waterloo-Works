import Markdown from "react-markdown";
import { referred } from "@/lib/referral";

export function JobDescription({ markdown, heading: Heading = "h2" }: {
  markdown: string | null;
  heading?: "h2" | "h3" | "h4";
}) {
  if (!markdown) return null;

  return (
    <section className="prose prose-base mt-6 max-w-none break-words dark:prose-invert prose-headings:text-2xl prose-headings:font-normal prose-headings:tracking-tight-02 prose-li:marker:text-foreground prose-headings:text-foreground prose-p:leading-relaxed prose-p:text-foreground">
      <Markdown components={{
        h2: ({ children }) => <Heading className="font-header">{children}</Heading>,
        a: ({ href, children }) => <a href={href ? referred(href) : undefined} rel="noopener noreferrer">{children}</a>,
      }}>
        {markdown}
      </Markdown>
    </section>
  );
}
