import GridOverlay from "@/components/ui/GridOverlay";

export default function ShellLoading() {
  return (
    <section className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background">
      <GridOverlay
        className="z-10"
        fullHeight
        variant="sides"
        showTopTicks
        showBottomTicks
        showNodes
        showBottomNodes
        style={{ ['--ticks-top-offset' as any]: '8px', ['--hairline-top' as any]: '0px', ['--hairline-bottom' as any]: '8px' }}
      />

      {/* Minimal spinner */}
      <div className="relative z-20 flex flex-col items-center gap-4 motion-safe:animate-view-in-late">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-foreground" />
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    </section>
  );
}
