"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import PageShell from "../../../components/PageShell";

type Act = {
  id: number;
  activity_date: string;
  subject: string;
  title: string;
  instructions: string | null;
  link: string | null;
};

const SUBJECT_LIST = [
  "All", "English", "Mathematics", "Physics", "Chemistry", "Biology", "Literature", "Government",
  "Economics", "Accounting", "Commerce", "CRS", "IRS", "Geography", "Agricultural Science", "History",
];

export default function AdminActivities() {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  const [list, setList] = useState<Act[]>([]);
  const [done, setDone] = useState<Record<number, number>>({});
  const [total, setTotal] = useState(0);
  const [msg, setMsg] = useState("");
  const [f, setF] = useState({ date: "", subject: "All", title: "", instructions: "", link: "" });

  const load = useCallback(async () => {
    const a = await supabase
      .from("activities")
      .select("*")
      .order("activity_date", { ascending: false })
      .order("id", { ascending: false })
      .limit(30);
    if (a.error) {
      setMsg(a.error.message);
      return;
    }
    const rows = (a.data ?? []) as Act[];
    setList(rows);
    const counts: Record<number, number> = {};
    if (rows.length) {
      const d = await supabase.from("activity_done").select("activity_id").in("activity_id", rows.map((r) => r.id));
      (d.data ?? []).forEach((r) => {
        const k = r.activity_id as number;
        counts[k] = (counts[k] ?? 0) + 1;
      });
    }
    setDone(counts);
    const s = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student");
    setTotal(s.count ?? 0);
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
      setF((o) => ({ ...o, date: new Date().toISOString().slice(0, 10) }));
      setOk(true);
      load();
    })();
  }, [router, load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const link = f.link.trim();
    if (link && !/^https?:\/\//i.test(link)) {
      setMsg("The link must start with http or https.");
      return;
    }
    const { error } = await supabase.from("activities").insert({
      activity_date: f.date,
      subject: f.subject,
      title: f.title.trim(),
      instructions: f.instructions.trim() || null,
      link: link || null,
    });
    if (error) setMsg(error.message);
    else {
      setF({ ...f, title: "", instructions: "", link: "" });
      setMsg("Posted. Students will see it on that day.");
      load();
    }
  }

  async function remove(id: number) {
    if (!window.confirm("Delete this activity?")) return;
    await supabase.from("activities").delete().eq("id", id);
    load();
  }

  if (!ok) return <p className="p-6 text-gray-700">Loading...</p>;

  const card = "rounded-3xl bg-white p-4 shadow-xl shadow-orange-900/10";
  const input =
    "w-full rounded-2xl border border-orange-100 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-orange-400";

  return (
    <PageShell title="Daily activities" subtitle="Work for each day's class">
      <form onSubmit={add} className={card + " space-y-2"}>
        <h2 className="font-semibold text-gray-900">Post an activity</h2>
        <div className="grid grid-cols-2 gap-2">
          <input className={input} type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required />
          <select className={input} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })}>
            {SUBJECT_LIST.map((s) => (
              <option key={s} value={s}>{s === "All" ? "All students" : s}</option>
            ))}
          </select>
        </div>
        <input className={input} placeholder="Title, e.g. Indices practice" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required />
        <textarea className={input} rows={5} placeholder="Instructions or the questions for the day" value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} />
        <input className={input} placeholder="Link to a worksheet or video, optional" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} />
        <button className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold text-white">
          Post activity
        </button>
        {msg && <p className="text-sm text-gray-800">{msg}</p>}
      </form>

      <div className={card}>
        <h2 className="mb-2 font-semibold text-gray-900">Recent activities</h2>
        <div className="divide-y divide-orange-50">
          {list.map((a) => (
            <div key={a.id} className="py-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-gray-900">{a.title}</p>
                <button onClick={() => remove(a.id)} className="shrink-0 text-xs text-red-600 underline">delete</button>
              </div>
              <p className="text-xs text-gray-500">
                {a.activity_date} · {a.subject === "All" ? "All students" : a.subject}
              </p>
              <p className="mt-1 text-xs font-medium text-orange-600">
                {done[a.id] ?? 0} of {total} students done
              </p>
            </div>
          ))}
          {list.length === 0 && <p className="text-sm text-gray-500">Nothing posted yet.</p>}
        </div>
      </div>
    </PageShell>
  );
}