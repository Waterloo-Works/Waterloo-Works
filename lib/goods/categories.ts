export type Category = {
  /** The value kept in Resource.category and the last part of the category's address. */
  slug: string;
  /** Its name beside the others. */
  label: string;
  /** Its name on its own page. */
  title: string;
  /** What schema.org calls one of its goods. */
  type: string;
};

export const categories: Category[] = [
  { slug: "tools", label: "Tools", title: "Free tools", type: "SoftwareApplication" },
  { slug: "datasets", label: "Datasets", title: "Open datasets", type: "Dataset" },
  { slug: "apis", label: "APIs", title: "Public APIs", type: "WebAPI" },
  { slug: "credits", label: "Credits", title: "Free credits", type: "Offer" },
  { slug: "open-source", label: "Open source", title: "Open source", type: "SoftwareApplication" },
  { slug: "courses", label: "Courses", title: "Free courses", type: "Course" },
  { slug: "waterloo", label: "Waterloo", title: "Waterloo", type: "WebSite" },
];

export const findCategory = (slug: string) => categories.find(category => category.slug === slug);
export const categoryPath = (slug: string) => "/resources/category/" + encodeURIComponent(slug);
export const tagPath = (tag: string) => "/resources/tag/" + encodeURIComponent(tag);
export const goodPath = (slug: string) => "/resources/" + encodeURIComponent(slug);

/** Tags are kept as they stand in an address: "web-development" reads "web development". */
export const tagLabel = (tag: string) => tag.replaceAll("-", " ");
export const tagTitle = (tag: string) => tagLabel(tag).replace(/^./, first => first.toUpperCase());
