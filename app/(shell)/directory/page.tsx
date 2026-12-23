import { DirectoryArt } from "@/components/CampusGoose";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Search, Users } from "lucide-react";
import { prisma } from "@/utils/prisma";
import { searchPeople, viewer } from "@/lib/directory/server";
import { MemberSettings } from "./MemberSettings";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Waterloo directory | Waterloo.app",
  description: "Find Waterloo people by name, role or organization. Each member has verified two email addresses and chosen to appear.",
};

export default async function Directory({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const page = Math.min(501, Math.max(1, Math.floor(Number(params.page)) || 1));
  const [id, people] = await Promise.all([viewer(), searchPeople(q, (page - 1) * 20, 21)]);
  const member = id ? await prisma.directoryMember.findUnique({ where: { userId: id } }) : null;
  const url = (n: number) => ({ pathname: "/directory", query: { q, page: n } });

  return <div className="mx-auto max-w-5xl px-6 py-10 sm:px-10 sm:py-16">
    <DirectoryArt className="float-right ml-3 mt-1 w-20 sm:w-28"/>
    <p className="mb-3 inline-flex items-center gap-2 text-sm text-muted-foreground"><BadgeCheck size={17} /> Waterloo community</p>
    <h1 className="font-header text-4xl tracking-tight sm:text-5xl">People directory</h1>
    <p className="mt-4 max-w-xl leading-relaxed text-muted-foreground">Find classmates and alumni by name, role or organization. Members verify a Waterloo inbox and a second email. Roles and affiliations are self-reported.</p>
    <div className="mt-8 grid items-start gap-8 xl:grid-cols-[1fr_22rem]">
      <section className="min-w-0">
        <form action="/directory" className="flex items-center gap-3 rounded-xl border bg-card px-4 py-2">
          <Search className="text-muted-foreground shrink-0" size={18}/>
          <input className="min-w-0 flex-1 bg-transparent py-2 outline-none" type="search" aria-label="Search people"
            maxLength={80} name="q" defaultValue={q} placeholder="Name, role or organization" />
          <button className="text-sm font-medium hover:underline">Search</button>
        </form>
        {people.length ? <ul className="divide-y">
          {people.slice(0,20).map((person, i) => <li key={i} className="flex gap-4 py-6 items-center">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted font-header text-xl">{person.name.slice(0,1)}</div>
            <div className="min-w-0 flex-1 break-words">
              <h2 className="text-lg font-semibold">{person.name}</h2>
              <p className="text-sm text-muted-foreground">{[person.headline, person.organization].filter(Boolean).join(" · ")}</p>
            </div>
            {person.linkedin && <a href={person.linkedin} target="_blank" rel="noopener noreferrer" className="inline-flex text-sm hover:underline">LinkedIn <ArrowUpRight size={15}/></a>}
          </li>)}
        </ul> : <div className="my-8 rounded-2xl border border-dashed p-7">
          <Users size={25} className="mb-5 text-muted-foreground" />
          <h2 className="text-xl font-medium">{q || page > 1 ? "No matches" : "No public profiles yet"}</h2>
          {q || page > 1 ? <Link href="/directory" className="mt-2 block underline">Clear search</Link> :
            <p className="mt-2 max-w-sm leading-relaxed text-muted-foreground">Verified members appear here when they publish a card. Both email addresses stay private.</p>}
        </div>}
        <nav className="mt-6 flex justify-between text-sm underline">
          {page > 1 && <Link href={url(page - 1)}>Previous</Link>}
          {people.length > 20 && <Link href={url(page + 1)}>Next</Link>}
        </nav>
        <Link href="/agents" className="inline-flex items-center text-sm text-muted-foreground hover:underline">Search with an agent <ArrowUpRight size={16}/></Link>
      </section>
      <aside className="rounded-2xl border bg-card p-6 shadow-sm">
        {id ? <MemberSettings member={member} /> : <>
          <h2 className="font-header text-2xl">Join the directory</h2>
          <p className="my-4 text-sm leading-relaxed text-muted-foreground">Sign in, verify both addresses and choose the details you want to share. You can hide your card at any time.</p>
          <Link href="/login?next=/directory" className="block rounded-lg bg-primary py-3 text-center text-sm font-medium text-primary-foreground">Sign in to join</Link>
        </>}
      </aside>
    </div>
  </div>;
}
