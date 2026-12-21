"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import PageShell from "../../../components/PageShell";

type Tutor = { id: number; name: string; subject: string; phone: string | null };
type Topic = {
  id: number;
  session_name: string;
  subject: string;
  topic_name: string;
  tutor_id: number | null;
  status: string;
};
type Tab = "progress" | "topics" | "tutors";

const SUBJECT_LIST = [
  "English", "Mathematics", "Physics", "Chemistry", "Biology", "Literature", "Government",
  "Economics", "Accounting", "Commerce", "CRS", "IRS", "Geography", "Agricultural Science", "History",
];
const STATUSES = ["Not Started", "In Progress", "Done"];
const pct = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 0);

function Bar({ value }: { value: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-orange-100">
      <div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-red-500" style={{ width: value + "%" }} />
    </div>
  );
}

export default function TutorsPage() {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  const [tab, setTab] = useState<Tab>("progress");
  const [tutors, setTutors] = useState<Tutor[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [msg, setMsg] = useState("");
  const [filter, setFilter] = useState("All");
  const [tf, setTf] = useState({ name: "", subject: "Mathematics", phone: "" });
  const [pf, setPf] = useState({
    subject: "Mathematics",
    session: "Session 1: JAMB 2027 Prep",
    tutorId: "",
    lines: "",
  });

  const load = useCallback(async () => {
    const t = await supabase.from("tutors").select("*").order("name");
    const p = await supabase.from("topics").select("*").order("id");
    if (t.error) setMsg(t.error.message);
    else setTutors(t.data as Tutor[]);
    if (p.error) setMsg(p.error.message);
    else setTopics(p.data as Topic[]);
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

  async function addTutor(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const { error } = await supabase
      .from("tutors")
      .insert({ name: tf.name.trim(), subject: tf.subject, phone: tf.phone.trim() || null });
    if (error) setMsg(error.message);
    else {
      setTf({ ...tf, name: "", phone: "" });
      load();
    }
  }

  async function removeTutor(id: number) {
    await supabase.from("tutors").delete().eq("id", id);
    load();
  }

  async function addTopics(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const names = pf.lines.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!names.length) {
      setMsg("Type at least one topic, one per line.");
      return;
    }
    const rows = names.map((n) => ({
      subject: pf.subject,
      session_name: pf.session.trim() || "Session 1: JAMB 2027 Prep",
      topic_name: n,
      tutor_id: pf.tutorId ? Number(pf.tutorId) : null,
    }));
    const { error } = await supabase.from("topics").insert(rows);
    if (error) setMsg(error.message);
    else {
      setPf({ ...pf, lines: "" });
      load();
    }
  }

  async function setStatus(id: number, status: string) {
    await supabase.from("topics").update({ status }).eq("id", id);
    load();
  }

  async function setTutorFor(id: number, value: string) {
    await supabase.from("topics").update({ tutor_id: value ? Number(value) : null }).eq("id", id);
    load();
  }

  async function removeTopic(id: number) {
    await supabase.from("topics").delete().eq("id", id);
    load();
  }

  if (!ok) return <p className="p-6 text-gray-700">Loading...</p>;

  const card = "rounded-3xl bg-white p-4 shadow-xl shadow-orange-900/10";
  const input =
    "w-full rounded-2xl border border-orange-100 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-orange-400";
  const small = "rounded-xl border border-orange-100 bg-white px-2 py-1.5 text-xs text-gray-900";
  const tabBtn = (t: Tab) =>
    "flex-1 rounded-xl py-2 text-xs " + (tab === t ? "bg-orange-500 font-medium text-white" : "text-gray-600");
  const statusTone = (s: string) =>
    s === "Done" ? "text-green-700" : s === "In Progress" ? "text-amber-600" : "text-gray-500";

  const doneAll = topics.filter((t) => t.status === "Done").length;
  const subjectsInUse = Array.from(new Set(topics.map((t) => t.subject)));
  const unassigned = topics.filter((t) => !t.tutor_id).length;
  const shown = filter === "All" ? topics : topics.filter((t) => t.subject === filter);
  const tutorsFor = (subject: string) => tutors.filter((t) => t.subject === subject);

  return (
    <PageShell title="Tutors and topics" subtitle="Track what has been taught">
      <div className="flex gap-1 rounded-2xl bg-white p-1 shadow-xl shadow-orange-900/10">
        <button className={tabBtn("progress")} onClick={() => setTab("progress")}>Progress</button>
        <button className={tabBtn("topics")} onClick={() => setTab("topics")}>Topics</button>
        <button className={tabBtn("tutors")} onClick={() => setTab("tutors")}>Tutors</button>
      </div>
      {msg && <p className="px-1 text-sm text-red-600">{msg}</p>}

      {tab === "progress" && (
        <>
          <div className={card}>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Overall syllabus</h2>
              <span className="text-sm font-semibold text-orange-600">{pct(doneAll, topics.length)}%</span>
            </div>
            <Bar value={pct(doneAll, topics.length)} />
            <p className="mt-2 text-xs text-gray-500">
              {doneAll} of {topics.length} topics done
              {unassigned > 0 ? " · " + unassigned + " topics have no tutor yet" : ""}
            </p>
          </div>

          <div className={card}>
            <h2 className="mb-3 font-semibold text-gray-900">By subject</h2>
            <div className="space-y-4">
              {subjectsInUse.map((s) => {
                const list = topics.filter((t) => t.subject === s);
                const d = list.filter((t) => t.status === "Done").length;
                const ip = list.filter((t) => t.status === "In Progress").length;
                return (
                  <div key={s}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="font-medium text-gray-900">{s}</span>
                      <span className="text-gray-600">
                        {d}/{list.length} = {pct(d, list.length)}%
                      </span>
                    </div>
                    <Bar value={pct(d, list.length)} />
                    <p className="mt-1 text-[11px] text-gray-500">{ip} in progress</p>
                  </div>
                );
              })}
              {subjectsInUse.length === 0 && <p className="text-sm text-gray-500">Add topics to see progress.</p>}
            </div>
          </div>

          <div className={card}>
            <h2 className="mb-3 font-semibold text-gray-900">By tutor</h2>
            <div className="space-y-4">
              {tutors.map((tu) => {
                const list = topics.filter((t) => t.tutor_id === tu.id);
                const d = list.filter((t) => t.status === "Done").length;
                return (
                  <div key={tu.id}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="font-medium text-gray-900">
                        {tu.name} <span className="text-xs font-normal text-gray-500">({tu.subject})</span>
                      </span>
                      <span className="text-gray-600">
                        {d}/{list.length} = {pct(d, list.length)}%
                      </span>
                    </div>
                    <Bar value={pct(d, list.length)} />
                  </div>
                );
              })}
              {tutors.length === 0 && <p className="text-sm text-gray-500">No tutors yet.</p>}
            </div>
          </div>
        </>
      )}

      {tab === "topics" && (
        <>
          <form onSubmit={addTopics} className={card + " space-y-2"}>
            <h2 className="font-semibold text-gray-900">Add topics</h2>
            <select
              className={input}
              value={pf.subject}
              onChange={(e) => setPf({ ...pf, subject: e.target.value, tutorId: "" })}
            >
              {SUBJECT_LIST.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input className={input} placeholder="Session" value={pf.session} onChange={(e) => setPf({ ...pf, session: e.target.value })} />
            <select className={input} value={pf.tutorId} onChange={(e) => setPf({ ...pf, tutorId: e.target.value })}>
              <option value="">No tutor yet</option>
              {tutorsFor(pf.subject).map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            <textarea
              className={input}
              rows={5}
              placeholder={"One topic per line, for example:\nIndices\nLogarithm\nTrigonometry"}
              value={pf.lines}
              onChange={(e) => setPf({ ...pf, lines: e.target.value })}
            />
            <button className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold text-white">
              Add topics
            </button>
          </form>

          <div className={card}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Topic list ({shown.length})</h2>
              <select className={small} value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option>All</option>
                {subjectsInUse.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="divide-y divide-orange-50">
              {shown.map((t) => (
                <div key={t.id} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-gray-900">
                      {t.topic_name} <span className="text-xs font-normal text-gray-500">({t.subject})</span>
                    </p>
                    <button onClick={() => removeTopic(t.id)} className="shrink-0 text-xs text-red-600 underline">
                      delete
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <select className={small + " " + statusTone(t.status)} value={t.status} onChange={(e) => setStatus(t.id, e.target.value)}>
                      {STATUSES.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                    <select className={small} value={t.tutor_id ?? ""} onChange={(e) => setTutorFor(t.id, e.target.value)}>
                      <option value="">No tutor</option>
                      {tutorsFor(t.subject).map((tu) => (
                        <option key={tu.id} value={tu.id}>{tu.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
              {shown.length === 0 && <p className="text-sm text-gray-500">No topics yet.</p>}
            </div>
          </div>
        </>
      )}

      {tab === "tutors" && (
        <>
          <form onSubmit={addTutor} className={card + " space-y-2"}>
            <h2 className="font-semibold text-gray-900">Add a tutor</h2>
            <input className={input} placeholder="Tutor name" value={tf.name} onChange={(e) => setTf({ ...tf, name: e.target.value })} required />
            <select className={input} value={tf.subject} onChange={(e) => setTf({ ...tf, subject: e.target.value })}>
              {SUBJECT_LIST.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input className={input} placeholder="Phone number (optional)" value={tf.phone} onChange={(e) => setTf({ ...tf, phone: e.target.value })} />
            <button className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold text-white">
              Add tutor
            </button>
          </form>

          <div className={card}>
            <h2 className="mb-2 font-semibold text-gray-900">Tutors ({tutors.length})</h2>
            <div className="divide-y divide-orange-50 text-sm">
              {tutors.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium text-gray-900">{t.name}</p>
                    <p className="text-xs text-gray-500">
                      {t.subject}
                      {t.phone ? " · " + t.phone : ""}
                    </p>
                  </div>
                  <button onClick={() => removeTutor(t.id)} className="text-xs text-red-600 underline">
                    delete
                  </button>
                </div>
              ))}
              {tutors.length === 0 && <p className="text-gray-500">No tutors yet.</p>}
            </div>
          </div>
        </>
      )}
    </PageShell>
  );
}