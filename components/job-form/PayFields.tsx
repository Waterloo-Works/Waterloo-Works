"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import type { JobErrors, JobValues } from "@/lib/postings/jobForm";
import { currencies, groupAmount, periods, readAmount, readPercent } from "@/lib/postings/pay";
import { cashScales, equityScale } from "@/lib/postings/paySlider";
import { focusStep, ignoreHeldEnter } from "@/lib/nearbyFocus";
import { box } from "./fields";
import { RangeField } from "./RangeField";

type Props = {
  initial: JobValues;
  values: JobValues;
  errors: JobErrors;
  savedText: string | null;
  canClear: boolean;
  // Whether the person has cleared the pay, even if they have since typed a new one.
  cleared: boolean;
  onClear: () => void;
  equity: boolean;
  onEquity: (offered: boolean) => void;
  // Called after the slider writes into an input, which raises no input event there.
  onSlide: (name: keyof JobValues) => void;
  // Spread onto the example amounts so the first focus selects them.
  example: (name: "salaryMin" | "salaryMax") => React.ComponentProps<"input">;
};

const periodLabels = { YEAR: "per year", HOUR: "per hour" };
const textButton = "inline-flex min-h-11 items-center gap-1.5 font-medium underline underline-offset-4";

export function PayFields(props: Props) {
  const { initial, values, errors, savedText, canClear, cleared, onClear, equity, onEquity, onSlide, example } = props;
  const section = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLSpanElement>(null);
  const title = useId();
  const element = (selector: string) => section.current?.querySelector<HTMLInputElement>(selector);

  // Removing equity discards its bounds, so adding it again must not bring the saved ones back.
  const [removed, setRemoved] = useState(false);
  const bounds = removed ? {} : initial;

  function toggleEquity(offered: boolean) {
    if (!offered) setRemoved(true);
    onEquity(offered);
    element(offered ? '[name="minPct"]' : "[data-add-equity]")?.focus();
  }

  // The button leaves with the pay. The line that says so takes the focus, as soon as it is drawn, because that gets it read out
  // every time: with the focus on the whole group, VoiceOver said nothing after a second press. An amount must not take the
  // focus: a key still held down would send the form.
  const [clears, setClears] = useState(0);
  useLayoutEffect(() => {
    if (clears) focusStep(status.current!, status.current!, { preventScroll: true });
  }, [clears]);

  function write(name: keyof JobValues, text: string) {
    element(`[name="${name}"]`)!.value = text;
    onSlide(name);
  }
  const period = values.period === "HOUR" ? "HOUR" : "YEAR";

  return (
    // The whole section stays out of replay: errors repeat the unpublished amounts, not just the inputs.
    <div ref={section} data-pay className="ph-mask min-w-0 scroll-mt-20 space-y-2 py-2 sm:col-span-2">
      <div role="group" aria-labelledby={title} className="space-y-2 rounded-lg outline-2 outline-offset-8 outline-primary has-[[role=status]:focus-visible]:outline">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <span id={title} className="text-foreground">Base pay</span>
          {canClear && <button type="button" className={textButton} onClick={() => { onClear(); setClears(clears + 1); }}>Clear pay</button>}
          <span ref={status} role="status" tabIndex={-1} className="sr-only">{cleared && !canClear && "Pay cleared"}</span>
        </div>
        {savedText && <p className="break-words font-normal">Saved pay: {savedText}</p>}
        <div className="flex gap-3">
          <select name="currency" aria-label="Currency" defaultValue={initial.currency} className={box}>
            {currencies.map(code => <option key={code}>{code}</option>)}
          </select>
          <select name="period" aria-label="Pay period" defaultValue={initial.period} className={box}>
            {periods.map(period => <option key={period} value={period}>{periodLabels[period]}</option>)}
          </select>
        </div>
        <RangeField
          what="pay"
          scale={cashScales[period]}
          text={{ min: values.salaryMin ?? "", max: values.salaryMax ?? "" }}
          read={readAmount}
          show={groupAmount}
          spoken={amount => `${values.currency ?? "CAD"} ${amount} ${periodLabels[period]}`}
          onSlide={(end, text) => write(end === "min" ? "salaryMin" : "salaryMax", text)}
          min={{ ...example("salaryMin"), name: "salaryMin", label: "Minimum", error: errors.salaryMin, maxLength: 20 }}
          max={{ ...example("salaryMax"), name: "salaryMax", label: "Maximum", error: errors.salaryMax, maxLength: 20 }}
        />
      </div>
      {equity ? (
        <>
          <div className="flex min-h-11 items-center justify-between gap-3 pt-2">
            <span className="text-foreground">Equity</span>
            <button type="button" className={textButton} onClick={() => toggleEquity(false)}>Remove equity</button>
          </div>
          <RangeField
            what="equity"
            scale={equityScale}
            text={{ min: values.minPct ?? "", max: values.maxPct ?? "" }}
            read={readPercent}
            show={amount => amount}
            spoken={amount => `${amount} percent`}
            onSlide={(end, text) => write(end === "min" ? "minPct" : "maxPct", text)}
            min={{ name: "minPct", label: "Minimum %", error: errors.minPct, defaultValue: bounds.minPct, maxLength: 10, onKeyDown: ignoreHeldEnter }}
            max={{ name: "maxPct", label: "Maximum %", error: errors.maxPct, defaultValue: bounds.maxPct, maxLength: 10 }}
          />
        </>
      ) : (
        <button type="button" data-add-equity className={textButton} onClick={() => toggleEquity(true)}>
          <Plus size={16} aria-hidden />
          Add equity
        </button>
      )}
    </div>
  );
}
