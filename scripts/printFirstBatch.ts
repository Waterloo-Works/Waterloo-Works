import firstBatch from "../lib/goods/firstBatch.json" with { type: "json" };

// Prints one statement that adds the first batch of goods, unpublished. It never opens a database connection, and a good
// whose address is already taken is left as it is, so running the statement again changes nothing.
const text = (value: string) => "'" + value.replaceAll("'", "''") + "'";
const rows = firstBatch.map(good => "  (" + [
  "gen_random_uuid()::text",
  ...[good.slug, good.name, good.url, good.category, good.description, good.content].map(text),
  `ARRAY[${good.tags.map(text).join(", ")}]`,
  "false", "timezone('utc', now())",
].join(", ") + ")");

console.log(`INSERT INTO public."Resource" (id, slug, name, url, category, description, content, tags, published, "updatedAt") VALUES
${rows.join(",\n")}
ON CONFLICT (slug) DO NOTHING;`);
