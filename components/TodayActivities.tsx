"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Act = {
  id: number;
  subject: string;
  title: string;
  instructions: string | null;
  link: string | null;
};

export default function TodayActivities() {
  const [list, setList] = useState<Act[] | null>(null);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [uid, setUid] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      setUid(u.user.id);
      const today = new Date().toISOString().slice(0, 10);
      const a = await supabase.from("activities").select("*").eq("activity_date", today).order("id");
      if (a.error) {
        setErr(a.error.message);
        setList([]);
        return;
      }
      const d = await supabase.from("activity_done").select("activity_id").eq("student_id", u.user.id);
      setDone(new Set((d.data ?? []).map((x) => x.activity_id as number)));
      setList((a.data ?? []) as Act[]);
    })();
  }, []);

  async function mark(id: number) {
    setErr("");
    const { error } = await supabase
      .from("activity_done")
      .upsert({ activity_id: id, student_id: uid }, { onConflict: "activity_id,student_id", ignoreDuplicates: true });
    if (error) setErr(error.message);
    else setDone((s) => new Set(s).add(id));
  }

  if (list === null || (list.length === 0 && !err)) return null;

  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Today&apos;s activities</h2>
      {err && <p className="mb-2 text-sm text-red-600">{err}</p>}
      <div className="space-y-3">
        {list.map((a) => {
          const finished = done.has(a.id);
          const safe = a.link && /^https?:\/\//i.test(a.link) ? a.link : null;
          return (
            <div key={a.id} className="rounded-2xl bg-white p-4 shadow-sm shadow-orange-900/5">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-gray-900">{a.title}</p>
                <span className="shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-700">
                  {a.subject === "All" ? "Everyone" : a.subject}
                </span>
              </div>
              {a.instructions && <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{a.instructions}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {safe && (
                  <a
                    href={safe}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-orange-300 px-4 py-2 text-xs font-medium text-orange-700"
                  >
                    Open resource
                  </a>
                )}
                <button
                  disabled={finished}
                  onClick={() => mark(a.id)}
                  className="rounded-full bg-gradient-to-r from-orange-500 to-red-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {finished ? "Done" : "Mark as done"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}