import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import FaviconImage from "@/components/FaviconImage";
import { companyCard, listingMetadata } from "@/lib/listingBrand";
import { prisma } from "@/utils/prisma";
import { getFaviconUrl } from "@/lib/favicon";

export const dynamic = 'force-dynamic';

const getPartner = cache(async (slug: string) => {
  if (slug.length > 120 || !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/i.test(slug)) notFound();

  const company = await prisma.company.findUnique({
    where: { slug: slug.toLowerCase() },
    select: { name: true, website: true, summary: true, slug: true },
  }).catch(() => null);
  const name = company?.name || slug.charAt(0).toUpperCase() + slug.slice(1);
  return { company, name, logo: getFaviconUrl(company?.website) };
});

export async function generateMetadata({ params }: { params: Promise<{ company: string }> }) {
  const { company, logo } = await getPartner((await params).company);
  if (!company) return { title: "Partnerships | Waterloo.app", robots: { index: false } };
  return listingMetadata(companyCard(company, 0, logo, true), "/partnerships/" + encodeURIComponent(company.slug));
}

export default async function PartnershipsPage({
  params,
}: {
  params: Promise<{ company: string }>;
}) {
  const { company } = await params;

  const { name: companyName, logo } = await getPartner(company);

  return (
    <main className="relative flex min-h-svh items-center justify-center bg-black px-6 py-12 text-center text-white">
      <Image src="/hero.png" alt="" fill priority className="object-cover opacity-40" />
      <div className="relative w-full max-w-3xl break-words">
        <div className="mb-8 flex items-center justify-center gap-4">
          <FaviconImage src={logo} company={companyName} className="size-20 md:size-24" />
          <Image
            src="/gooselogo.png"
            alt="waterloo.app logo"
            width={96}
            height={96}
            className="size-20 rounded-lg bg-white object-contain p-2 md:size-24"
          />
        </div>
        <h1 className="text-balance font-header text-h3 tracking-tight-02 sm:text-h2 sm:tracking-tight-04">
          {companyName}
        </h1>
        <p className="mt-4 text-balance text-lg md:text-xl">
          Let&apos;s work together to connect {companyName} with Waterloo students.
        </p>
        <Link
          href="/post-job"
          className="mt-8 inline-block rounded-full bg-white px-8 py-3 text-lg font-medium text-black transition-colors hover:bg-white/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white active:bg-white/80"
        >
          Post a job
        </Link>
      </div>
    </main>
  );
}
