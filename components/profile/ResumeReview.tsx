"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import {
  labels,
  proposals,
  selectedChanges,
  type Editable,
  type Preview,
} from "@/lib/resume/review/choices";
import { ResumeEvidence } from "./ResumeEvidence";

interface Props {
  preview: Preview;
  current: Editable;
  accept: (patch: Partial<Editable>) => void;
  discard: () => void;
}

export function ResumeReview({ preview, current, accept, discard }: Props) {
  const { review } = preview;
  const [choices, setChoices] = useState(() => proposals(review, current));
  const skillList = review.fields.skills;
  const skills = Array.isArray(skillList)
    ? skillList.filter((s) => !current.skills.some((v) => v.toLowerCase() === s.toLowerCase()))
    : [];
  const [selected, setSelected] = useState<string[]>(review.skillSource === "listed" ? skills : []);
  const count = choices.filter((c) => c.checked).length + Number(!!selected.length);
  const fields =
    "w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-offset-2";
  const toggle = (skill: string) =>
    setSelected((prev) => (prev.includes(skill) ? prev.filter((v) => v !== skill) : [...prev, skill]));

  return (
    <div className="space-y-5 break-words">
      <div>
        <h3 className="text-xl font-semibold tracking-tight">Review resume details</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose what to add to your draft. Existing values stay unless you select a replacement. Your
          account and directory card won’t change.
        </p>
      </div>
      {review.warnings.length > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100" role="status">
          {review.warnings.join(" ")}
        </p>
      )}
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (count) accept(selectedChanges(choices, selected, current));
        }}
      >
        {choices.length > 0 && (
          <div className="divide-y rounded-xl border px-4">
            {choices.map(({ key, value, checked, evidence }, i) => {
              const update = (patch: Partial<{ value: string; checked: boolean }>) =>
                setChoices((prev) => prev.map((c, n) => (n === i ? { ...c, ...patch } : c)));
              const props = {
                "aria-label": "Suggested " + labels[key],
                className: fields,
                value,
                required: checked,
                disabled: !checked,
                autoComplete: "off",
                onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                  update({ value: e.target.value }),
              };
              return (
                <div key={key} className="space-y-2 py-4">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => update({ checked: e.target.checked })}
                      className="h-4 w-4 accent-primary"
                    />
                    {labels[key]}
                  </label>
                  {current[key] && (
                    <p className="whitespace-pre-wrap text-xs text-muted-foreground">
                      Current value · {current[key]}
                    </p>
                  )}
                  {key === "experienceSummary" ? (
                    <textarea {...props} rows={4} maxLength={20000} />
                  ) : (
                    <input
                      {...props}
                      type={
                        key === "graduationYear" ? "number" : /Url$|Website$/.test(key) ? "url" : "text"
                      }
                      min={1950}
                      max={new Date().getFullYear() + 10}
                      maxLength={/Url$|Website$/.test(key) ? 2048 : 300}
                    />
                  )}
                  <details className="text-xs leading-relaxed text-muted-foreground">
                    <summary className="cursor-pointer hover:underline">View source</summary>
                    {evidence.map((id) => (
                      <p className="mt-1" key={id}>
                        {review.lines[id].text}
                      </p>
                    ))}
                  </details>
                </div>
              );
            })}
          </div>
        )}
        {!!skills.length && (
          <fieldset>
            <legend className="text-sm font-medium">Add skills</legend>
            <p className="my-2 text-xs text-muted-foreground">
              Select the skills you want to add. Your existing skills will be kept.
            </p>
            <div className="flex flex-wrap gap-2">
              {skills.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() => toggle(skill)}
                  aria-pressed={selected.includes(skill)}
                  className="inline-flex max-w-full break-all items-center gap-1 rounded-full border px-3 py-1.5 text-sm aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                >
                  {selected.includes(skill) && <Check className="h-3.5 w-3.5" />}
                  {skill}
                </button>
              ))}
            </div>
            <details className="mt-2 text-xs leading-relaxed text-muted-foreground">
              <summary className="cursor-pointer hover:underline">View skill sources</summary>
              {review.evidence.skills.map((id) => (
                <p className="mt-1" key={id}>
                  {review.lines[id].text}
                </p>
              ))}
            </details>
          </fieldset>
        )}
        {!choices.length && !skills.length && (
          <p>No new profile fields to suggest. You can still attach the file.</p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {(!!choices.length || !!skills.length) && (
            <button
              type="submit"
              disabled={!count}
              className="rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-40"
            >
              Use selected fields
            </button>
          )}
          <button
            type="button"
            onClick={() => accept({})}
            className="rounded-lg border px-4 py-2.5 text-sm font-medium"
          >
            Attach file only
          </button>
          <button type="button" onClick={discard} className="text-sm text-muted-foreground underline">
            Discard
          </button>
        </div>
      </form>
      <p className="text-xs text-muted-foreground">
        Save Profile uploads the file and saves your edits. The search index and review notes below stay on
        this device.
      </p>
      <ResumeEvidence {...preview} />
    </div>
  );
}
