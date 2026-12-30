// The two presses of a draft are numbered so the order needs no sentence.
export function DraftStep({ n, children }: { n: 1 | 2; children: React.ReactNode }) {
  return <div className="flex items-center gap-3">
    <span aria-hidden className="w-3 font-mono text-sm text-muted-foreground">{n}</span>
    {children}
  </div>;
}
