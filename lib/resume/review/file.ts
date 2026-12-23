const formats = {
  pdf: { mime: "application/pdf", magic: [37, 80, 68, 70, 45] },
  docx: {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    magic: [80, 75, 3, 4],
  },
  doc: { mime: "application/msword", magic: [208, 207, 17, 224, 161, 177, 26, 225] },
};
export const maxFileSize = 5 * 1024 * 1024;

export async function validateFile(file: File) {
  if (!file.size) return "The file is empty.";
  if (file.size > maxFileSize) return "Choose a file up to 5 MB.";
  const ext = file.name.match(/\.([a-z]+)$/i)?.[1].toLowerCase();
  if (!ext || !(ext === "pdf" || ext === "doc" || ext === "docx") || file.name.length > 255) {
    return "Choose a PDF, DOCX or DOC file with a shorter file name.";
  }
  const { mime, magic } = formats[ext];
  const head = new Uint8Array(await file.slice(0, magic.length).arrayBuffer());
  if (file.type !== mime || !magic.every((b, i) => head[i] === b)) {
    return "The file contents do not match the document type. Try exporting it again.";
  }
}
