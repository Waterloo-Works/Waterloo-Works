import { origin } from "../listingBrand.ts";
import { categoryPath, findCategory, goodPath } from "./categories.ts";

const context = "https://schema.org";

export const goodsList = (name: string, goods: { slug: string; name: string }[]) => ({
  "@context": context,
  "@type": "ItemList",
  name,
  numberOfItems: goods.length,
  itemListElement: goods.map((good, index) => ({
    "@type": "ListItem", position: index + 1, name: good.name, url: origin + goodPath(good.slug),
  })),
});

// Schema.org has no "free" field for these two: an API is a service, and an offer is not a work.
const notWorks = new Set(["WebAPI", "Offer"]);

export function goodData(good: { slug: string; name: string; description: string; url: string; category: string }) {
  const category = findCategory(good.category);
  const type = category?.type ?? "WebSite";
  const trail = [
    { name: "Resources", path: "/resources" },
    ...(category ? [{ name: category.title, path: categoryPath(category.slug) }] : []),
    { name: good.name, path: goodPath(good.slug) },
  ];
  return {
    "@context": context,
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: trail.map(({ name, path }, index) => ({
          "@type": "ListItem", position: index + 1, name, item: origin + path,
        })),
      },
      {
        "@type": type, name: good.name, description: good.description, url: good.url,
        ...(notWorks.has(type) ? {} : { isAccessibleForFree: true }),
      },
    ],
  };
}
