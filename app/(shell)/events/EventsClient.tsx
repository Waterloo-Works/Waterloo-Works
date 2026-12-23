"use client";

import { useState } from "react";
import { ArrowUpRight, CalendarPlus } from "lucide-react";
import { EventsArt } from "@/components/CampusGoose";

import { SegmentedControl } from "glisse";
import calendars from "./calendars.json";

const regions = Object.keys(calendars) as (keyof typeof calendars)[];

export default function EventsClient({ empty }: { empty: string[] }) {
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
      <SegmentedControl aria-label="Event region" size="lg" value={city}
        items={regions.map(value => ({value, label: value}))}
        onValueChange={value => setCity(value as keyof typeof calendars)} />
      <a className="inline-flex items-center gap-2 py-2 text-sm hover:underline" href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(src)}`}
        target="_blank" rel="noopener noreferrer"><CalendarPlus size={16}/> Add to Google Calendar</a>
    </div>
    <div className="overflow-hidden rounded-2xl border bg-card p-2">
      {empty.includes(city) ? (
        <div role="status" className="flex min-h-64 flex-col items-center justify-center gap-3 px-5 text-center">
          <h2 className="font-header text-2xl tracking-tight-02">No upcoming events in {city === "Bay Area" ? "the Bay Area" : city}</h2>
          <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
            Add this calendar to see new meetups as soon as they’re scheduled.
          </p>
        </div>
      ) : <iframe key={city} title={city+" events calendar"} src={"https://calendar.google.com/calendar/embed?"+query}
        className="h-96 w-full rounded-xl border-0 sm:h-[460px]"/>}
    </div>
    <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm text-muted-foreground">
      <a className="inline-flex items-center gap-1 hover:underline" target="_blank" rel="noopener noreferrer"
        href={"https://calendar.google.com/calendar/embed?"+query}>Open {city} calendar <ArrowUpRight size={14}/></a>
      <a className="inline-flex items-center gap-1 hover:underline" target="_blank" rel="noopener noreferrer"
        href="https://docs.google.com/forms/d/e/1FAIpQLSdyF8mZIwjv3hw-qrewqpnJhR3O3znBI297-UID82BNBhJXYg/viewform">Suggest an event <ArrowUpRight size={14}/></a>
    </div>
  </section>;
}
