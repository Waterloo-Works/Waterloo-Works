"use client";

import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import type { JobErrors, JobValues } from "@/lib/postings/jobForm";
import { currencies, periods } from "@/lib/postings/pay";
import { control, Field, field } from "./fields";

type Props = {
  initial: JobValues;
  errors: JobErrors;
  savedText: string | null;
  summary: string | null;
  canClear: boolean;
  onClear: () => void;
  equity: boolean;
  onEquity: (offered: boolean) => void;
  // Spread onto the example amounts so the first focus selects them.
  example: (name: "salaryMin" | "salaryMax") => React.ComponentProps<"input">;
};

const periodLabels = { YEAR: "Year", HOUR: "Hour" };
const textButton = "inline-flex min-h-11 items-center gap-1.5 font-medium underline underline-offset-4";

export function PayFields({ initial, errors, savedText, summary, canClear, onClear, equity, onEquity, example }: Props) {
  const section = useRef<HTMLDivElement>(null);
  const focus = (selector: string) => section.current?.querySelector<HTMLElement>(selector)?.focus();

  // Removing equity discards its bounds, so adding it again must not bring the saved ones back.
  const [removed, setRemoved] = useState(false);
  const bounds = removed ? {} : initial;

  function toggleEquity(offered: boolean) {
    if (!offered) setRemoved(true);
    onEquity(offered);
    focus(offered ? '[name="minPct"]' : "[data-add-equity]");
  }

  return (
    // The whole section stays out of replay: errors repeat the unpublished amounts, not just the inputs.
    <div ref={section} data-pay className="ph-mask min-w-0 scroll-mt-20 space-y-3 border-t pt-3 sm:col-span-2">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className="text-foreground">Base pay</span>
        {canClear && <button type="button" className={textButton} onClick={onClear}>Clear pay</button>}
      </div>
      {savedText && <p className="break-words font-normal">Saved pay: {savedText}</p>}
      <div className="grid grid-cols-2 items-start gap-3">
        <Field name="currency" label="Currency">
          {props => (
            <select {...props} defaultValue={initial.currency} className={control}>
              {currencies.map(code => <option key={code}>{code}</option>)}
            </select>
          )}
        </Field>
        <Field name="period" label="Per">
          {props => (
            <select {...props} defaultValue={initial.period} className={control}>
              {periods.map(period => <option key={period} value={period}>{periodLabels[period]}</option>)}
            </select>
          )}
        </Field>
        <Field name="salaryMin" label="Minimum" error={errors.salaryMin}>
          {props => <input {...props} {...example("salaryMin")} inputMode="decimal" maxLength={20} className={field} />}
        </Field>
        <Field name="salaryMax" label="Maximum" error={errors.salaryMax}>
          {props => <input {...props} {...example("salaryMax")} inputMode="decimal" maxLength={20} className={field} />}
        </Field>
      </div>
      {equity ? (
        <>
          <div className="flex min-h-11 items-center justify-between gap-3">
            <span className="text-foreground">Equity</span>
            <button type="button" className={textButton} onClick={() => toggleEquity(false)}>Remove equity</button>
          </div>
          <div className="grid grid-cols-2 items-start gap-3">
            <Field name="minPct" label="Minimum %" error={errors.minPct}>
              {props => <input {...props} defaultValue={bounds.minPct} inputMode="decimal" maxLength={10} className={field} />}
            </Field>
            <Field name="maxPct" label="Maximum %" error={errors.maxPct}>
              {props => <input {...props} defaultValue={bounds.maxPct} inputMode="decimal" maxLength={10} className={field} />}
            </Field>
          </div>
        </>
      ) : (
        <button type="button" data-add-equity className={textButton} onClick={() => toggleEquity(true)}>
          <Plus size={16} aria-hidden />
          Add equity
        </button>
      )}
      <p role="status" className="break-words text-foreground empty:hidden">{summary}</p>
    </div>
  );
}
