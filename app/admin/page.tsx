"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { fmtTime } from "../../lib/helpers";
import PageShell from "../../components/PageShell";
import { Cls } from "../../components/ClassCard";

type Code = { code: string; used: boolean; blocked: boolean; created_at: string };
type Student = {
  id: string;
  full_name: string;
  department: string;
  subjects: string[] | null;
  access_until: string | null;
};
type Ms = { student_id: string; entry_date: string; what_i_learnt: string };
type Tab = "students" | "timetable" | "milestones" | "codes";

const ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SUBJECT_LIST = [
  "English", "Mathematics", "Physics", "Chemistry", "Biology", "Literature", "Government",
  "Economics", "Accounting", "Commerce", "CRS", "IRS", "Geography", "Agricultural Science", "History",
];
const TOOLS: [string, string][] = [
  ["Tutors and topics", "/admin/tutors"],
  ["Question bank", "/admin/bank"],
  ["Daily activities", "/admin/activities"],
  ["Send notification", "/admin/notices"],
  ["JAMB mode results", "/admin/jamb"],
];

export default function Admin() {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  const [tab, setTab] = useState<Tab>("students");
  const [codes, setCodes] = useState<Code[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [logins, setLogins] = useState<Record<string, string[]>>({});
  const [classes, setClasses] = useState<Cls[]>([]);
  const [ms, setMs] = useState<Ms[]>([]);
  const [count, setCount] = useState(1);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ day: "Monday", time: "10:00", subject: "English", tutor: "", link: "" });

  const load = useCallback(async () => {
    const c = await supabase.from("access_codes").select("*").order("created_at", { ascending: false });
    const s = await supabase
      .from("profiles")
      .select("id, full_name, department, subjects, access_until")
      .eq("role", "student")
      .order("full_name");
    const l = await supabase.from("daily_logins").select("student_id, login_date");
    const t = await supabase.from("timetable").select("*").order("start_time");
    const m = await supabase
      .from("milestones")
      .select("student_id, entry_date, what_i_learnt")
      .order("entry_date", { ascending: false })
      .limit(60);
    if (c.error) setMsg(c.error.message);
    else setCodes(c.data as Code[]);
    if (s.error) setMsg(s.error.message);
    else setStudents(s.data as Student[]);
    const map: Record<string, string[]> = {};
    (l.data ?? []).forEach((r) => {
      if (!map[r.student_id]) map[r.student_id] = [];
      map[r.student_id].push(r.login_date);
    });
    setLogins(map);
    setClasses((t.data ?? []) as Cls[]);
    setMs((m.data ?? []) as Ms[]);
  }, []);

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

  async function generate() {
    setMsg("");
    const rows = Array.from({ length: count }, () => ({
      code: "OLOLA-" + Math.floor(1000 + Math.random() * 9000),
    }));
    const { error } = await supabase.from("access_codes").insert(rows);
    if (error) setMsg("Could not create the codes, please try again.");
    else load();
  }

  async function toggleBlock(code: string, blocked: boolean) {
    setMsg("");
    const { error } = await supabase.from("access_codes").update({ blocked }).eq("code", code);
    if (error) setMsg(error.message);
    else load();
  }

  async function addClass(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const link = form.link.trim();
    if (link && !/^https?:\/\//i.test(link)) {
      setMsg("The class link must start with http or https.");
      return;
    }
    const { error } = await supabase.from("timetable").insert({
      day: form.day,
      start_time: form.time,
      subject: form.subject,
      tutor_name: form.tutor.trim() || null,
      class_link: link || null,
    });
    if (error) setMsg(error.message);
    else {
      setForm({ ...form, tutor: "", link: "" });
      load();
    }
  }

  async function removeClass(id: number) {
    await supabase.from("timetable").delete().eq("id", id);
    load();
  }

  if (!ok) return <p className="p-6 text-gray-700">Loading...</p>;

  const today = new Date().toISOString().slice(0, 10);
  const nameOf = (id: string) => students.find((s) => s.id === id)?.full_name ?? "Student";
  const presentCount = students.filter((s) => (logins[s.id] ?? []).includes(today)).length;
  const available = codes.filter((c) => !c.used && !c.blocked).length;
  const card = "rounded-3xl bg-white p-4 shadow-xl shadow-orange-900/10";
  const input =
    "w-full rounded-2xl border border-orange-100 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-orange-400";
  const tabBtn = (t: Tab) =>
    "flex-1 rounded-xl py-2 text-xs " + (tab === t ? "bg-orange-500 font-medium text-white" : "text-gray-600");

  return (
    <PageShell title="Admin dashboard" subtitle="Manage Olola Tutorials">
      <div className="grid grid-cols-2 gap-2">
        {TOOLS.map(([label, href]) => (
          <button
            key={href}
            onClick={() => router.push(href)}
            className="rounded-2xl bg-white py-3 text-sm font-semibold text-orange-600 shadow-xl shadow-orange-900/10"
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex gap-1 rounded-2xl bg-white p-1 shadow-xl shadow-orange-900/10">
        <button className={tabBtn("students")} onClick={() => setTab("students")}>Students</button>
        <button className={tabBtn("timetable")} onClick={() => setTab("timetable")}>Timetable</button>
        <button className={tabBtn("milestones")} onClick={() => setTab("milestones")}>Milestones</button>
        <button className={tabBtn("codes")} onClick={() => setTab("codes")}>Codes</button>
      </div>
      {msg && <p className="px-1 text-sm text-red-600">{msg}</p>}

      {tab === "students" && (
        <div className={card}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Attendance today</h2>
            <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">
              {presentCount} of {students.length} present
            </span>
          </div>
          <p className="mb-2 text-xs text-gray-500">Tap a student to open their full page.</p>
          <div className="divide-y divide-orange-50 text-sm">
            {students.map((s) => {
              const days = logins[s.id] ?? [];
              const here = days.includes(today);
              const last = days.length ? [...days].sort().reverse()[0] : "never";
              const expired = !s.access_until || s.access_until < today;
              return (
                <div
                  key={s.id}
                  onClick={() => router.push("/admin/students/" + s.id)}
                  className="flex cursor-pointer items-center justify-between py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-gray-900">{s.full_name}</p>
                    <p className="text-xs text-gray-500">
                      {s.department} · {days.length} days present · last seen {last}
                    </p>
                    <p className={"text-xs " + (expired ? "text-red-600" : "text-gray-500")}>
                      {expired ? "Access ended" : "Access until " + s.access_until}
                    </p>
                  </div>
                  <span
                    className={
                      "ml-2 shrink-0 rounded-full px-3 py-1 text-xs font-medium " +
                      (here ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600")
                    }
                  >
                    {here ? "Present" : "Not in yet"}
                  </span>
                </div>
              );
            })}
            {students.length === 0 && <p className="py-2 text-gray-500">No students yet.</p>}
          </div>
        </div>
      )}

      {tab === "timetable" && (
        <>
          <form onSubmit={addClass} className={card + " space-y-2"}>
            <h2 className="font-semibold text-gray-900">Add a class</h2>
            <div className="grid grid-cols-2 gap-2">
              <select className={input} value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })}>
                {ORDER.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
              <input className={input} type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required />
            </div>
            <select className={input} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}>
              {SUBJECT_LIST.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input className={input} placeholder="Tutor name" value={form.tutor} onChange={(e) => setForm({ ...form, tutor: e.target.value })} />
            <input className={input} placeholder="Class link (WhatsApp or Zoom), optional" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} />
            <button className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold text-white">
              Add to timetable
            </button>
          </form>

          <div className={card}>
            <h2 className="mb-2 font-semibold text-gray-900">All classes ({classes.length})</h2>
            {ORDER.map((day) => {
              const items = classes.filter((c) => c.day === day);
              if (!items.length) return null;
              return (
                <div key={day} className="mb-3">
                  <p className="mb-1 text-xs font-semibold text-orange-600">{day}</p>
                  {items.map((c) => (
                    <div key={c.id} className="flex items-center justify-between border-b border-orange-50 py-2 text-sm">
                      <span className="text-gray-800">
                        {fmtTime(c.start_time)} · {c.subject}
                        {c.tutor_name ? " · " + c.tutor_name : ""}
                      </span>
                      <button onClick={() => removeClass(c.id)} className="text-xs text-red-600 underline">
                        delete
                      </button>
                    </div>
                  ))}
                </div>
              );
            })}
            {classes.length === 0 && <p className="text-sm text-gray-500">No classes yet.</p>}
          </div>
        </>
      )}

      {tab === "milestones" && (
        <div className={card}>
          <h2 className="mb-2 font-semibold text-gray-900">Latest milestones</h2>
          {ms.length === 0 ? (
            <p className="text-sm text-gray-500">No entries yet.</p>
          ) : (
            <div className="divide-y divide-orange-50">
              {ms.map((m, i) => (
                <div key={i} className="py-3">
                  <p className="text-xs font-medium text-orange-600">
                    {nameOf(m.student_id)} · {m.entry_date}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">{m.what_i_learnt}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "codes" && (
        <div className={card}>
          <h2 className="mb-2 font-semibold text-gray-900">Access codes ({available} available)</h2>
          <div className="flex gap-2">
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="rounded-2xl border border-orange-100 bg-white px-4 py-2 text-sm text-gray-900"
            >
              <option value={1}>1 code</option>
              <option value={5}>5 codes</option>
              <option value={10}>10 codes</option>
            </select>
            <button onClick={generate} className="rounded-2xl bg-red-700 px-6 py-2 text-sm text-white">
              Create
            </button>
          </div>
          <div className="mt-3 divide-y divide-orange-50 text-sm">
            {codes.map((c) => (
              <div key={c.code} className="flex items-center justify-between py-2">
                <span className={c.used || c.blocked ? "text-gray-400 line-through" : "font-medium text-gray-900"}>
                  {c.code}
                </span>
                <span className="flex items-center gap-3 text-xs">
                  {c.used ? (
                    <span className="text-gray-400">used</span>
                  ) : c.blocked ? (
                    <>
                      <span className="text-red-600">blocked</span>
                      <button onClick={() => toggleBlock(c.code, false)} className="text-orange-600 underline">
                        unblock
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => navigator.clipboard.writeText(c.code)} className="text-orange-600 underline">
                        copy
                      </button>
                      <button onClick={() => toggleBlock(c.code, true)} className="text-red-600 underline">
                        block
                      </button>
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </PageShell>
  );
}