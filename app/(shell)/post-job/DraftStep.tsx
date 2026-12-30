// The two presses of a draft are numbered so the order needs no sentence.
export function DraftStep({ n, children }: { n: 1 | 2; children: React.ReactNode }) {
  return <div className="flex items-center gap-3">
    <span className="w-3 font-mono text-sm text-muted-foreground"><span className="sr-only">Step </span>{n}</span>
    {children}
  </div>;
}
