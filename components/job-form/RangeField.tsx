"use client";

import { Slider } from "@/components/ui/slider";
import { lastPosition, position, slide, type Range, type Scale } from "@/lib/postings/paySlider";
import { Field, field } from "./fields";

type Input = React.ComponentProps<"input">;
type Props = {
  what: "pay" | "equity";
  scale: Scale;
  // What the two inputs hold now, and the same read as canonical amounts (null when blank or unreadable).
  text: Range;
  read: (text: string) => string | null;
  show: (amount: string) => string;
  onSlide: (text: Range) => void;
  disabled: boolean;
  min: Input & { name: string; label: string; error?: string };
  max: Input & { name: string; label: string; error?: string };
};

export function RangeField({ what, scale, text, read, show, onSlide, disabled, min, max }: Props) {
  const high = position(read(text.max), scale, "max");
  const thumbs = [Math.min(position(read(text.min), scale, "min"), high), high];

  return (
    <div className="space-y-2">
      {/* Thumb positions and value text give the amounts away, so replay must not record the slider at all. */}
      <div className="ph-no-capture">
        <Slider
          min={0}
          max={lastPosition(scale)}
          value={thumbs}
          onValueChange={to => onSlide(slide(text, thumbs, to, scale, show))}
          disabled={disabled}
          className="h-11"
          thumbs={[
            { "aria-label": `Minimum ${what}`, "aria-valuetext": text.min || "No minimum" },
            { "aria-label": `Maximum ${what}`, "aria-valuetext": text.max || "No maximum" },
          ]}
        />
      </div>
      <div className="grid grid-cols-2 items-start gap-3">
        {[{ ...min, open: "No minimum" }, { ...max, open: "No maximum" }].map(({ name, label, error, open, ...input }) => (
          <Field key={name} name={name} label={label} error={error}>
            {props => <input {...props} {...input} inputMode="decimal" placeholder={open} className={field} />}
          </Field>
        ))}
      </div>
    </div>
  );
}
