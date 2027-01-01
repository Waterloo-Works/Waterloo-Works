"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { confirmProof, hideCard, publishCard, sendProof } from "@/app/actions/directory";
import { actionError, outOfDate, outOfDateText } from "@/lib/actionError";
import { eligible } from "@/lib/directory/policy";
import { focusStep, ignoreHeldEnter } from "@/lib/nearbyFocus";
import type { DirectoryMember } from "@prisma/client";

const field = "w-full min-w-0 rounded-lg border bg-background px-3 py-2.5 text-sm";
const action = "rounded-lg bg-primary text-primary-foreground px-4 py-2.5 text-sm font-medium disabled:opacity-50 aria-disabled:opacity-50";

function Verify({ slot, current }: { slot: "campus" | "other"; current?: string | null }) {
  const [editing, edit] = useState(!current);
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, run] = useTransition();
  const [answered, setAnswered] = useState(0);
  const section = useRef<HTMLElement>(null);
  // VoiceOver can skip a status line that changes as the focus enters or leaves a text box, so whatever takes the focus is
  // described by that line as well.
  const status = useId();
  const router = useRouter();
  const label = slot === "campus" ? "Waterloo email" : "Work or personal email";
  const reset = () => { setSent(false); setMessage(""); setCode(""); };
  // Counted, not read from the step, so a refusal also goes back to its field and opening the page moves nothing.
  const answer = () => setAnswered(count => count + 1);
  useEffect(() => {
    if (answered) focusStep(section.current!, section.current!.querySelector<HTMLElement>("input:enabled, button")!);
  }, [answered]);
  function submit() {
    if (busy) return;
    // A second refusal in the same words is only read out if the first has left the page.
    setMessage("");
    run(async () => {
      try {
        const result = sent ? await confirmProof(slot, address, code) : await sendProof(slot, address);
        if (result.ok && sent) {
          reset();
          edit(false);
          router.refresh();
        } else if (result.ok) setSent(true);
        setMessage(result.message);
      } catch (error) { setMessage(actionError(error, "Please try again.")); }
      answer();
    });
  }
  return <section ref={section} className="space-y-2 border-t py-4 text-sm">
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-body text-sm font-medium tracking-normal">{label}</h3>
      {current && <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300"><Check size={15}/> Verified</span>}
    </div>
    {current && <p className="break-all text-muted-foreground">{current}</p>}
    {editing ? <form className="space-y-2" onSubmit={e => { e.preventDefault(); submit(); }}>
      <input aria-label={label} aria-describedby={status} type="email" className={field} required placeholder={slot === "campus" ? "you@uwaterloo.ca" : undefined}
        value={address} disabled={sent} readOnly={busy} onKeyDown={ignoreHeldEnter} onChange={e => setAddress(e.target.value)}/>
      {sent && <input type="text" inputMode="numeric" autoComplete="one-time-code" aria-label={label + " code"} aria-describedby={status}
        className={field} pattern="[0-9]{8}" value={code} required maxLength={8} placeholder="Eight-digit code" onKeyDown={ignoreHeldEnter} onChange={e => setCode(e.target.value)}/>}
      <div className="flex items-center gap-3">
        <button type="submit" className={action} aria-disabled={busy || undefined}>{sent ? "Verify code" : "Send code"}</button>
        {sent && <button type="button" className="underline" onClick={() => { reset(); answer(); }}>Edit or resend</button>}
        {current && <button type="button" className="underline" onClick={() => { reset(); edit(false); answer(); }}>Cancel</button>}
      </div>
    </form> : <button aria-label={"Change " + label} aria-describedby={status} className="underline"
      onBlur={() => setMessage("")} onKeyDown={ignoreHeldEnter} onClick={() => { reset(); edit(true); answer(); }}>Change</button>}
    {/* Outside the form, so it is still here to say the code worked. The Verified mark already shows that. */}
    <p id={status} role="status" className={editing ? "leading-relaxed text-muted-foreground empty:!mt-0" : "sr-only"}>{message}</p>
    {editing && current && <p>Verifying a replacement hides your card until you publish again.</p>}
  </section>;
}

export function MemberSettings({ member }: { member: DirectoryMember | null }) {
  const [busy, run] = useTransition();
  const [message, setMessage] = useState("");
  const publish = useRef<HTMLButtonElement>(null);
  const hide = useRef<HTMLButtonElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const router = useRouter();
  const ready = eligible(member);
  // The refresh after a save also adds this card to the list above or takes it out, which on a phone can push the answer that
  // has the focus off the screen.
  useLayoutEffect(() => {
    if (document.activeElement === status.current) status.current!.scrollIntoView({ block: "nearest" });
  }, [member]);
  function save(form?: FormData) {
    if (busy) return;
    const pressed = form ? publish.current : hide.current;
    // Drawn before the focus moves to it, so a screen reader never lands on an empty line. The focus is what gets it read out:
    // VoiceOver skips a line that comes back with the same words, and the refresh takes Hide card away and renames Publish my card.
    const answer = (words: string) => {
      flushSync(() => setMessage(words));
      if (status.current) focusStep(pressed!, status.current);
    };
    setMessage("");
    run(async () => {
      try {
        const result = form ? await publishCard(Object.fromEntries(form)) : await hideCard();
        answer(result.message);
        if (result.ok) router.refresh();
      } catch (error) { answer(actionError(error, "Please try again.", form ? outOfDateText : outOfDate)); }
    });
  }
  return <>
    <div className="flex justify-between items-center">
      <h2 className="font-header text-2xl">Your card</h2>
      <span className="rounded-full bg-muted px-3 py-1 text-xs">{member?.listed ? "Public" : "Private"}</span>
    </div>
    <p className="my-4 text-sm leading-relaxed text-muted-foreground">Only you can see your email addresses.</p>
    <Verify slot="campus" current={member?.campus}/>
    <Verify slot="other" current={member?.other}/>
    {/* One press is one save: a text box keeps the focus, so Enter still held down there would save again. */}
    {ready && <form className="space-y-3 border-t pt-4" onKeyDown={ignoreHeldEnter}
      onSubmit={e => { e.preventDefault(); save(new FormData(e.currentTarget)); }}>
      <h3 className="font-body text-sm font-medium tracking-normal">Public details</h3>
      <input className={field} aria-label="Display name" name="name" defaultValue={member?.name} required maxLength={70} placeholder="Display name"/>
      <input className={field} aria-label="Role or program" name="headline" defaultValue={member?.headline} maxLength={100} placeholder="Role or program"/>
      <input className={field} aria-label="Organization" name="organization" defaultValue={member?.organization} maxLength={70} placeholder="Organization"/>
      <input className={field} aria-label="LinkedIn URL" name="linkedin" defaultValue={member?.linkedin} type="url" placeholder="LinkedIn profile URL"/>
      <p className="text-sm leading-relaxed text-muted-foreground">Publishing makes these fields searchable on the web and through the public API. Your resume and private profile stay off the card.</p>
      <button ref={publish} aria-disabled={busy || undefined} className={action}>{member?.listed ? "Update public card" : "Publish my card"}</button>
      {member?.listed && <button ref={hide} aria-disabled={busy || undefined} className="ml-3 text-sm underline" type="button" onClick={() => save()}>Hide card</button>}
    </form>}
    <p ref={status} role="status" tabIndex={-1} className="mt-2 w-fit scroll-my-2 text-sm outline-offset-4">{message}</p>
  </>;
}
