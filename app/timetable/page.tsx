"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { DAYS } from "../../lib/helpers";
import PageShell from "../../components/PageShell";
import ClassCard, { Cls } from "../../components/ClassCard";

const ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function Timetable() {
  const router = useRouter();
  const [all, setAll] = useState<Cls[] | null>(null);
  const [mine, setMine] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [todayName, setTodayName] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    setTodayName(DAYS[new Date().getDay()]);
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        router.push("/");
        return;
      }
      const { data: prof } = await supabase.from("profiles").select("role, subjects").eq("id", u.user.id).maybeSingle();
      const subs = (prof?.subjects as string[] | null) ?? [];
      setMine(subs);
      setShowAll(prof?.role === "admin" || subs.length === 0);
      const { data, error } = await supabase.from("timetable").select("*").order("start_time");
      if (error) setErr(error.message);
      setAll((data ?? []) as Cls[]);
    })();
  }, [router]);

  const list = all === null ? [] : showAll ? all : all.filter((c) => mine.includes(c.subject));
  const chip = (on: boolean) =>
    "rounded-full px-4 py-1.5 text-xs " + (on ? "bg-orange-500 font-medium text-white" : "bg-white text-gray-600");

  return (
    <PageShell title="Timetable" subtitle="Your weekly classes">
      <div className="flex gap-2">
        <button className={chip(!showAll)} onClick={() => setShowAll(false)}>My subjects</button>
        <button className={chip(showAll)} onClick={() => setShowAll(true)}>All classes</button>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      {all === null && <div className="rounded-3xl bg-white p-4 text-sm text-gray-500 shadow-xl">Loading...</div>}
      {all !== null && list.length === 0 && (
        <div className="rounded-3xl bg-white p-4 text-sm text-gray-500 shadow-xl">
          No classes to show yet.
          {!showAll && all.length > 0 ? " There are classes for other subjects. Tap All classes to see them." : ""}
        </div>
      )}
      {ORDER.map((day) => {
        const items = list.filter((c) => c.day === day);
        if (!items.length) return null;
        return (
          <section key={day}>
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-gray-900">
              {day}
              {day === todayName && (
                <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-medium text-orange-700">Today</span>
              )}
            </h2>
            <div className="space-y-2">
              {items.map((c) => (
                <ClassCard key={c.id} c={c} showStatus={day === todayName} />
              ))}
            </div>
          </section>
        );
      })}
    </PageShell>
  );
}