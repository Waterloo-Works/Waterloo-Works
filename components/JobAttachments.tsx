"use client";

import { useState } from "react";
import { Paperclip, X } from "lucide-react";
import { useDropzone } from "react-dropzone";
import {
  attachmentTypes, attachmentUrl, checkAttachments, formatError, maxAttachments, type JobAttachment,
} from "@/lib/postings/attachments";

type Props = {
  files: (JobAttachment | File)[];
  disabled: boolean;
  onChange: (files: Props["files"]) => void;
  onChecking: (checking: boolean) => void;
};

export function JobAttachments({ files, disabled, onChange, onChecking }: Props) {
  const [problem, setProblem] = useState("");
  const full = files.length >= maxAttachments;
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: attachmentTypes,
    disabled: disabled || full,
    noKeyboard: true,
    async onDrop(added, rejected) {
      if (rejected.length) return setProblem(formatError);
      onChecking(true);
      try {
        const issue = await checkAttachments(added, files.length);
        setProblem(issue ?? "");
        if (!issue) onChange([...files, ...added]);
      } catch {
        setProblem("Could not read the file. Try again.");
      } finally {
        onChecking(false);
      }
    },
  });

  return (
    <div className="ph-no-capture ph-mask space-y-2 text-sm" data-private>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          {...getRootProps({ role: "button" })}
          type="button"
          disabled={disabled || full}
          aria-describedby="file-limits"
          className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 font-medium hover:bg-muted disabled:opacity-50 ${isDragActive ? "border-primary bg-muted" : "border-border"}`}
        >
          <Paperclip size={16} aria-hidden />
          {isDragActive ? "Drop files" : "Add attachments"}
        </button>
        <input {...getInputProps()} aria-label="Choose attachments" />
        <span id="file-limits" className="text-xs text-muted-foreground">Up to {maxAttachments} files, 5 MB each</span>
      </div>
      {files.length > 0 && (
        <ul aria-label="Attachments" className="divide-y">
          {files.map((file, index) => (
            <li key={"id" in file ? file.id : index} className="flex min-h-11 items-center justify-between gap-2">
              {"id" in file ? (
                <a href={attachmentUrl(file.id)} download className="inline-flex min-h-11 min-w-0 items-center break-all underline underline-offset-2">{file.name}</a>
              ) : <span className="min-w-0 break-all">{file.name}</span>}
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                disabled={disabled}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => {
                  setProblem("");
                  onChange(files.filter((_, i) => i !== index));
                }}
              >
                <X size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 && <p className="text-xs text-muted-foreground">Files become public after approval.</p>}
      {problem && <p role="alert" className="text-red-700 dark:text-red-300">{problem}</p>}
    </div>
  );
}
