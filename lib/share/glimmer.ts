import { BufferTarget, EncodedPacket, EncodedVideoPacketSource, Mp4OutputFormat, Output } from "mediabunny";

// One custom AVC picture per link. Every later picture references that same
// original, including the displaced glass, so lettering never moves or degrades.
export const width = 576;
export const height = 304;
const columns = width / 16;
const rows = height / 16;
const fps = 24;
const seconds = 10;

class Bits {
  bytes: number[] = [];
  offset = 0;
  write(value: number, length = 1) {
    for (let i = length - 1; i >= 0; --i) {
      if (!this.offset) this.bytes.push(0);
      this.bytes[this.bytes.length - 1] |= ((value >> i) & 1) << (7 - this.offset);
      this.offset = (this.offset + 1) % 8;
    }
  }
  ue(value: number) {
    this.write(value + 1, 2 * Math.floor(Math.log2(value + 1)) + 1);
  }
  se(value: number) { this.ue(value <= 0 ? -2 * value : 2 * value - 1); }
  finish() { this.write(1); return this.bytes; }
}

function parameters() {
  const sps = new Bits();
  sps.ue(0); sps.ue(0); sps.ue(0); sps.ue(6); // four-bit frame number, ten-bit POC
  sps.ue(1); sps.write(0); // one reference
  sps.ue(columns - 1); sps.ue(rows - 1); sps.write(0b1100, 4);
  const pps = new Bits();
  pps.ue(0); pps.ue(0); pps.write(0, 2); pps.ue(0); pps.ue(0); pps.ue(0);
  pps.write(0b100, 3); // weighted P prediction, no B pictures
  pps.ue(0); pps.ue(0); pps.ue(0); pps.write(0b100, 3);
  return [0, 0, 0, 1, 0x67, 77, 0, 30, ...sps.finish(), 0, 0, 0, 1, 0x68, ...pps.finish()];
}

// A bounded Main-profile I_PCM picture. No native codec or runtime WASM compilation.
// Store the poster in video-range BT.601 4:2:0. Each macroblock carries 384 bytes.
function poster(pixels: Uint8Array | Uint8ClampedArray, sourceWidth: number, sourceHeight: number) {
  if (pixels.length !== sourceWidth * sourceHeight * 4) throw new Error("Expected RGBA");
  const header = new Bits();
  header.ue(0); header.ue(2); header.ue(0); header.write(0, 4); header.ue(0);
  header.write(0, 10); header.write(0, 2); header.se(0); header.ue(1); header.ue(25);
  const prefix = [...parameters(), 0, 0, 0, 1, 0x65, ...header.bytes];
  const result = new Uint8Array(prefix.length + columns * rows * 386 - 1);
  // Supersample the poster to retain the fine serif strokes at bubble size.
  const dx = sourceWidth > width ? 4 : 0;
  const dy = sourceHeight > height ? 4 * sourceWidth : 0;
  result.set(prefix);
  for (let y = 0; y < height; y++) {
    const line = Math.floor(y * sourceHeight / height) * sourceWidth;
    for (let x = 0; x < width; x++) {
      const i = 4 * (line + Math.floor(x * sourceWidth / width));
      const r = (pixels[i] + pixels[i + dx] + pixels[i + dy] + pixels[i + dx + dy]) >> 2;
      const g = (pixels[i + 1] + pixels[i + dx + 1] + pixels[i + dy + 1] + pixels[i + dx + dy + 1]) >> 2;
      const b = (pixels[i + 2] + pixels[i + dx + 2] + pixels[i + dy + 2] + pixels[i + dx + dy + 2]) >> 2;
      const block = (y >> 4) * columns + (x >> 4);
      const start = prefix.length + block * 386;
      if (block && !(x % 16 || y % 16)) result[start - 2] = 0x0d; // aligned ue(25)
      result[start + (y % 16) * 16 + x % 16] = 16 + ((66 * r + 129 * g + 25 * b + 128) >> 8);
      if ((x | y) & 1) continue;
      const uv = start + 256 + ((y % 16) >> 1) * 8 + ((x % 16) >> 1);
      result[uv] = 128 + ((-38 * r - 74 * g + 112 * b + 128) >> 8);
      result[uv + 64] = 128 + ((112 * r - 94 * g - 18 * b + 128) >> 8);
    }
  }
  result[result.length - 1] = 0x80;
  return result;
}

// A slice can copy a band from the original with a luma offset and quarter-pixel
// motion vector. The player does the actual refraction and interpolation.
function band(out: number[], frame: number, start: number, length: number, light = 0, x = 0, y = 0) {
  if (!length) return;
  const bits = new Bits();
  bits.ue(start); bits.ue(0); bits.ue(0); bits.write(1, 4); bits.write(2 * frame, 10);
  bits.write(0, 2); bits.ue(0); bits.ue(0);
  bits.write(light ? 1 : 0);
  if (light) { bits.se(1); bits.se(light); }
  bits.write(0); bits.se(0); bits.ue(1);
  if (!x && !y) bits.ue(length);
  else {
    bits.ue(0); bits.ue(0); bits.se(x); bits.se(y); bits.ue(0);
  }
  out.push(0, 0, 0, 1, 1, ...bits.finish());
}

function reflection(frame: number, progress: number) {
  const out: number[] = [];
  let next = 0;
  for (let row = 3; row < 16; row++) {
    const center = 23 + progress * 18 + (9 - row) * 0.29 + 0.46 * Math.sin(row * 0.82 + progress * 5);
    for (let col = 27; col < columns; col++) {
      const distance = col - center;
      const strength = Math.exp(-0.54 * distance ** 2) * Math.sin(Math.PI * (row - 2) / 14);
      if (strength < 0.09) continue;
      const index = row * columns + col;
      band(out, frame, next, index - next);
      band(out, frame, index, 1, Math.round(38 * strength), Math.round(-10 * distance * strength),
        Math.round(4 * Math.cos(row / 2 + progress * 5) * strength));
      next = index + 1;
    }
  }
  band(out, frame, next, columns * rows - next);
  return new Uint8Array(out);
}

// Reuse the same two sweeps across all links in an isolate, without a video file.
let loop: { time: number; bytes: Uint8Array }[] | undefined;
function motion() {
  if (loop) return loop;
  loop = [];
  for (let cycle = 0; cycle < 2; cycle++) {
    for (let step = 0; step <= 68; step++) {
      const frame = cycle * 5 * fps + 16 + step;
      loop.push({ time: frame / fps, bytes: reflection(frame, step / 68) });
    }
  }
  return loop;
}

export async function glimmerVideo(pixels: Uint8Array | Uint8ClampedArray, w: number, h: number) {
  const target = new BufferTarget();
  const output = new Output({ target, format: new Mp4OutputFormat({ fastStart: "in-memory" }) });
  const video = new EncodedVideoPacketSource("avc");
  output.addVideoTrack(video);
  output.setMetadataTags({ creationTime: null });
  await output.start();
  const frames = motion();
  await video.add(new EncodedPacket(poster(pixels, w, h), "key", 0, frames[0].time), {
    decoderConfig: { codec: "avc1.4D001E", codedWidth: width, codedHeight: height },
  });
  for (const [index, frame] of frames.entries()) {
    const end = frames[index + 1]?.time ?? seconds;
    await video.add(new EncodedPacket(frame.bytes, "delta", frame.time, end - frame.time));
  }
  await output.finalize();
  return target.buffer!;
}
