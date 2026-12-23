"use client";

export default function FaviconImage({ src, alt, company, className }: {
  src: string | null;
  alt?: string;
  company: string;
  className?: string;
}) {
  if (!src) return null;

  return (
    <img key={src} src={src} alt={alt ?? `${company} logo`} width={40} height={40}
      className={"shrink-0 rounded-lg bg-white object-contain p-1 shadow-sm " + (className ?? "size-10")}
      onError={event => { event.currentTarget.hidden = true; }}
    />
  );
}
