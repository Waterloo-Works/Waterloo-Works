"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, LoaderCircle, Upload } from "lucide-react";
import { useDropzone } from "react-dropzone";
import { validateFile } from "@/lib/resume/review/file";
import type { Attachment, Editable, Preview } from "@/lib/resume/review/choices";
import { ResumeReview } from "./ResumeReview";

type Props = {
  current: Editable & { resumeUrl: string; resumeFileName: string };
  pending: Attachment;
  disabled: boolean;
  onReview: (reviewing: boolean) => void;
  onStage: (change: Attachment, changes: Partial<Editable>) => void;
};
type Read = { file: File; preview?: Preview; error?: string };

export function ResumeUploader({ current, pending, disabled, onReview, onStage }: Props) {
  const [read, setRead] = useState<Read | null>(null);
  const [problem, setProblem] = useState("");
  const sequence = useRef(0);
  const worker = useRef<Worker | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function stop() {
    sequence.current++;
    worker.current?.terminate();
    worker.current = null;
    if (timer.current) clearTimeout(timer.current);
  }
  useEffect(() => () => stop(), []);

  function reset() {
    stop();
    onReview(false);
    setRead(null);
    setProblem("");
  }
  function accept(patch: Partial<Editable>) {
    if (!read) return;
    onStage({ action: "replace", file: read.file }, patch);
    reset();
  }
  async function choose(file: File) {
    stop();
    const id = sequence.current;
    setProblem("");
    onReview(true);
    setRead({ file });
    const fail = (error: string) => {
      if (sequence.current !== id) return;
      stop();
      setRead({ file, error });
    };
    try {
      const issue = await validateFile(file);
      if (id !== sequence.current) return;
      if (issue) {
        reset();
        setProblem(issue);
        return;
      }
      if (/\.doc$/i.test(file.name)) {
        fail("To import fields, convert this DOC to PDF or DOCX. You can also attach the original.");
        return;
      }
      const reader = new Worker(new URL("../../lib/resume/review/worker.ts", import.meta.url));
      worker.current = reader;
      timer.current = setTimeout(() => fail("Reading took too long. Try a smaller file."), 25000);
      reader.onerror = () =>
        fail("Could not read the document. Try another file or attach it without importing.");
      reader.onmessage = ({ data }: MessageEvent<(Preview | { error: string }) & { type: string }>) => {
        // PDF.js also posts internal startup messages on the worker port.
        if (id !== sequence.current || data?.type !== "resume") return;
        if ("error" in data) {
          fail(data.error);
          return;
        }
        stop();
        setRead({ file, preview: data });
      };
      reader.postMessage(file);
    } catch {
      fail("Could not start the reader. Try another file or attach it without importing.");
    }
  }
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    disabled: disabled || !!read || !!pending,
    multiple: false,
    accept: {
      "application/pdf": [".pdf"],
      "application/msword": [".doc"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
    },
    onDrop: (files, rejected) => {
      if (rejected.length || files.length !== 1) setProblem("Choose one PDF, DOCX or DOC file.");
      else void choose(files[0]);
    },
  });
  const link = "text-sm font-medium text-foreground underline underline-offset-2 disabled:opacity-50";
  return (
    <div className="ph-no-capture ph-mask space-y-4" data-private>
      {read ? (
        <>
          <div className="flex items-center gap-2 rounded-lg bg-background px-3 py-2 text-sm">
            <FileText className="h-4 w-4 shrink-0" />
            <span className="truncate">{read.file.name}</span>
          </div>
          {read.preview ? (
            <ResumeReview preview={read.preview} current={current} accept={accept} discard={reset} />
          ) : (
            <div className="space-y-3">
              {read.error ? (
                <p role="alert" className="text-sm text-amber-900 dark:text-amber-200">
                  {read.error}
                </p>
              ) : (
                <p role="status" className="flex items-center gap-2 text-sm">
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  Reading on this device…
                </p>
              )}
              <div className="flex gap-4">
                {read.error && (
                  <button type="button" className={link} onClick={() => accept({})}>
                    Attach file only
                  </button>
                )}
                <button type="button" className={link} onClick={reset}>
                  Discard
                </button>
              </div>
            </div>
          )}
        </>
      ) : pending ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 p-4 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
          <div role="status" className="min-w-0 text-sm">
            <p className="break-all font-medium">
              {pending.action === "remove" ? "Resume marked for removal" : pending.file.name}
            </p>
            <p className="mt-1">
              Choose Save Profile below to{" "}
              {pending.action === "remove"
                ? "remove the file"
                : current.resumeUrl
                  ? "replace the saved file"
                  : "upload this file"}
              .
            </p>
          </div>
          <button type="button" className={link} disabled={disabled} onClick={() => onStage(null, {})}>
            Undo
          </button>
        </div>
      ) : (
        <>
          {current.resumeUrl && (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-background p-3">
              <a
                className="truncate text-sm underline"
                href="/api/profile/resume"
                target="_blank"
                rel="noopener noreferrer"
              >
                {current.resumeFileName || "Download resume"}
              </a>
              <button
                type="button"
                disabled={disabled}
                className={link}
                onClick={() => onStage({ action: "remove" }, {})}
              >
                Remove
              </button>
            </div>
          )}
          <div
            {...getRootProps()}
            className={`cursor-pointer rounded-xl border border-dashed p-6 text-center focus-visible:ring-2 ${isDragActive ? "border-ring bg-muted" : "border-input hover:bg-background"}`}
          >
            <input {...getInputProps()} aria-label="Choose resume" />
            <Upload className="mx-auto mb-3 h-6 w-6 text-muted-foreground" />
            <p className="text-sm font-semibold">
              {isDragActive
                ? "Drop your resume here"
                : current.resumeUrl
                  ? "Choose a replacement resume"
                  : "Choose a resume or drop it here"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">PDF or DOCX up to 5 MB · DOC attachment only</p>
          </div>
          <p className="text-xs text-muted-foreground">
            Review suggestions on this device before saving. Your file uploads only when you choose Save
            Profile.
          </p>
        </>
      )}
      {problem && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {problem}
        </p>
      )}
    </div>
  );
}
