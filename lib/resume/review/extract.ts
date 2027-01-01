import { getDocumentProxy } from "unpdf";
import { unzipSync } from "fflate";
import { SaxesParser } from "saxes";

export const maxSize = 5 * 1024 * 1024;
export const docMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export class PreviewError extends Error {
  status: number;
  constructor(message: string, status = 422) {
    super(message);
    this.status = status;
  }
}
const tooLong = () => new PreviewError("Use a shorter resume (up to 12 pages or 100,000 characters).");

export type DocumentLink = { page: number; label: string; url: string };
// From this place in a page's text, how the file sets it: a PDF font and size, or Word's formatting.
export type Mark = { at: number; look: string };
const hasWord = (text: string) => /[\p{L}\p{N}]/u.test(text);

async function fromPdf(bytes: Uint8Array, links: DocumentLink[], marks: Mark[][]) {
  const pdf = await getDocumentProxy(bytes, { verbosity: 0 });
  try {
    if (pdf.numPages > 12) throw tooLong();
    const pages: string[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const { items } = await page.getTextContent();
      // Read destinations without visiting any URL. Only retain matching visible labels.
      const annotations: { rect: number[]; url: string }[] = await page.getAnnotations().catch(() => []);
      const anchors: { rect: number[]; url: string; label: string }[] = [];
      for (const a of annotations.slice(0, 150)) {
        if (!a.url || !a.rect || !/^https?:\/\//i.test(a.url)) continue;
        try {
          const u = new URL(a.url);
          if (u.username || u.password || u.port || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)) continue;
          anchors.push({ rect: a.rect, url: u.origin + u.pathname, label: "" });
        } catch {
          continue;
        }
      }
      const pageMarks: Mark[] = [];
      let text = "";
      let baseline: number | undefined;
      let previousHeight = 0;
      let edge: number | undefined;
      for (const item of items) {
        if (!("str" in item)) continue;
        const x = item.transform[4],
          y = item.transform[5];
        if (item.str.trim()) {
          // PDF.js can synthesize one long space between different rows of a two-column header.
          if (
            baseline != null &&
            Math.abs(y - baseline) > Math.max(4, Math.min(previousHeight, item.height) * 0.75)
          ) {
            text += "\n";
            edge = undefined;
          }
          baseline = y;
          previousHeight = item.height;
          for (const anchor of anchors) {
            const [left, bottom, right, top] = anchor.rect;
            if (
              y >= bottom - 1 &&
              y <= top + 1 &&
              x + item.width / 2 >= left - 1 &&
              x + item.width / 2 <= right + 1
            ) {
              anchor.label += item.str;
            }
          }
        }
        if (edge != null && item.str && !/^\s/.test(item.str)) {
          const gap = x - edge;
          if (gap > item.height * 1.9) text += " | ";
          else if (gap > item.height * 0.16) text += " ";
        }
        // A bullet often has a font of its own, which says nothing about the words beside it.
        if (hasWord(item.str)) pageMarks.push({ at: text.length, look: `${item.fontName} ${item.height.toFixed(1)}` });
        text += item.str;
        edge = x + item.width;
        if (item.hasEOL) {
          text += "\n";
          edge = undefined;
          baseline = undefined;
        }
        if (text.length > 100000) throw tooLong();
      }
      for (const { label, url } of anchors) {
        if (label.trim()) links.push({ page: n, label: label.normalize("NFKC").trim(), url });
      }
      pages.push(text);
      marks.push(pageMarks);
    }
    return pages;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

const paragraphFormat = new Set(["numPr", "pStyle"]);
const runFormat = new Set(["b", "caps", "color", "i", "rStyle", "smallCaps", "sz", "u"]);

function fromWord(bytes: Uint8Array, marks: Mark[][]) {
  const entry = "word/document.xml";
  const xml = unzipSync(bytes, {
    filter: (f) => {
      if (f.name !== entry) return false;
      if (!f.originalSize || f.originalSize > 4_000_000) throw tooLong();
      return true;
    },
  })[entry];
  if (!xml || xml.length > 4_000_000) throw new PreviewError("This file is not a readable DOCX.");
  const parser = new SaxesParser({ xmlns: true });
  const parents: string[] = [];
  let inText = false;
  let body = "";
  let paragraph = "";
  let run = "";
  const bodyMarks: Mark[] = [];
  parser.on("doctype", () => {
    throw new PreviewError("Couldn't read this file.");
  });
  parser.on("opentag", (el) => {
    if (el.local === "p") paragraph = "";
    if (el.local === "r") run = "";
    const format = () => `${el.local}=${Object.values(el.attributes).find((a) => a.local === "val")?.value ?? ""} `;
    const owner = parents.slice(-2).join("/");
    if (owner === "p/pPr" && paragraphFormat.has(el.local)) paragraph += format();
    if (owner === "r/rPr" && runFormat.has(el.local)) run += format();
    if (el.local === "t") inText = true;
    // A tab under paragraph properties sets layout; only a run contains a typed tab.
    if (el.local === "tab" && parents.at(-1) === "r") body += " | ";
    if (el.local === "br" || el.local === "cr") body += "\n";
    parents.push(el.local);
  });
  parser.on("closetag", (el) => {
    parents.pop();
    if (el.local === "t") inText = false;
    if (el.local === "p") body += "\n";
  });
  parser.on("text", (value) => {
    if (!inText) return;
    if (hasWord(value)) bodyMarks.push({ at: body.length, look: paragraph + run || "plain" });
    body += value;
  });
  parser.write(new TextDecoder().decode(xml)).close();
  marks.push(bodyMarks);
  return [body];
}

export async function extract(file: File) {
  if (file.size > maxSize) throw new PreviewError("The file exceeds 5 MB.", 413);
  if (!file.size) throw new PreviewError("The file is empty.", 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const signature = new TextDecoder().decode(bytes.subarray(0, 5));
  const mime = file.type === "application/octet-stream" ? "" : file.type;
  const links: DocumentLink[] = [];
  const marks: Mark[][] = [];
  let pages: string[];
  let format: "pdf" | "docx";
  try {
    if (/\.pdf$/i.test(file.name) && (!mime || mime === "application/pdf") && signature === "%PDF-") {
      format = "pdf";
      pages = await fromPdf(bytes, links, marks);
    } else if (
      /\.docx$/i.test(file.name) &&
      (!mime || mime === docMime) &&
      signature.startsWith("PK\x03\x04")
    ) {
      format = "docx";
      pages = fromWord(bytes, marks);
    } else throw new PreviewError("Choose a valid PDF or DOCX file. Convert older .doc files first.", 415);
  } catch (error) {
    if (error instanceof PreviewError) throw error;
    throw new PreviewError(
      "Could not read the document. Try an unlocked PDF with selectable text or a DOCX.",
    );
  }
  if (pages.join("").length > 100000) throw tooLong();
  if ((pages.join("").match(/\p{L}/gu) ?? []).length >= 12) return { format, pages, links, marks };
  throw new PreviewError("No usable text found. Scanned resumes need OCR. Try a text-based PDF or DOCX.");
}
