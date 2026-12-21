"use client";
import { useEffect, useState } from "react";
import { Icon, ICONS } from "../lib/icons";
import { fmtTime } from "../lib/helpers";

export type Cls = {
  id: number;
  day: string;
  start_time: string;
  subject: string;
  tutor_name: string | null;
  class_link: string | null;
};

const mins = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

export default function ClassCard({ c, showStatus = false }: { c: Cls; showStatus?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const safe = c.class_link && /^https?:\/\//i.test(c.class_link) ? c.class_link : null;
  let live = false;
  let badge = "";
  let tone = "";
  if (showStatus && now) {
    const start = mins(c.start_time);
    const cur = now.getHours() * 60 + now.getMinutes();
    if (cur >= start && cur < start + 60) {
      live = true;
      badge = "Live now";
      tone = "bg-red-600 text-white";
    } else if (cur < start) {
      const d = start - cur;
      badge = d >= 60 ? "In " + Math.floor(d / 60) + "h " + (d % 60) + "m" : "In " + d + " min";
      tone = "bg-orange-100 text-orange-700";
    } else {
      badge = "Ended";
      tone = "bg-gray-100 text-gray-500";
    }
  }

  return (
    <div className={"flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm shadow-orange-900/5 " + (live ? "ring-2 ring-red-400" : "")}>
      <div className="flex h-14 w-20 shrink-0 flex-col items-center justify-center rounded-xl bg-orange-50 text-orange-600">
        <Icon d={ICONS.clock} className="h-4 w-4" />
        <span className="text-[11px] font-semibold">{fmtTime(c.start_time)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-gray-900">{c.subject}</p>
        <p className="truncate text-xs text-gray-500">
          {c.tutor_name ? "with " + c.tutor_name : "Tutor to be announced"}
        </p>
        {badge && <span className={"mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold " + tone}>{badge}</span>}
      </div>
      {safe ? (
        <a
          href={safe}
          target="_blank"
          rel="noreferrer"
          className={
            "shrink-0 rounded-full px-4 py-2 text-xs font-semibold text-white " +
            (live ? "animate-pulse bg-red-600" : "bg-gradient-to-r from-orange-500 to-red-500")
          }
        >
          {live ? "Join now" : "Join"}
        </a>
      ) : (
        <span className="shrink-0 text-[10px] text-gray-400">No link yet</span>
      )}
    </div>
  );
}