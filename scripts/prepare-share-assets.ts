import { copyFile, mkdir, readFile } from "node:fs/promises";
import sharp from "sharp";

// The only sources are the existing campus art and the reviewed local icon manifest.
// Rasterize once at build time for Apple touch icons and social clients without SVG.
async function prepare() {
  const out = "public/share-assets";
  await mkdir(out, { recursive: true });
  const font = "node_modules/@fontsource/libre-baskerville";
  const icons: Record<string, { file: string }> = JSON.parse(await readFile("public/company-icons/index.json", "utf8"));
  await Promise.all([
    copyFile(font + "/files/libre-baskerville-latin-400-normal.woff", out + "/heading.woff"),
    copyFile(font + "/LICENSE", out + "/LICENSE.txt"),
    sharp("public/hero.png").resize(960, 630).flatten({ background: "#faf5e9" }).jpeg({ quality: 86 }).toFile(out + "/campus.jpg"),
    sharp("public/gooselogo.png").resize(180, 180, { fit: "contain", background: "#fffaf0" }).png().toFile(out + "/waterloo.png"),
    ...Object.values(icons).filter(({ file }) => file.endsWith(".svg")).map(({ file }) =>
      sharp("public/company-icons/" + file).resize(180, 180, { fit: "contain", background: "white" })
        .flatten({ background: "white" }).png().toFile(out + "/" + file.replace(/\.svg$/, ".png"))),
  ]);
}

prepare().catch(error => { console.error(error); process.exitCode = 1; });
