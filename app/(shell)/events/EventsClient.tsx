"use client";

import { useState } from "react";
import { ArrowUpRight, CalendarPlus } from "lucide-react";
import { EventsArt } from "@/components/CampusGoose";

const calendars = {
  Waterloo: {id: "5e73c0e35cced5c18a057f2a6a10f3e880ae8f70d3ea8ad57bbeabc41a328ed5", zone: "America/Toronto"},
  "Bay Area": {id: "a848ddc9f2818c740c5a7eb586d76344e08130ec84b32d014b7d9586d58660b3", zone: "America/Los_Angeles"},
};
const regions = Object.keys(calendars) as (keyof typeof calendars)[];

export default function EventsClient() {
  const [city, setCity] = useState<keyof typeof calendars>("Waterloo");
  const calendar = calendars[city];
  const src = calendar.id + "@group.calendar.google.com";
  const query = new URLSearchParams({
    src, ctz: calendar.zone, mode: "AGENDA", showTitle: "0", showPrint: "0", showCalendars: "0", showTz: "1",
  });
  return <section className="mx-auto max-w-4xl px-5 py-9 sm:px-10 sm:py-16">
    <div className="mb-7 flex items-center justify-between gap-4">
      <div>
        <h1 className="font-header text-4xl tracking-tight-04 sm:text-h2">Events</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">Meet Waterloo students and alumni in your area.</p>
      </div>
      <EventsArt className="w-20 shrink-0 sm:w-28" />
    </div>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex rounded-full border bg-card p-1">
        {regions.map(name => <button key={name} aria-pressed={city===name} onClick={()=>setCity(name)}
          className="rounded-full px-5 py-2.5 text-sm text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground">
          {name}
        </button>)}
      </div>
      <a className="inline-flex items-center gap-2 py-2 text-sm hover:underline" href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(src)}`}
        target="_blank" rel="noopener noreferrer"><CalendarPlus size={16}/> Add to Google Calendar</a>
    </div>
    <div className="overflow-hidden rounded-2xl border bg-card p-2">
      <iframe key={city} title={city+" events calendar"} src={"https://calendar.google.com/calendar/embed?"+query}
        className="h-96 w-full rounded-xl border-0 sm:h-[460px]"/>
    </div>
    <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm text-muted-foreground">
      <a className="inline-flex items-center gap-1 hover:underline" target="_blank" rel="noopener noreferrer"
        href={"https://calendar.google.com/calendar/embed?"+query}>Open {city} calendar <ArrowUpRight size={14}/></a>
      <a className="inline-flex items-center gap-1 hover:underline" target="_blank" rel="noopener noreferrer"
        href="https://docs.google.com/forms/d/e/1FAIpQLSdyF8mZIwjv3hw-qrewqpnJhR3O3znBI297-UID82BNBhJXYg/viewform">Suggest an event <ArrowUpRight size={14}/></a>
    </div>
  </section>;
}
