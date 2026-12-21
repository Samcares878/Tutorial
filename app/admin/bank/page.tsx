"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import PageShell from "../../../components/PageShell";

type Row = {
  subject: string;
  topic: string;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: string;
  explanation: string | null;
  image_url: string | null;
};
type BQ = Row & { id: number };
type Tab = "upload" | "add" | "manage";

const SUBJECT_LIST = [
  "English", "Mathematics", "Physics", "Chemistry", "Biology", "Literature", "Government",
  "Economics", "Accounting", "Commerce", "CRS", "IRS", "Geography", "Agricultural Science", "History",
];

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(cur);
      cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cur);
      cur = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cur += ch;
  }
  row.push(cur);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

function build(text: string) {
  const rows = parseCsv(text.replace(/^\uFEFF/, ""));
  const head = rows[0] && rows[0][0].trim().toLowerCase() === "subject";
  const body = head ? rows.slice(1) : rows;
  const good: Row[] = [];
  const bad: string[] = [];
  body.forEach((r, i) => {
    const line = i + (head ? 2 : 1);
    const [subject, topic, question, a, b, c, d, ans, expl, img] = r.map((x) => (x ?? "").trim());
    const letter = (ans ?? "").toUpperCase();
    if (!subject || !question || !a || !b || !c || !d || !["A", "B", "C", "D"].includes(letter)) {
      bad.push("Row " + line + ": a field is missing or the answer is not A, B, C or D");
      return;
    }
    if (img && !/^https?:\/\//i.test(img)) {
      bad.push("Row " + line + ": the picture link must start with http or https");
      return;
    }
    const canon = SUBJECT_LIST.find((s) => s.toLowerCase() === subject.toLowerCase()) ?? subject;
    good.push({
      subject: canon,
      topic: topic || "General",
      question,
      option_a: a,
      option_b: b,
      option_c: c,
      option_d: d,
      correct_answer: letter,
      explanation: expl || null,
      image_url: img || null,
    });
  });
  return { good, bad };
}

async function uploadImage(file: File): Promise<string> {
  if (file.size > 3 * 1024 * 1024) throw new Error("Please use a picture smaller than 3MB.");
  const ext = file.name.split(".").pop() || "jpg";
  const path = Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
  const up = await supabase.storage.from("question-images").upload(path, file, { contentType: file.type });
  if (up.error) throw new Error(up.error.message);
  return supabase.storage.from("question-images").getPublicUrl(path).data.publicUrl;
}

