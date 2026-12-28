import { Paperclip } from "lucide-react";
import { attachmentUrl, type JobAttachment } from "@/lib/postings/attachments";

export function JobAttachmentLinks({ files, className = "" }: { files: JobAttachment[]; className?: string }) {
  if (!files.length) return null;
  return (
    <ul aria-label="Attachments" className={`ph-no-capture ph-mask mt-5 space-y-2 text-sm ${className}`} data-private>
      {files.map(file => (
        <li key={file.id}>
          <a href={attachmentUrl(file.id)} download className="inline-flex items-center gap-2 break-all underline underline-offset-2">
            <Paperclip size={16} className="shrink-0" aria-hidden />
            {file.name}
          </a>
        </li>
      ))}
    </ul>
  );
}
