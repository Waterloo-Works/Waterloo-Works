"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner } from "sonner"
import { useIsMobile } from "@/hooks/use-mobile"
import { WIDE_PAGE } from "@/lib/messagePlace"

type ToasterProps = React.ComponentProps<typeof Sonner>

export function Toaster(props: ToasterProps) {
  const { theme = "system" } = useTheme()
  // Below 1024px a page has a bar along the top for the message to lie on. The wide shell has none, and a job page puts its
  // save and copy buttons there.
  const topBar = useIsMobile(WIDE_PAGE)

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      position={topBar ? "top-right" : "bottom-right"}
      // On a wide page only a message moved clear of a mark shows at the top. This puts it below the Labs job board's 64px bar.
      offset={topBar ? undefined : { top: 80 }}
      {...props}
    />
  )
}
