import { collectionCard, listingMetadata } from "../listingBrand.ts";

/** The goods pages share one picture and have their own title, description and address. */
export const goodsMetadata = (title: string, description: string, path: string) =>
  listingMetadata({ ...collectionCard("resources")!, title, description }, path);

/** "Anki, Godot Engine, Inkscape, Jupyter and 6 more" */
export function named(goods: { name: string }[]) {
  const names = goods.slice(0, 4).map(good => good.name);
  const rest = goods.length - names.length;
  return rest ? names.join(", ") + ` and ${rest} more` : names.join(", ");
}
