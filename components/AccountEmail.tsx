import { isWaterlooEmail } from "@/lib/auth/waterloo";

export function AccountEmail({
  email,
  tone,
  id,
}: {
  email?: string | null;
  tone: "sidebar" | "header";
  id?: string;
}) {
  const waterloo = isWaterlooEmail(email);
  return (
    <p
      id={id}
      className={
        tone === "sidebar"
          ? "flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-sidebar-foreground/60"
          : "mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground"
      }
    >
      <span className="max-w-full truncate">{email}</span>
      {waterloo && (
        <span
          className={
            tone === "sidebar"
              ? "rounded-full border border-sidebar-border px-1.5 text-sidebar-foreground/80"
              : "rounded-full border border-border px-1.5 text-foreground/80"
          }
        >
          Waterloo
        </span>
      )}
    </p>
  );
}
