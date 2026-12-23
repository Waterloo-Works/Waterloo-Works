import { strict as assert } from "node:assert";
import test from "node:test";
import { glimmerVideo, width, height } from "./glimmer.ts";
import { videoResponse } from "./range.ts";

test("a ten-second MP4 uses the same motion for different posters and stays under 400 kB", async () => {
  const rgba = new Uint8Array(width * height * 4);
  const a = Buffer.from(await glimmerVideo(rgba, width, height));
  const b = Buffer.from(await glimmerVideo(rgba.fill(255), width, height));
  assert.equal(a.toString("ascii", 4, 8), "ftyp");
  assert.ok(a.includes("avc1") && a.indexOf("moov") < a.indexOf("mdat"));
  const header = a.indexOf("mvhd");
  assert.equal(a.readUInt32BE(header + 20) / a.readUInt32BE(header + 16), 10);
  assert.ok(a.byteLength < 400000);
  assert.equal(a.length, b.length);
  assert.notDeepEqual(a.subarray(-80000), b.subarray(-80000));
  assert.deepEqual(a.subarray(-50000), b.subarray(-50000));
});

test("video supports probe, open-ended, suffix, conditional and invalid byte ranges", async () => {
  const bytes = new Uint8Array([1, 2, 3, 4, 5]).buffer;
  const read = (range: string, method = "GET", extra = {}) => videoResponse(
    new Request("https://example.org/preview.mp4", { method, headers: { range, ...extra } }), bytes, new Headers());
  const probe = read("bytes=0-1");
  assert.equal(probe.status, 206);
  assert.equal(probe.headers.get("content-range"), "bytes 0-1/5");
  assert.deepEqual(new Uint8Array(await probe.arrayBuffer()), new Uint8Array([1, 2]));
  assert.equal(read("bytes=2-").headers.get("content-length"), "3");
  assert.equal(read("bytes=-2").headers.get("content-range"), "bytes 3-4/5");
  assert.equal(read("bytes=100-").status, 416);
  assert.equal(read("bytes=2-1").status, 416);
  assert.equal(read("bytes=0-1", "GET", { "if-range": "stale" }).status, 200);
  assert.equal((await read("bytes=0-1", "HEAD").arrayBuffer()).byteLength, 0);
});
