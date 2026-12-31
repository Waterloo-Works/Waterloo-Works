import Link from "next/link";
import type { Metadata } from "next";
import { PageViewTracker } from "@/components/PageViewTracker";
import { prisma } from "@/utils/prisma";
import { torontoLong } from "@/lib/torontoDate";

// Builds run without the database, so posts are read on each visit.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Blog | Waterloo App",
  description: "Articles, insights, and updates from Waterloo App",
};

export default async function BlogIndexPage() {
  const posts = await prisma.blog.findMany({
    where: { published: true },
    orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    select: { slug: true, title: true, excerpt: true, author: true, tags: true, coverImage: true, publishedAt: true, createdAt: true },
  });

  return (
    <div className="mx-auto max-w-4xl px-6 py-12">
      <PageViewTracker pageType="blog_index" metadata={{ total_posts: posts.length }} />
      <h1 className="mb-12 font-header text-4xl tracking-tight-04 text-foreground sm:text-h2">Blog</h1>
      <div className="space-y-12">
        {posts.map(post => {
          const date = post.publishedAt ?? post.createdAt;
          return (
            <article key={post.slug}>
              <Link href={`/blog/${encodeURIComponent(post.slug)}`} className="group block space-y-3">
                {post.coverImage && <img src={post.coverImage} alt="" className="aspect-[2/1] w-full rounded-2xl object-cover" />}
                {post.tags.length > 0 && <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">{post.tags.map(tag => <span key={tag}>{tag}</span>)}</p>}
                <h2 className="font-header text-2xl tracking-tight-02 text-foreground group-hover:underline md:text-3xl">{post.title}</h2>
                {post.excerpt && <p className="line-clamp-3 text-lg leading-normal text-muted-foreground">{post.excerpt}</p>}
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  {post.author && <span>{post.author}</span>}
                  <time dateTime={date.toISOString()}>{torontoLong.format(date)}</time>
                </p>
              </Link>
            </article>
          );
        })}
      </div>
    </div>
  );
}
