import { cache } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import Markdown from "react-markdown";
import { PageViewTracker } from "@/components/PageViewTracker";
import { prisma } from "@/utils/prisma";
import { torontoLong } from "@/lib/torontoDate";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

const find = cache(async (slug: string) => {
  const post = await prisma.blog.findFirst({
    where: { slug, published: true },
    select: { slug: true, title: true, excerpt: true, author: true, tags: true, coverImage: true, content: true, publishedAt: true, createdAt: true },
  });
  if (!post) notFound();
  return post;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await find((await params).slug);
  return {
    title: `${post.title} | Waterloo App Blog`,
    description: post.excerpt || `Read about ${post.title} on Waterloo App`,
  };
}

export default async function BlogPostPage({ params }: Props) {
  const post = await find((await params).slug);
  const related = post.tags.length ? await prisma.blog.findMany({
    where: { published: true, slug: { not: post.slug }, tags: { hasSome: post.tags } },
    orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take: 3,
    select: { slug: true, title: true },
  }) : [];
  const date = post.publishedAt ?? post.createdAt;

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <PageViewTracker pageType="blog" metadata={{ blog_title: post.title, author: post.author, tags: post.tags }} />
      <Link href="/blog" className="text-muted-foreground hover:underline">← Blog</Link>
      <article className="mt-8">
        {post.tags.length > 0 && <p className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">{post.tags.map(tag => <span key={tag}>{tag}</span>)}</p>}
        <h1 className="font-header text-4xl tracking-tight-04 text-foreground sm:text-h2">{post.title}</h1>
        <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
          {post.author && <span>{post.author}</span>}
          <time dateTime={date.toISOString()}>{torontoLong.format(date)}</time>
        </p>
        {post.coverImage && <img src={post.coverImage} alt="" className="mt-8 aspect-[2/1] w-full rounded-2xl object-cover" />}
        <div className="prose prose-lg prose-zinc mt-10 max-w-none dark:prose-invert"><Markdown>{post.content}</Markdown></div>
      </article>
      {related.length > 0 && (
        <nav aria-labelledby="related" className="mt-16 border-t pt-8">
          <h2 id="related" className="mb-4 font-header text-2xl tracking-tight-02 text-foreground">Related</h2>
          <ul className="space-y-3">
            {related.map(item => (
              <li key={item.slug}>
                <Link href={`/blog/${encodeURIComponent(item.slug)}`} className="text-foreground hover:underline">{item.title}</Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
