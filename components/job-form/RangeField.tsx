"use client";

import { dragged, lastPosition, position, type End, type Scale } from "@/lib/postings/paySlider";
import { Field, field } from "./fields";

type Input = React.ComponentProps<"input">;
type Bound = Input & { name: string; label: string; error?: string };
type Props = {
  what: "pay" | "equity";
  scale: Scale;
  // What the two inputs hold now, and the same read as canonical amounts (null when blank or unreadable).
  text: Record<End, string>;
  read: (text: string) => string | null;
  show: (amount: string) => string;
  // An amount with its units, for people who hear the slider.
  spoken: (amount: string) => string;
  onSlide: (end: End, text: string) => void;
  min: Bound;
  max: Bound;
};

// Each thumb is its own native input, so neither can pass, swap with or cover the other: the minimum's
// 44px target lies wholly left of its amount and the maximum's wholly right, even when the two are equal.
const thumb = "[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-11 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:bg-transparent [&::-webkit-slider-thumb]:shadow-none [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-11 [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-transparent";
const range = `peer pointer-events-none absolute top-0 h-11 w-[calc(100%-0.25rem)] appearance-none bg-transparent focus:outline-none [&::-webkit-slider-runnable-track]:h-11 ${thumb}`;
const dot = "pointer-events-none absolute top-2.5 size-6 rounded-full border-2 border-primary bg-background shadow peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background peer-disabled:opacity-50";
// Where an amount falls on the track. The track is inset by a handle, so the outer targets reach into the page margin.
const at = (share: number) => `calc(1.5rem + (100% - 3rem) * ${share})`;

export function RangeField({ what, scale, text, read, show, spoken, onSlide, min, max }: Props) {
  const last = lastPosition(scale);
  const low = position(read(text.min), scale, "min");
  // Reversed entries keep their text and error, but the maximum is drawn beside the minimum so both stay touchable.
  const positions = { min: low, max: Math.max(low, position(read(text.max), scale, "max")) };

  function slide(end: End, to: number) {
    const other = end === "min" ? "max" : "min";
    const amount = dragged(end, positions[end], to, read(text[end]), read(text[other]), scale);
    if (amount !== null) onSlide(end, amount && show(amount));
  }

  const ends = [
    { end: "min", word: "Minimum", open: "No minimum", side: "-left-5", offset: " - 1.5rem", input: min },
    { end: "max", word: "Maximum", open: "No maximum", side: "left-6", offset: "", input: max },
  ] as const;

  return (
    <div className="space-y-2">
      {/* Thumb positions and value text give the amounts away, so replay must not record the slider at all. */}
      <div className="ph-no-capture relative h-11">
        <div className="absolute inset-x-6 top-[1.1875rem] h-1.5 rounded-full bg-primary/20">
          <div
            className="absolute h-full bg-primary"
            style={{ left: `${positions.min / last * 100}%`, right: `${Math.max(0, 1 - positions.max / last) * 100}%` }}
          />
        </div>
        {ends.map(({ end, word, open, side, offset }) => {
          const amount = read(text[end]);
          return (
            <div key={end} className="contents">
              <input
                type="range"
                aria-label={`${word} ${what}`}
                aria-valuetext={amount ? spoken(show(amount)) : text[end].trim() ? "Invalid amount" : open}
                min={0}
                max={last}
                value={positions[end]}
                onChange={event => slide(end, event.target.valueAsNumber)}
                className={`${range} ${side}`}
              />
              <span aria-hidden className={dot} style={{ left: `calc(${at(positions[end] / last)}${offset})` }} />
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-2 items-start gap-3">
        {ends.map(({ end, open, input: { name, label, error, ...input } }) => (
          <Field key={end} name={name} label={label} error={error}>
            {props => <input {...props} {...input} inputMode="decimal" placeholder={open} className={`${field} placeholder:text-muted-foreground`} />}
          </Field>
        ))}
      </div>
    </div>
  );
}
