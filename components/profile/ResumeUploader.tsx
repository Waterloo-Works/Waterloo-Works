"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FileText, LoaderCircle, Upload } from "lucide-react";
import { useDropzone } from "react-dropzone";
import { focusStep, ignoreHeldEnter } from "@/lib/nearbyFocus";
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
  const captionId = useId();
  const noteId = useId();
  const area = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const note = useRef<HTMLDivElement>(null);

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
        fail("DOC files can't be read. Use a PDF or DOCX.");
        return;
      }
      const reader = new Worker(new URL("../../lib/resume/review/worker.ts", import.meta.url));
      worker.current = reader;
      timer.current = setTimeout(() => fail("Reading took too long. Try a smaller file."), 25000);
      reader.onerror = () => fail("Couldn't read this file.");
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
      fail("Couldn't read this file.");
    }
  }
  const { getRootProps, getInputProps, inputRef, isDragActive } = useDropzone({
    disabled: disabled || !!read || !!pending,
    noKeyboard: true,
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
  const step = read ? (read.preview ? "review" : "reading") : pending ? "staged" : "choose";
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    // The review opens when the reading ends, not on a press, so it must not scroll someone who has moved down the page.
    focusStep(area.current!, (heading.current ?? note.current ?? inputRef.current)!, { preventScroll: step === "review" });
  }, [step, inputRef]);
  const link = "text-sm font-medium text-foreground underline underline-offset-2 disabled:opacity-50 max-lg:min-h-11";
  // A narrow screen shows the whole file name on as many lines as it needs.
  const fileName = "truncate max-lg:whitespace-normal max-lg:break-words";
  return (
    <div ref={area} className="ph-no-capture ph-mask space-y-4" data-private>
      {read ? (
        <>
          <div className="flex items-center gap-2 rounded-lg bg-background px-3 py-2 text-sm">
            <FileText className="h-4 w-4 shrink-0" />
            {/* A new heading for each step, because focusing the one that already has focus reads nothing out. */}
            <h3 key={step} ref={heading} tabIndex={-1} className={fileName + " font-body text-sm tracking-normal outline-offset-2 max-lg:scroll-mt-20"}>
              {read.preview && <span className="sr-only">Review </span>}
              {read.file.name}
            </h3>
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
                  Reading…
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
          <div ref={note} id={noteId} tabIndex={-1} role="group" aria-labelledby={noteId} className="min-w-0 text-sm outline-offset-4 max-lg:scroll-mt-20">
            <p className="break-words font-medium">
              {pending.action === "remove" ? current.resumeFileName || "Resume" : pending.file.name}
            </p>
            <p className="mt-1">
              {pending.action === "remove"
                ? "Removed when you save."
                : current.resumeUrl
                  ? "Replaces your current resume when you save."
                  : "Uploads when you save."}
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
                className={fileName + " text-sm underline max-lg:py-3"}
                href="/api/profile/resume"
                target="_blank"
                rel="noopener noreferrer"
              >
                {current.resumeFileName || "Download resume"}
              </a>
              <button
                type="button"
                disabled={disabled}
                className={link + " shrink-0"}
                onClick={() => onStage({ action: "remove" }, {})}
              >
                Remove
              </button>
            </div>
          )}
          <div
            {...getRootProps()}
            className={`cursor-pointer rounded-xl border border-dashed p-6 text-center ring-ring has-[:focus-visible]:ring-2 ${isDragActive ? "border-ring bg-muted" : "border-input hover:bg-background"}`}
          >
            <input {...getInputProps({ tabIndex: 0, disabled, onKeyDown: ignoreHeldEnter })} aria-labelledby={captionId} />
            <Upload className="mx-auto mb-3 h-6 w-6 text-muted-foreground" />
            <p id={captionId} className="text-sm font-semibold">
              {isDragActive
                ? "Drop your resume here"
                : current.resumeUrl
                  ? "Replace resume"
                  : "Choose or drop a resume"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">PDF, DOCX or DOC, up to 5 MB</p>
          </div>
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
