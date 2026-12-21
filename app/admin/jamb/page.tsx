"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import PageShell from "../../../components/PageShell";

type Attempt = {
  id: number;
  student_id: string;
  submitted_at: string;
  total_score: number;
  percentage: number;
  timed_out: boolean;
  results: { subject: string; score: number }[];
};

export default function AdminJamb() {
  const router = useRouter();
  const [list, setList] = useState<Attempt[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        router.push("/");
        return;
      }
      const { data: me } = await supabase.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
      if (me?.role !== "admin") {
        router.push("/dashboard");
        return;
      }
      const a = await supabase
        .from("exam_attempts")
        .select("id, student_id, submitted_at, total_score, percentage, timed_out, results")
        .eq("status", "submitted")
        .order("submitted_at", { ascending: false })
        .limit(100);
      if (a.error) setErr(a.error.message);
      const p = await supabase.from("profiles").select("id, full_name");
      const map: Record<string, string> = {};
      (p.data ?? []).forEach((r) => {
        map[r.id as string] = r.full_name as string;
      });
      setNames(map);
      setList((a.data ?? []) as Attempt[]);
    })();
  }, [router]);

  const when = (s: string) =>
    new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <PageShell title="JAMB mode results" subtitle="All finished exams">
      {err && <p className="text-sm text-red-600">{err}</p>}
      {list === null && <div className="rounded-3xl bg-white p-4 text-sm text-gray-500 shadow-xl">Loading...</div>}
      {list?.length === 0 && <div className="rounded-3xl bg-white p-4 text-sm text-gray-500 shadow-xl">No exam finished yet.</div>}
      {list?.map((a) => (
        <div key={a.id} className="rounded-3xl bg-white p-4 shadow-sm shadow-orange-900/5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-medium text-gray-900">{names[a.student_id] ?? "Student"}</p>
              <p className="text-xs text-gray-500">
                {when(a.submitted_at)}
                {a.timed_out ? " · time up" : ""}
              </p>
            </div>
            <p className="text-right font-bold text-orange-600">
              {a.total_score}/400
              <span className="block text-xs font-medium text-gray-600">{a.percentage}%</span>
            </p>
          </div>
          <p className="mt-2 text-xs text-gray-600">
            {a.results.map((r) => r.subject + " " + r.score).join(" · ")}
          </p>
        </div>
      ))}
    </PageShell>
  );
}