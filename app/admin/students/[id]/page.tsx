"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../../lib/supabase";
import PageShell from "../../../../components/PageShell";

type P = {
  id: string;
  full_name: string;
  department: string;
  subjects: string[] | null;
  age: number | null;
  address: string | null;
  institution: string | null;
  course: string | null;
  guardian_phone: string | null;
  avatar_url: string | null;
  access_until: string | null;
};
type Score = { subject: string; week: number; score: number; total: number };
type Exam = { id: number; submitted_at: string; total_score: number; percentage: number; timed_out: boolean };
type Ms = { entry_date: string; what_i_learnt: string };

function StudentView() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [ok, setOk] = useState(false);
  const [p, setP] = useState<P | null>(null);
  const [logins, setLogins] = useState<string[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [ms, setMs] = useState<Ms[]>([]);
  const [tasks, setTasks] = useState(0);
  const [last14, setLast14] = useState<string[]>([]);
  const [todayStr, setTodayStr] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const days: string[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(d.toISOString().slice(0, 10));
    }
    setLast14(days);
    setTodayStr(days[13]);

    const a = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
    if (a.error) {
      setMsg(a.error.message);
      return;
    }
    setP(a.data as P | null);
    const l = await supabase.from("daily_logins").select("login_date").eq("student_id", id);
    setLogins((l.data ?? []).map((r) => r.login_date as string));
    const s = await supabase
      .from("scores")
      .select("subject, week, score, total")
      .eq("student_id", id)
      .order("created_at", { ascending: false });
    setScores((s.data ?? []) as Score[]);
    const e = await supabase
      .from("exam_attempts")
      .select("id, submitted_at, total_score, percentage, timed_out")
      .eq("student_id", id)
      .eq("status", "submitted")
      .order("started_at", { ascending: false })
      .limit(10);
    setExams((e.data ?? []) as Exam[]);
    const m = await supabase
      .from("milestones")
      .select("entry_date, what_i_learnt")
      .eq("student_id", id)
      .order("entry_date", { ascending: false })
      .limit(10);
    setMs((m.data ?? []) as Ms[]);
    const t = await supabase.from("task_completions").select("id", { count: "exact", head: true }).eq("student_id", id);
    setTasks(t.count ?? 0);
  }, [id]);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        router.push("/");
        return;
      }
      const { data } = await supabase.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
      if (data?.role !== "admin") {
        router.push("/dashboard");
        return;
      }
      setOk(true);
      load();
    })();
  }, [router, load]);

  async function setAccess(until: string) {
    setMsg("");
    const { error } = await supabase.rpc("admin_set_access", { p_student: id, p_until: until });
    if (error) setMsg(error.message);
    else {
      setMsg("Access updated.");
      load();
    }
  }

  function extend() {
    const base = p?.access_until && p.access_until > todayStr ? new Date(p.access_until) : new Date(todayStr);
    base.setDate(base.getDate() + 30);
    setAccess(base.toISOString().slice(0, 10));
  }

  function suspend() {
    if (!window.confirm("Suspend this student? They will be logged out and need a new code or an extension.")) return;
    const y = new Date(todayStr);
    y.setDate(y.getDate() - 1);
    setAccess(y.toISOString().slice(0, 10));
  }

  if (!ok) return <p className="p-6 text-gray-700">Loading...</p>;

  const card = "rounded-3xl bg-white p-4 shadow-xl shadow-orange-900/10";
  const when = (s: string) =>
    new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  if (!p)
    return (
      <PageShell title="Student" subtitle="Not found">
        <div className={card + " text-sm text-gray-500"}>{msg || "This student could not be found."}</div>
      </PageShell>
    );

  const expired = !p.access_until || p.access_until < todayStr;
  const info: [string, string | null][] = [
    ["Department", p.department],
    ["Subjects", p.subjects?.join(", ") ?? null],
    ["Age", p.age ? String(p.age) : null],
    ["Address", p.address],
    ["Aspiring institution", p.institution],
    ["Course", p.course],
    ["Guardian phone", p.guardian_phone],
  ];

  return (
    <PageShell title={p.full_name} subtitle="Student page">
      {msg && <p className="px-1 text-sm text-gray-800">{msg}</p>}

      <div className={card}>
        <div className="mb-3 flex items-center gap-3">
          {p.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.avatar_url} alt="Profile" className="h-16 w-16 rounded-full object-cover" />
          ) : (
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-orange-100 text-xl font-semibold text-orange-600">
              {p.full_name.charAt(0)}
            </span>
          )}
          <div>
            <p className="font-semibold text-gray-900">{p.full_name}</p>
            <p className={"text-sm " + (expired ? "text-red-600" : "text-green-700")}>
              {expired ? "Access ended" : "Access until " + p.access_until}
            </p>
          </div>
        </div>
        <div className="divide-y divide-orange-50 text-sm">
          {info.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 py-2">
              <span className="text-gray-500">{k}</span>
              <span className="text-right text-gray-900">{v || "Not given"}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <button onClick={extend} className="flex-1 rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-2.5 text-sm font-semibold text-white">
            Extend 30 days
          </button>
          <button onClick={suspend} className="flex-1 rounded-2xl border border-red-300 py-2.5 text-sm font-semibold text-red-600">
            Suspend
          </button>
        </div>
      </div>

      <div className={card}>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">Attendance</h2>
          <span className="text-xs text-gray-500">{logins.length} days present in total</span>
        </div>
        <div className="flex gap-1">
          {last14.map((d) => (
            <span
              key={d}
              title={d}
              className={"h-6 flex-1 rounded-md " + (logins.includes(d) ? "bg-green-500" : "bg-orange-100")}
            />
          ))}
        </div>
        <p className="mt-1 text-[11px] text-gray-500">Last 14 days. Green means present.</p>
        <p className="mt-2 text-sm text-gray-700">Daily tasks completed: {tasks}</p>
      </div>

      <div className={card}>
        <h2 className="mb-2 font-semibold text-gray-900">Weekly test scores</h2>
        {scores.length === 0 ? (
          <p className="text-sm text-gray-500">No test taken yet.</p>
        ) : (
          <div className="divide-y divide-orange-50 text-sm">
            {scores.map((s, i) => (
              <div key={i} className="flex justify-between py-2">
                <span className="text-gray-800">{s.subject}</span>
                <span className="font-semibold text-orange-600">
                  {s.score}/{s.total}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={card}>
        <h2 className="mb-2 font-semibold text-gray-900">JAMB mode attempts</h2>
        {exams.length === 0 ? (
          <p className="text-sm text-gray-500">No exam finished yet.</p>
        ) : (
          <div className="divide-y divide-orange-50 text-sm">
            {exams.map((x) => (
              <div key={x.id} className="flex justify-between py-2">
                <span className="text-gray-700">
                  {when(x.submitted_at)}
                  {x.timed_out ? " · time up" : ""}
                </span>
                <span className="font-semibold text-orange-600">
                  {x.total_score}/400 · {x.percentage}%
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={card}>
        <h2 className="mb-2 font-semibold text-gray-900">Milestones</h2>
        {ms.length === 0 ? (
          <p className="text-sm text-gray-500">Nothing written yet.</p>
        ) : (
          <div className="divide-y divide-orange-50">
            {ms.map((m) => (
              <div key={m.entry_date} className="py-3">
                <p className="text-xs font-medium text-orange-600">{m.entry_date}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">{m.what_i_learnt}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </PageShell>
  );
}

export default function StudentPage() {
  return (
    <Suspense fallback={<p className="p-6 text-gray-700">Loading...</p>}>
      <StudentView />
    </Suspense>
  );
}