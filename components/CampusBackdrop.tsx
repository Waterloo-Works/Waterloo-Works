import Image from "next/image";

export function CampusBackdrop({ login = false }: { login?: boolean }) {
  return (
    <div aria-hidden data-glisse-backdrop="" className={`pointer-events-none absolute inset-x-0 top-0 -z-10 select-none md:bottom-0 md:h-auto ${login ? "h-[52svh]" : "h-[46svh]"}`}>
      <Image src="/hero.png" alt="" fill priority unoptimized
        className="object-cover object-[100%_top] md:object-right-top" />
      <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-background/30 md:hidden" />
      <div className="absolute inset-x-0 top-0 hidden h-28 bg-gradient-to-b from-black/65 to-transparent dark:block" />
      <div className={`absolute inset-0 hidden bg-gradient-to-r from-background via-background/85 via-[31%] to-transparent to-[71%] md:block ${login ? "opacity-40" : ""}`} />
      <div className="absolute inset-0 hidden dark:bg-[#1f1711]/40 md:block" />
      <div className="absolute inset-x-0 bottom-0 hidden h-32 bg-gradient-to-t from-background via-background/85 to-transparent md:block" />
    </div>
  );
}
