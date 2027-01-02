/** Structured data for search engines. Escaping "<" keeps a name that holds "</script>" from ending the script. */
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json"
    dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replaceAll("<", "\\u003c") }} />;
}
