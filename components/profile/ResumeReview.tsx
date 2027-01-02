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
import { WIDE_PAGE } from "@/lib/messagePlace";
import { ResumeEvidence } from "./ResumeEvidence";

/** What a link field would say about this value. A text area has no link check of its own. */
const linkProblem = (value: string) =>
  Object.assign(document.createElement("input"), { type: "url", value }).validationMessage;

interface Props {
  preview: Preview;
  current: Editable;
  accept: (patch: Partial<Editable>) => void;
  discard: () => void;
}

export function ResumeReview({ preview, current, accept, discard }: Props) {
  const { review } = preview;
  // This is drawn only once a file is read, so never on the server. It is set once, so turning a tablet or resizing a window does not swap the field being typed in.
  const [narrow] = useState(() => window.innerWidth < WIDE_PAGE);
  const [choices, setChoices] = useState(() => proposals(review, current));
  const skillList = review.fields.skills;
  const skills = Array.isArray(skillList)
    ? skillList.filter((s) => !current.skills.some((v) => v.toLowerCase() === s.toLowerCase()))
    : [];
  const [selected, setSelected] = useState<string[]>(review.skillSource === "listed" ? skills : []);
  const count = choices.filter((c) => c.checked).length + Number(!!selected.length);
  const fields =
    "w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-offset-2 max-lg:min-h-11 max-lg:text-base";
  const toggle = (skill: string) =>
    setSelected((prev) => (prev.includes(skill) ? prev.filter((v) => v !== skill) : [...prev, skill]));

  return (
    <div className="space-y-5 break-words">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (count) accept(selectedChanges(choices, selected, current));
        }}
      >
        {choices.length > 0 && (
          <div className="divide-y rounded-xl border px-4 max-sm:rounded-none max-sm:border-x-0 max-sm:px-0">
            {choices.map(({ key, value, checked, evidence }, i) => {
              const update = (patch: Partial<{ value: string; checked: boolean }>) =>
                setChoices((prev) => prev.map((c, n) => (n === i ? { ...c, ...patch } : c)));
              const summary = key === "experienceSummary";
              const link = /Url$|Website$/.test(key);
              const oneLine = narrow && !summary && key !== "graduationYear";
              const props = {
                "aria-label": "Suggested " + labels[key],
                className: fields,
                value,
                required: checked,
                disabled: !checked,
                autoComplete: "off",
                onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                  update({ value: oneLine ? e.target.value.replace(/\s*[\r\n]\s*/g, link ? "" : " ") : e.target.value }),
              };
              return (
                <div key={key} className="space-y-2 py-4 max-lg:space-y-0 max-lg:py-0">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium max-lg:min-h-11">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => update({ checked: e.target.checked })}
                      className="h-4 w-4 accent-primary max-lg:h-5 max-lg:w-5"
                    />
                    {labels[key]}
                  </label>
                  {current[key] && (
                    <p className="whitespace-pre-wrap text-xs text-muted-foreground max-lg:pb-2 max-lg:text-sm">
                      Current: {current[key]}
                    </p>
                  )}
                  {summary || oneLine ? (
                    // On a phone the whole value shows. Its unseen copy, which breaks lines alike, sets the height.
                    <div className={narrow ? "grid [&>*]:resize-none [&>*]:[grid-area:1/1] [&>*]:[line-break:auto]" : undefined}>
                      {summary ? (
                        <textarea {...props} rows={4} maxLength={20000} />
                      ) : (
                        <textarea
                          {...props}
                          ref={(box) => box?.setCustomValidity(link ? linkProblem(value) : "")}
                          rows={1}
                          maxLength={link ? 2048 : 300}
                          enterKeyHint="go"
                          {...(link && { inputMode: "url", autoCapitalize: "none", spellCheck: false })}
                          onKeyDown={(e) => {
                            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                            e.preventDefault();
                            e.currentTarget.form?.requestSubmit();
                          }}
                        />
                      )}
                      {narrow && (
                        <div aria-hidden className={fields + " invisible whitespace-pre-wrap"}>
                          {value + " "}
                        </div>
                      )}
                    </div>
                  ) : (
                    <input
                      {...props}
                      type={key === "graduationYear" ? "number" : link ? "url" : "text"}
                      min={1950}
                      max={new Date().getFullYear() + 10}
                      maxLength={link ? 2048 : 300}
                    />
                  )}
                  <details className="text-xs leading-relaxed text-muted-foreground max-lg:text-sm">
                    <summary className="cursor-pointer hover:underline max-lg:py-3">Show in resume</summary>
                    {evidence.map((id) => (
                      <p className="mt-1 max-lg:mb-3 max-lg:mt-0" key={id}>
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
            <div className="mt-2 flex flex-wrap gap-2">
              {skills.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() => toggle(skill)}
                  aria-pressed={selected.includes(skill)}
                  className="inline-flex max-w-full items-center gap-1 rounded-full border px-3 py-1.5 text-sm [overflow-wrap:anywhere] max-lg:relative max-lg:py-2 max-lg:before:absolute max-lg:before:-inset-1 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                >
                  {selected.includes(skill) && <Check className="h-3.5 w-3.5 shrink-0" />}
                  {skill}
                </button>
              ))}
            </div>
            <details className="mt-2 text-xs leading-relaxed text-muted-foreground max-lg:mt-0 max-lg:text-sm">
              <summary className="cursor-pointer hover:underline max-lg:py-3">Show in resume</summary>
              {review.evidence.skills.map((id) => (
                <p className="mt-1 max-lg:mb-3 max-lg:mt-0" key={id}>
                  {review.lines[id].text}
                </p>
              ))}
            </details>
          </fieldset>
        )}
        {!choices.length && !skills.length && (
          <p>Nothing new to add from this resume.</p>
        )}
        <div className="flex flex-wrap items-center gap-3 max-lg:[&>button]:min-h-11 max-sm:grid max-sm:grid-cols-2">
          {(!!choices.length || !!skills.length) && (
            <button
              type="submit"
              disabled={!count}
              className="rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-40 max-sm:col-span-2"
            >
              Use selected
            </button>
          )}
          <button
            type="button"
            onClick={() => accept({})}
            className="rounded-lg border px-4 py-2.5 text-sm font-medium max-sm:px-2"
          >
            Attach file only
          </button>
          <button type="button" onClick={discard} className="text-sm text-muted-foreground underline">
            Discard
          </button>
        </div>
      </form>
      <ResumeEvidence {...preview} />
    </div>
  );
}
