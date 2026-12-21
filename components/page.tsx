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

export default function ClassCard({ c }: { c: Cls }) {
  const safe = c.class_link && /^https?:\/\//i.test(c.class_link) ? c.class_link : null;
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm shadow-orange-900/5">
      <div className="flex h-14 w-20 shrink-0 flex-col items-center justify-center rounded-xl bg-orange-50 text-orange-600">
        <Icon d={ICONS.clock} className="h-4 w-4" />
        <span className="text-[11px] font-semibold">{fmtTime(c.start_time)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-gray-900">{c.subject}</p>
        <p className="truncate text-xs text-gray-500">
          {c.tutor_name ? "with " + c.tutor_name : "Tutor to be announced"}
        </p>
      </div>
      {safe && (
        <a
          href={safe}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 rounded-full bg-gradient-to-r from-orange-500 to-red-500 px-4 py-2 text-xs font-semibold text-white"
        >
          Join
        </a>
      )}
    </div>
  );
}