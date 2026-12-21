import { cache } from "react";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import Markdown from "react-markdown";
import { prisma } from "@/utils/prisma";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{slug: string}> };

const find = cache(async (slug: string) => {
  const item = await prisma.resource.findFirst({
    where: { slug, published: true },
    select: { name: true, description: true, content: true, category: true, url: true },
  });
  if (!item) notFound();
  return item;
});

export async function generateMetadata({ params }: Props) {
  const item = await find((await params).slug);
  return { title: item.name + " · Waterloo.app", description: item.description };
}

export default async function ResourcePage({params}: Props) {
  const item = await find((await params).slug);
  return <article className="mx-auto max-w-3xl px-6 py-12">
    <p className="text-sm text-muted-foreground">{item.category}</p>
    <h1 className="my-4 font-header text-4xl tracking-tight-04 sm:text-h2">{item.name}</h1>
    <p className="mb-6 leading-relaxed text-muted-foreground">{item.description}</p>
    {/^https?:\/\//i.test(item.url) && <a href={item.url} target="_blank" rel="noopener noreferrer"
      className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm text-primary-foreground">
      Visit resource <ArrowUpRight size={16}/>
    </a>}
    {item.content && <div className="prose mt-8 dark:prose-invert"><Markdown>{item.content}</Markdown></div>}
  </article>;
}
