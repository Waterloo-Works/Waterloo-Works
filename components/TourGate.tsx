"use client";

import { useEffect } from "react";
import type { Driver, DriveStep } from "driver.js";
import { requestTour, tourRequested } from "@/lib/tour";
import steps from "./tour-steps.json";

function visibleTarget(name: string) {
  const elements = document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`);
  return [...elements].find(element => {
    const rect = element.getBoundingClientRect();
    return rect.width && rect.height && rect.top >= 0 && rect.bottom <= window.innerHeight;
  });
}

// Mounted only once the correct results layout exists. Never interrupt a direct job link.
export function TourGate({ replay }: { replay: boolean }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("selected") || (!replay && !tourRequested())) return;
    let cancelled = false;
    let tour: Driver | undefined;
    const screen = window.matchMedia("(max-width: 767px)");

    function stop() {
      if (tour?.isActive()) tour.destroy();
    }

    void import("driver.js").then(({ driver }) => {
      if (cancelled) return;
      const targets: DriveStep[] = [];
      for (const { target, title } of steps) {
        const element = visibleTarget(target);
        if (element) targets.push({
          element,
          popover: { title, side: "bottom", align: "center" },
        });
      }
      if (!targets.length) return;
      tour = driver({
        steps: targets, animate: false, showProgress: true, disableActiveInteraction: true,
        stagePadding: 5, stageRadius: 15, popoverOffset: 12, popoverClass: "job-tour",
        nextBtnText: "Next", prevBtnText: "Back", doneBtnText: "Done",
        onPopoverRender: ({ wrapper, closeButton, nextButton }) => {
          // Driver.js links title-only dialogs to its hidden placeholder description.
          wrapper.removeAttribute("aria-describedby");
          closeButton.setAttribute("aria-label", "Close tour");
          requestAnimationFrame(() => nextButton.focus({ preventScroll: true }));
        },
        onDestroyed: () => {
          if (cancelled || !replay) return;
          const current = new URL(window.location.href);
          current.searchParams.delete("onboarding");
          window.history.replaceState(null, "", current);
        },
      });
      tour.drive();
      requestTour(false);
      screen.addEventListener("change", stop);
    });

    return () => {
      cancelled = true;
      screen.removeEventListener("change", stop);
      stop();
    };
  }, [replay]);

  return null;
}
