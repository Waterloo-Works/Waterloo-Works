import type { ReactNode } from "react";
import { Skeleton, SkeletonLine as Line } from "@/components/ui/skeleton";

// Edit profile while its profile loads, on the form's own container, cards and field heights (20px
// labels, 38px fields, or 44px below 1024px), so the form replaces it in place. The title and card
// names are drawn for real; field labels are bars, so this file does not carry a second copy of the
// form's labels.
// data-skeleton lets the form continue this view's fade (lib/skeletonHandoff.ts).

function Field({ label }: { label: string }) {
  return (
    <div>
      <Line box="h-5" bar={"h-3.5 " + label} />
      <Skeleton className="mt-1 h-[38px] rounded-lg max-lg:h-11" />
    </div>
  );
}

// The summary textarea is inline-block, so its line keeps the font's descent below it. An empty
// inline-block bar does the same, which keeps the cards after it in place.
function Summary() {
  return (
    <div>
      <Line box="h-5" bar="h-3.5 w-16" />
      <Skeleton className="mt-1 inline-block h-[98px] w-full rounded-lg max-lg:h-[114px]" />
    </div>
  );
}

// SkillsInput: its label, then the text field beside the Add button.
function Tags({ label }: { label: string }) {
  return (
    <div className="space-y-2">
      <Line box="h-5" bar={"h-3.5 " + label} />
      <div className="flex gap-2">
        <Skeleton className="h-[38px] flex-1 rounded-lg max-lg:h-11" />
        <Skeleton className="h-[38px] w-14 rounded-lg max-lg:h-11" />
      </div>
    </div>
  );
}

function Checks({ labels }: { labels: string[] }) {
  return (
    <div className="space-y-2 max-lg:space-y-0">
      {labels.map((label, row) => (
        <div key={row} className="flex h-5 items-center gap-2 max-lg:h-11">
          <Skeleton className="size-4 rounded-sm max-lg:size-5" />
          <Skeleton className={"h-3.5 " + label} />
        </div>
      ))}
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 sm:p-6">
      <p className="mb-4 text-lg font-semibold text-foreground">{title}</p>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

export function EditProfileSkeleton() {
  return (
    <div data-skeleton className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="mb-8 text-3xl font-bold text-foreground">Edit profile</h1>
      <div role="status">
        <span className="sr-only">Loading profile…</span>
        <div aria-hidden className="space-y-8">
          <div className="rounded-lg border border-border bg-card p-4 sm:p-6">
            <p className="mb-4 text-lg font-semibold text-foreground">Resume</p>
            <div className="flex flex-col items-center rounded-xl border border-dashed border-input p-6">
              <Skeleton className="mb-3 size-6" />
              <Line box="h-5" bar="h-3.5 w-40" />
              <Line box="mt-1 h-4" bar="h-3 w-44" />
            </div>
          </div>
          <Card title="Basic info">
            <Field label="w-14" />
            <Field label="w-14" />
            <Checks labels={["w-32", "w-28"]} />
          </Card>
          <Card title="Experience">
            <Field label="w-20" />
            <Field label="w-32" />
            <Summary />
          </Card>
          <Card title="Skills">
            <Tags label="w-12" />
            <Tags label="w-20" />
          </Card>
          <Card title="Education">
            <Field label="w-12" />
            <Field label="w-11" />
            <Field label="w-24" />
          </Card>
          <Card title="Job preferences">
            <Tags label="w-10" />
            <Tags label="w-16" />
            <div>
              <Line box="h-5" bar="h-3.5 w-28" />
              <div className="mt-2 max-lg:mt-0">
                <Checks labels={["w-14", "w-16", "w-14", "w-16"]} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="w-28" />
              <Field label="w-28" />
            </div>
          </Card>
          <Card title="Links">
            <Field label="w-14" />
            <Field label="w-12" />
            <Field label="w-14" />
            <Field label="w-12" />
          </Card>
          <div className="flex gap-4">
            <Skeleton className="h-[38px] w-24 rounded-lg max-lg:h-[46px]" />
            <Skeleton className="h-[38px] flex-1 rounded-lg max-lg:h-[46px]" />
          </div>
        </div>
      </div>
    </div>
  );
}
