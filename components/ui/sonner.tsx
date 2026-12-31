"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner } from "sonner"
import { useIsMobile } from "@/hooks/use-mobile"

type ToasterProps = React.ComponentProps<typeof Sonner>

export function Toaster(props: ToasterProps) {
  const { theme = "system" } = useTheme()
  // Below 1024px a page has a bar along the top for the message to lie on. The wide shell has none, and a job page puts its
  // save and copy buttons there.
  const topBar = useIsMobile(1024)

  return <Sonner theme={theme as ToasterProps["theme"]} position={topBar ? "top-right" : "bottom-right"} {...props} />
}
