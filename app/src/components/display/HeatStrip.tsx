"use client";
import React from "react";
import { DisplayHeat, heatTitle, inFinishingOrder, ordinal, racerLine } from "@/lib/display/nowRacing";

interface HeatStripProps {
  label: string;
  heat: DisplayHeat | null;
  // "places": cars in finishing order with their place; "lanes": cars in lane order.
  show: "places" | "lanes";
  emptyText: string;
  testId: string;
}

/** A compact heat summary for the bottom of the display: "Last heat" or "On deck" (#90). */
export default function HeatStrip({ label, heat, show, emptyText, testId }: HeatStripProps) {
  const cars = heat ? (show === "places" ? inFinishingOrder(heat) : heat.lanes) : [];
  return (
    <div className="flex flex-col min-w-0 rounded-[1vw] bg-zinc-900 px-[1.5vw] py-[1vh]" data-testid={testId}>
      <div className="text-[2.8vh] font-bold uppercase tracking-wide text-zinc-400 truncate">
        {label}
        {heat ? <span className="normal-case font-normal"> · {heatTitle(heat)}</span> : null}
      </div>
      {heat ? (
        <ul className="flex flex-wrap gap-x-[2vw] gap-y-[0.5vh] text-[3vh] leading-tight">
          {cars.map((c) => (
            <li key={c.lane} className="whitespace-nowrap">
              <span className={show === "places" ? "font-black text-yellow-300" : "text-zinc-400"}>
                {show === "places" ? ordinal(c.result ?? 0) : `L${c.lane}`}
              </span>{" "}
              <span className="font-bold">#{c.carNumber}</span> {c.carName}
              <span className="text-zinc-400"> ({racerLine(c.racerName, c.pack)})</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-[3vh] text-zinc-500">{emptyText}</div>
      )}
    </div>
  );
}
