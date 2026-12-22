"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { listingLink } from "@/lib/referral";
import { sampleMatches } from "@/lib/matching";

export function TestServer() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof sampleMatches>>>();
  const [state, setState] = useState("idle");
  async function test() {
    setState("busy");
    try { setRows(await sampleMatches()); setState("ok"); }
    catch { setState("error"); }
  }
  return <div className="text-sm leading-relaxed" aria-live="polite">
    {state === "ok" ? <div className="space-y-1.5 rounded-xl bg-emerald-50 p-3 text-emerald-950">
      <p className="flex items-center gap-2 font-medium"><Check size={16}/> Waterloo MCP is online</p>
      {rows?.length ? rows.map(r => <a key={r.id} className="block underline underline-offset-2" target="_blank" rel="noreferrer"
        href={listingLink(r.id)}>{r.title} · {r.company} ↗</a>)
        : <p>No internships in the current results.</p>}
      <p className="text-xs">This checks Waterloo. Confirm the connection in your AI app.</p>
    </div> : <>
      <button type="button" disabled={state === "busy"} onClick={test} className="min-h-10 font-medium text-foreground underline underline-offset-4">
        {state === "busy" ? "Checking Waterloo…" : "Test Waterloo with two internships"}
      </button>
      {state === "error" && <p role="alert">Couldn’t verify Waterloo. Try again in a minute.</p>}
    </>}
  </div>;
}
