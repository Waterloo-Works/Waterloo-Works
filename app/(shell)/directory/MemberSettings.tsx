"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { confirmProof, hideCard, publishCard, sendProof } from "@/app/actions/directory";
import { actionError, outOfDate, outOfDateText } from "@/lib/actionError";
import { eligible } from "@/lib/directory/policy";
import type { DirectoryMember } from "@prisma/client";

const field = "w-full min-w-0 rounded-lg border bg-background px-3 py-2.5 text-sm";
const action = "rounded-lg bg-primary text-primary-foreground px-4 py-2.5 text-sm font-medium disabled:opacity-50";

function Verify({ slot, current }: { slot: "campus" | "other"; current?: string | null }) {
  const [editing, edit] = useState(!current);
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, run] = useTransition();
  const router = useRouter();
  const label = slot === "campus" ? "Waterloo email" : "Work or personal email";
  const reset = () => { setSent(false); setMessage(""); setCode(""); };
  function submit() {
    run(async () => {
      try {
        const result = sent ? await confirmProof(slot, address, code) : await sendProof(slot, address);
        setMessage(result.message);
        if (result.ok && sent) {
          reset();
          edit(false);
          router.refresh();
        } else if (result.ok) setSent(true);
      } catch (error) { setMessage(actionError(error, "Please try again.")); }
    });
  }
  return <section className="space-y-2 border-t py-4 text-sm">
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-body text-sm font-medium tracking-normal">{label}</h3>
      {current && <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300"><Check size={15}/> Verified</span>}
    </div>
    {current && <p className="break-all text-muted-foreground">{current}</p>}
    {editing ? <form className="space-y-2" onSubmit={e => { e.preventDefault(); submit(); }}>
      <input aria-label={label} type="email" className={field} required placeholder={slot === "campus" ? "you@uwaterloo.ca" : "you@example.com"}
        value={address} disabled={sent || busy} onChange={e => setAddress(e.target.value)}/>
      {sent && <input type="text" inputMode="numeric" autoComplete="one-time-code" aria-label={label + " code"}
        className={field} pattern="[0-9]{8}" value={code} required maxLength={8} placeholder="Eight-digit code" onChange={e => setCode(e.target.value)}/>}
      <div className="flex items-center gap-3">
        <button type="submit" className={action} disabled={busy}>{busy ? "Please wait…" : sent ? "Verify code" : "Send code"}</button>
        {sent && <button type="button" className="underline" onClick={reset}>Edit or resend</button>}
        {current && <button type="button" className="underline" onClick={() => { reset(); edit(false); }}>Cancel</button>}
      </div>
      <p role="status" className="leading-relaxed text-muted-foreground">{message}</p>
      {current && <p>Verifying a replacement hides your card until you publish again.</p>}
    </form> : <button className="underline" onClick={() => edit(true)}>Change</button>}
  </section>;
}

export function MemberSettings({ member }: { member: DirectoryMember | null }) {
  const [busy, run] = useTransition();
  const [message, setMessage] = useState("");
  const router = useRouter();
  const ready = eligible(member);
  function save(form?: FormData) {
    run(async () => {
      try {
        const result = form ? await publishCard(Object.fromEntries(form)) : await hideCard();
        setMessage(result.message);
        if (result.ok) router.refresh();
      } catch (error) { setMessage(actionError(error, "Please try again.", form ? outOfDateText : outOfDate)); }
    });
  }
  return <>
    <div className="flex justify-between items-center">
      <h2 className="font-header text-2xl">Your card</h2>
      <span className="rounded-full bg-muted px-3 py-1 text-xs">{member?.listed ? "Public" : "Private"}</span>
    </div>
    <p className="my-4 text-sm leading-relaxed text-muted-foreground">Only you can see your email addresses here. Verify each inbox with a separate code.</p>
    <Verify slot="campus" current={member?.campus}/>
    <Verify slot="other" current={member?.other}/>
    {ready && <form className="space-y-3 border-t pt-4" onSubmit={e => { e.preventDefault(); save(new FormData(e.currentTarget)); }}>
      <h3 className="font-body text-sm font-medium tracking-normal">Public details</h3>
      <input className={field} aria-label="Display name" name="name" defaultValue={member?.name} required maxLength={70} placeholder="Display name"/>
      <input className={field} aria-label="Role or program" name="headline" defaultValue={member?.headline} maxLength={100} placeholder="Role or program"/>
      <input className={field} aria-label="Organization" name="organization" defaultValue={member?.organization} maxLength={70} placeholder="Organization"/>
      <input className={field} aria-label="LinkedIn URL" name="linkedin" defaultValue={member?.linkedin} type="url" placeholder="LinkedIn profile URL"/>
      <p className="text-sm leading-relaxed text-muted-foreground">Publishing makes these fields searchable on the web and through the public API. Your resume and private profile stay off the card.</p>
      <button disabled={busy} className={action}>{member?.listed ? "Update public card" : "Publish my card"}</button>
      {member?.listed && <button disabled={busy} className="ml-3 text-sm underline" type="button" onClick={() => save()}>Hide card</button>}
    </form>}
    <p role="status" className="mt-2 text-sm">{message}</p>
  </>;
}
