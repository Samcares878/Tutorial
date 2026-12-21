"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { DAYS } from "../lib/helpers";
import ClassCard, { Cls } from "./ClassCard";

export default function TodayClasses() {
  const [list, setList] = useState<Cls[] | null>(null);
  const [hidden, setHidden] = useState(0);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const today = new Date().toISOString().slice(0, 10);
      await supabase
        .from("daily_logins")
        .upsert({ student_id: u.user.id, login_date: today }, { onConflict: "student_id,login_date", ignoreDuplicates: true });
      const { data: prof } = await supabase.from("profiles").select("role, subjects").eq("id", u.user.id).maybeSingle();
      const { data, error } = await supabase
        .from("timetable")
        .select("*")
        .eq("day", DAYS[new Date().getDay()])
        .order("start_time");
      if (error) {
        setErr(error.message);
        setList([]);
        return;
      }
      const all = (data ?? []) as Cls[];
      const mine = prof?.subjects as string[] | null;
      const show = prof?.role === "admin" || !mine?.length ? all : all.filter((c) => mine.includes(c.subject));
      setList(show);
      setHidden(all.length - show.length);
    })();
  }, []);

  if (list === null) return null;

  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Today&apos;s classes</h2>
      {err && <p className="mb-2 text-sm text-red-600">{err}</p>}
      {list.length === 0 ? (
        <div className="rounded-2xl bg-white p-4 text-sm text-gray-500 shadow-sm shadow-orange-900/5">
          No class scheduled for you today.
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((c) => (
            <ClassCard key={c.id} c={c} showStatus />
          ))}
        </div>
      )}
      {hidden > 0 && (
        <p className="mt-2 text-xs text-gray-500">
          {hidden} other {hidden === 1 ? "class" : "classes"} today {hidden === 1 ? "is" : "are"} for other subjects.
        </p>
      )}
    </section>
  );
}