export default function BankAdmin() {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  const [tab, setTab] = useState<Tab>("upload");
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [one, setOne] = useState({
    subject: "English", topic: "", question: "", a: "", b: "", c: "", d: "", answer: "A", explanation: "",
  });
  const [oneFile, setOneFile] = useState<File | null>(null);
  const [onePreview, setOnePreview] = useState("");
  const [fSubject, setFSubject] = useState("English");
  const [search, setSearch] = useState("");
  const [list, setList] = useState<BQ[]>([]);

  const parsed = useMemo(() => (text.trim() ? build(text) : null), [text]);

  const loadCounts = useCallback(async () => {
    const out: Record<string, number> = {};
    await Promise.all(
      SUBJECT_LIST.map(async (s) => {
        const { count } = await supabase
          .from("question_bank")
          .select("id", { count: "exact", head: true })
          .eq("subject", s);
        if (count) out[s] = count;
      })
    );
    setCounts(out);
  }, []);

  const loadList = useCallback(async () => {
    let q = supabase.from("question_bank").select("*").eq("subject", fSubject).order("id", { ascending: false }).limit(40);
    if (search.trim()) q = q.ilike("question", "%" + search.trim() + "%");
    const { data, error } = await q;
    if (error) setMsg(error.message);
    else setList((data ?? []) as BQ[]);
  }, [fSubject, search]);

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
      loadCounts();
    })();
  }, [router, loadCounts]);

  useEffect(() => {
    if (ok && tab === "manage") loadList();
  }, [ok, tab, fSubject, loadList]);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setText(await f.text());
    setMsg("");
  }

  async function upload() {
    if (!parsed || parsed.good.length === 0) return;
    setBusy(true);
    setMsg("");
    let saved = 0;
    for (let i = 0; i < parsed.good.length; i += 200) {
      const { error } = await supabase.from("question_bank").insert(parsed.good.slice(i, i + 200));
      if (error) {
        setMsg("Stopped after " + saved + " questions: " + error.message);
        setBusy(false);
        loadCounts();
        return;
      }
      saved += Math.min(200, parsed.good.length - i);
    }
    setMsg("Uploaded " + saved + " questions.");
    setText("");
    setBusy(false);
    loadCounts();
  }

  function pickOne(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setOneFile(f);
    setOnePreview(URL.createObjectURL(f));
  }

  async function addOne(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setBusy(true);
    try {
      const url = oneFile ? await uploadImage(oneFile) : null;
      const { error } = await supabase.from("question_bank").insert({
        subject: one.subject,
        topic: one.topic.trim() || "General",
        question: one.question.trim(),
        option_a: one.a.trim(),
        option_b: one.b.trim(),
        option_c: one.c.trim(),
        option_d: one.d.trim(),
        correct_answer: one.answer,
        explanation: one.explanation.trim() || null,
        image_url: url,
      });
      if (error) throw new Error(error.message);
      setOne({ ...one, question: "", a: "", b: "", c: "", d: "", explanation: "" });
      setOneFile(null);
      setOnePreview("");
      setMsg("Question added.");
      loadCounts();
    } catch (x) {
      setMsg(x instanceof Error ? x.message : "Could not add the question.");
    }
    setBusy(false);
  }

  async function setPicture(id: number, file: File | undefined) {
    if (!file) return;
    setMsg("");
    try {
      const url = await uploadImage(file);
      const { error } = await supabase.from("question_bank").update({ image_url: url }).eq("id", id);
      if (error) throw new Error(error.message);
      loadList();
    } catch (x) {
      setMsg(x instanceof Error ? x.message : "Could not save the picture.");
    }
  }

  async function removePicture(id: number) {
    await supabase.from("question_bank").update({ image_url: null }).eq("id", id);
    loadList();
  }

  async function deleteQuestion(id: number) {
    if (!window.confirm("Delete this question?")) return;
    await supabase.from("question_bank").delete().eq("id", id);
    loadList();
    loadCounts();
  }

  async function clearSubject(s: string) {
    if (!window.confirm("Delete all " + counts[s] + " " + s + " questions? This cannot be undone.")) return;
    const { error } = await supabase.from("question_bank").delete().eq("subject", s);
    if (error) setMsg(error.message);
    else loadCounts();
  }

  if (!ok) return <p className="p-6 text-gray-700">Loading...</p>;

  const card = "rounded-3xl bg-white p-4 shadow-xl shadow-orange-900/10";
  const input =
    "w-full rounded-2xl border border-orange-100 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-orange-400";
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const tabBtn = (t: Tab) =>
    "flex-1 rounded-xl py-2 text-xs " + (tab === t ? "bg-orange-500 font-medium text-white" : "text-gray-600");

  return (
    <PageShell title="Question bank" subtitle="Upload and manage questions">
      <div className="flex gap-1 rounded-2xl bg-white p-1 shadow-xl shadow-orange-900/10">
        <button className={tabBtn("upload")} onClick={() => setTab("upload")}>Upload</button>
        <button className={tabBtn("add")} onClick={() => setTab("add")}>Add one</button>
        <button className={tabBtn("manage")} onClick={() => setTab("manage")}>Manage</button>
      </div>
      {msg && <p className="px-1 text-sm text-gray-800">{msg}</p>}

      {tab === "upload" && (
        <>
          <div className={card}>
            <h2 className="mb-1 font-semibold text-gray-900">Upload from a spreadsheet</h2>
            <p className="mb-3 text-xs text-gray-500">
              Columns, in this order: subject, topic, question, option_a, option_b, option_c, option_d, correct_answer (A, B,
              C or D), explanation (optional), image_url (optional picture link starting with https).
            </p>
            <label className="mb-3 block cursor-pointer rounded-2xl border border-dashed border-orange-300 bg-orange-50 py-3 text-center text-sm text-orange-700">
              Choose CSV file
              <input type="file" accept=".csv,text/csv,text/plain" onChange={onFile} className="hidden" />
            </label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={7}
              placeholder="Or paste your rows here"
              className="w-full rounded-2xl border border-orange-100 bg-white p-3 font-mono text-xs text-gray-900 outline-none focus:border-orange-400"
            />
            {parsed && (
              <div className="mt-3 text-sm">
                <p className="font-medium text-gray-900">
                  {parsed.good.length} questions ready
                  {parsed.bad.length > 0 ? ", " + parsed.bad.length + " rows have problems" : ""}
                </p>
                {parsed.bad.slice(0, 5).map((b) => (
                  <p key={b} className="text-xs text-red-600">{b}</p>
                ))}
              </div>
            )}
            <button
              onClick={upload}
              disabled={busy || !parsed || parsed.good.length === 0}
              className="mt-3 w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Uploading..." : "Upload questions"}
            </button>
          </div>

          <div className={card}>
            <h2 className="mb-2 font-semibold text-gray-900">In the bank ({total})</h2>
            <div className="divide-y divide-orange-50 text-sm">
              {Object.keys(counts).map((s) => (
                <div key={s} className="flex items-center justify-between py-2.5">
                  <span className="text-gray-800">
                    {s} <span className="text-gray-500">· {counts[s]}</span>
                  </span>
                  <button onClick={() => clearSubject(s)} className="text-xs text-red-600 underline">delete all</button>
                </div>
              ))}
              {total === 0 && <p className="text-gray-500">No questions yet.</p>}
            </div>
          </div>
        </>
      )}

      {tab === "add" && (
        <form onSubmit={addOne} className={card + " space-y-2"}>
          <h2 className="font-semibold text-gray-900">Add one question</h2>
          <div className="grid grid-cols-2 gap-2">
            <select className={input} value={one.subject} onChange={(e) => setOne({ ...one, subject: e.target.value })}>
              {SUBJECT_LIST.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input className={input} placeholder="Topic" value={one.topic} onChange={(e) => setOne({ ...one, topic: e.target.value })} />
          </div>
          <textarea className={input} rows={3} placeholder="Question" value={one.question} onChange={(e) => setOne({ ...one, question: e.target.value })} required />
          <label className="block cursor-pointer rounded-2xl border border-dashed border-orange-300 bg-orange-50 py-3 text-center text-sm text-orange-700">
            {oneFile ? "Change picture" : "Add a picture (optional)"}
            <input type="file" accept="image/*" onChange={pickOne} className="hidden" />
          </label>
          {onePreview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={onePreview} alt="Preview" className="max-h-48 w-full rounded-2xl object-contain" />
          )}
          <input className={input} placeholder="Option A" value={one.a} onChange={(e) => setOne({ ...one, a: e.target.value })} required />
          <input className={input} placeholder="Option B" value={one.b} onChange={(e) => setOne({ ...one, b: e.target.value })} required />
          <input className={input} placeholder="Option C" value={one.c} onChange={(e) => setOne({ ...one, c: e.target.value })} required />
          <input className={input} placeholder="Option D" value={one.d} onChange={(e) => setOne({ ...one, d: e.target.value })} required />
          <select className={input} value={one.answer} onChange={(e) => setOne({ ...one, answer: e.target.value })}>
            <option value="A">Correct answer: A</option>
            <option value="B">Correct answer: B</option>
            <option value="C">Correct answer: C</option>
            <option value="D">Correct answer: D</option>
          </select>
          <input className={input} placeholder="Explanation (optional)" value={one.explanation} onChange={(e) => setOne({ ...one, explanation: e.target.value })} />
          <button
            disabled={busy}
            className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Saving..." : "Add question"}
          </button>
        </form>
      )}

      {tab === "manage" && (
        <>
          <div className={card + " space-y-2"}>
            <select className={input} value={fSubject} onChange={(e) => setFSubject(e.target.value)}>
              {SUBJECT_LIST.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <div className="flex gap-2">
              <input className={input} placeholder="Search words in the question" value={search} onChange={(e) => setSearch(e.target.value)} />
              <button onClick={loadList} className="shrink-0 rounded-2xl bg-orange-500 px-5 text-sm font-medium text-white">
                Search
              </button>
            </div>
          </div>
          {list.map((r) => (
            <div key={r.id} className={card}>
              <p className="text-xs font-medium text-orange-600">{r.topic}</p>
              <p className="mt-1 text-sm font-medium text-gray-900">{r.question}</p>
              {r.image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.image_url} alt="Question" className="mt-2 max-h-40 w-full rounded-2xl object-contain" />
              )}
              <div className="mt-2 space-y-0.5 text-xs text-gray-700">
                {[r.option_a, r.option_b, r.option_c, r.option_d].map((o, n) => (
                  <p key={n} className={"ABCD"[n] === r.correct_answer ? "font-semibold text-green-700" : ""}>
                    {"ABCD"[n]}. {o}
                  </p>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                <label className="cursor-pointer text-orange-600 underline">
                  {r.image_url ? "Change picture" : "Add picture"}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => setPicture(r.id, e.target.files?.[0])} />
                </label>
                {r.image_url && (
                  <button onClick={() => removePicture(r.id)} className="text-gray-600 underline">Remove picture</button>
                )}
                <button onClick={() => deleteQuestion(r.id)} className="text-red-600 underline">Delete</button>
              </div>
            </div>
          ))}
          {list.length === 0 && <div className={card + " text-sm text-gray-500"}>No questions found.</div>}
        </>
      )}
    </PageShell>
  );
}