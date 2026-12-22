// Messages and Safari probe the first bytes, then request the remaining segment.
export function videoResponse(request: Request, bytes: ArrayBuffer, headers: Headers) {
  const size = bytes.byteLength;
  headers.set("Content-Type", "video/mp4");
  headers.set("Accept-Ranges", "bytes");
  headers.set("Content-Length", String(size));
  if (request.method === "HEAD") return new Response(null, { headers });
  const range = request.headers.get("range");
  const validator = request.headers.get("if-range");
  if (!range || (validator && validator !== headers.get("etag"))) return new Response(bytes, { headers });
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) return new Response(bytes, { headers });
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (start > end || start >= size) {
    return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size, "Cache-Control": "no-store" } });
  }
  headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(bytes.slice(start, end + 1), { status: 206, headers });
}
