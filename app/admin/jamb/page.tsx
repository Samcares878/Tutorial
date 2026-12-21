"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import PageShell from "../../components/PageShell";

type Q = { id: number; subject: string; question: string; image_url: string | null; options: string[] };
type Exam = {
  attempt_id: number;
  ends_at: string;
  server_now: string;
  subjects: string[];
  questions: Q[];
  answers: Record<string, string>;
};
type SubjectResult = {
  subject: string;
  asked: number;
  answered: number;
  correct: number;
  wrong: number;
  skipped: number;
  score: number;
};
type Result = { total: number; percentage: number; timed_out: boolean; results: SubjectResult[] };
type Past = { id: number; submitted_at: string; total_score: number; percentage: number; timed_out: boolean };
type Phase = "loading" | "intro" | "exam" | "result";

const LETTERS = ["A", "B", "C", "D"];

function fmt(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

export default function Jamb() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("loading");
  const [exam, setExam] = useState<Exam | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [past, setPast] = useState<Past[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const offset = useRef(0);
  const answersRef = useRef<Record<string, string>>({});
  const dirty = useRef(false);
  const submitting = useRef(false);

  const enter = useCallback((p: Exam) => {
    offset.current = new Date(p.server_now).getTime() - Date.now();
    answersRef.current = p.answers ?? {};
    dirty.current = false;
    submitting.current = false;
    setExam(p);
    setAnswers(p.answers ?? {});
    setIdx(0);
    setLeft(null);
    setMsg("");
    setPhase("exam");
  }, []);

  const loadPast = useCallback(async () => {
    const { data } = await supabase
      .from("exam_attempts")
      .select("id, submitted_at, total_score, percentage, timed_out")
      .eq("status", "submitted")
      .order("started_at", { ascending: false })
      .limit(10);
    setPast((data ?? []) as Past[]);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        router.push("/");
        return;
      }
      const { data, error } = await supabase.rpc("jamb_status");
      if (error) {
        setMsg(error.message);
        setPhase("intro");
        return;
      }
      if (data) enter(data as Exam);
      else {
        await loadPast();
        setPhase("intro");
      }
    })();
  }, [router, enter, loadPast]);

  async function start() {
    setMsg("");
    setBusy(true);
    const { data, error } = await supabase.rpc("start_jamb");
    setBusy(false);
    if (error) {
      setMsg(error.message);
      return;
    }
    enter(data as Exam);
  }

  const finish = useCallback(async () => {
    if (!exam || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    const { data, error } = await supabase.rpc("submit_jamb", {
      p_id: exam.attempt_id,
      p_answers: answersRef.current,
    });
    setBusy(false);
    if (error) {
      setMsg("Could not submit. Check your internet connection and try again.");
      submitting.current = false;
      return;
    }
    setResult(data as Result);
    setExam(null);
    setPhase("result");
    loadPast();
  }, [exam, loadPast]);

  useEffect(() => {
    if (phase !== "exam" || !exam) return;
    const end = new Date(exam.ends_at).getTime();
    const tick = () => {
      const sec = Math.floor((end - (Date.now() + offset.current)) / 1000);
      setLeft(Math.max(0, sec));
      if (sec <= 0) finish();
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [phase, exam, finish]);

  useEffect(() => {
    if (phase !== "exam" || !exam) return;
    const t = setInterval(async () => {
      if (!dirty.current) return;
      dirty.current = false;
      const { error } = await supabase.rpc("save_jamb_answers", {
        p_id: exam.attempt_id,
        p_answers: answersRef.current,
      });
      if (error) dirty.current = true;
    }, 15000);
    return () => clearInterval(t);
  }, [phase, exam]);

  useEffect(() => {
    if (phase !== "exam") return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [phase]);

  function choose(q: Q, letter: string) {
    const next = { ...answersRef.current, [String(q.id)]: letter };
    answersRef.current = next;
    dirty.current = true;
    setAnswers(next);
  }

  function submit() {
    if (!exam) return;
    const un = exam.questions.filter((q) => !answers[String(q.id)]).length;
    const ask = un ? "You still have " + un + " unanswered questions. Submit now?" : "Submit your exam now?";
    if (window.confirm(ask)) finish();
  }

  const card = "rounded-3xl bg-white p-4 shadow-xl shadow-orange-900/10";
  const when = (s: string) =>
    new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  if (phase === "loading")
    return (
      <PageShell title="JAMB mode" subtitle="Timed practice exam">
        <div className={card + " text-sm text-gray-500"}>Loading...</div>
      </PageShell>
    );

  if (phase === "intro")
    return (
      <PageShell title="JAMB mode" subtitle="Timed practice exam">
        <div className={card + " space-y-3"}>
          <h2 className="font-semibold text-gray-900">Before you start</h2>
          <ul className="space-y-2 text-sm text-gray-700">
            <li>You will answer questions from your four JAMB subjects.</li>
            <li>You have 120 minutes. The clock keeps running even if you refresh or leave the page.</li>
            <li>When time is up, your exam is submitted and graded automatically.</li>
            <li>Each subject is scored out of 100, so your total is out of 400.</li>
          </ul>
          <button
            onClick={start}
            disabled={busy}
            className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3.5 font-semibold text-white shadow-lg shadow-orange-500/30 disabled:opacity-60"
          >
            {busy ? "Preparing your exam..." : "Start JAMB mode"}
          </button>
          {msg && <p className="text-sm text-red-600">{msg}</p>}
        </div>
        <div className={card}>
          <h2 className="mb-2 font-semibold text-gray-900">Your past attempts</h2>
          {past.length === 0 ? (
            <p className="text-sm text-gray-500">No attempt yet.</p>
          ) : (
            <div className="divide-y divide-orange-50 text-sm">
              {past.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2.5">
                  <span className="text-gray-700">
                    {when(p.submitted_at)}
                    {p.timed_out ? " · time up" : ""}
                  </span>
                  <span className="font-semibold text-orange-600">
                    {p.total_score}/400 · {p.percentage}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </PageShell>
    );

  if (phase === "result" && result) {
    const asked = result.results.reduce((a, r) => a + r.asked, 0);
    return (
      <PageShell title="Your result" subtitle="JAMB mode">
        <div className={card + " text-center"}>
          {result.timed_out && <p className="mb-2 text-sm font-medium text-red-600">Time was up, so your exam was submitted automatically.</p>}
          <p className="text-sm text-gray-500">Total score</p>
          <p className="my-1 text-5xl font-bold text-orange-600">{result.total}/400</p>
          <p className="text-lg font-semibold text-gray-900">{result.percentage}%</p>
        </div>
        {result.results.map((r) => (
          <div key={r.subject} className={card}>
            <div className="mb-2 flex items-center justify-between">
              <p className="font-semibold text-gray-900">{r.subject}</p>
              <p className="font-bold text-orange-600">{r.score}/100</p>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-orange-100">
              <div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-red-500" style={{ width: r.score + "%" }} />
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
              <div><p className="text-base font-semibold text-gray-900">{r.asked}</p><p className="text-gray-500">asked</p></div>
              <div><p className="text-base font-semibold text-green-700">{r.correct}</p><p className="text-gray-500">correct</p></div>
              <div><p className="text-base font-semibold text-red-600">{r.wrong}</p><p className="text-gray-500">wrong</p></div>
              <div><p className="text-base font-semibold text-gray-600">{r.skipped}</p><p className="text-gray-500">skipped</p></div>
            </div>
          </div>
        ))}
        <p className="px-1 text-xs text-gray-500">
          This exam had {asked} questions. Real JAMB papers have 60 in English and 40 in each other subject, so scores out of 100 are worked out from the questions asked.
        </p>
        <button
          onClick={() => setPhase("intro")}
          className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold text-white"
        >
          Back to JAMB mode
        </button>
      </PageShell>
    );
  }

  if (phase === "exam" && exam && exam.questions.length > 0) {
    const q = exam.questions[idx];
    const inSub = exam.questions.map((x, i) => ({ x, i })).filter((o) => o.x.subject === q.subject);
    const pos = inSub.findIndex((o) => o.i === idx);
    const answered = Object.keys(answers).length;
    const low = left !== null && left < 600;
    const chosen = answers[String(q.id)];
    return (
      <main className="min-h-screen bg-orange-50/60 pb-10 text-gray-900">
        <div className="sticky top-0 z-10 bg-gradient-to-br from-orange-500 to-red-600 px-4 pb-3 pt-4 text-white shadow-lg">
          <div className="mx-auto max-w-xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-white/80">JAMB mode</p>
                <p className="text-sm font-medium">
                  {answered} of {exam.questions.length} answered
                </p>
              </div>
              <div className={"rounded-2xl px-4 py-2 text-lg font-bold tabular-nums " + (low ? "animate-pulse bg-white text-red-600" : "bg-white/20")}>
                {left === null ? "-:--:--" : fmt(left)}
              </div>
            </div>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {exam.subjects.map((s) => {
                const first = exam.questions.findIndex((x) => x.subject === s);
                if (first < 0) return null;
                return (
                  <button
                    key={s}
                    onClick={() => setIdx(first)}
                    className={"shrink-0 rounded-full px-4 py-1.5 text-xs " + (s === q.subject ? "bg-white font-semibold text-orange-700" : "bg-white/20")}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mx-auto mt-4 max-w-xl space-y-4 px-4">
          <div className="flex flex-wrap gap-2">
            {inSub.map((o, n) => (
              <button
                key={o.x.id}
                onClick={() => setIdx(o.i)}
                className={
                  "h-9 w-9 rounded-xl text-xs font-medium " +
                  (o.i === idx
                    ? "bg-orange-500 text-white"
                    : answers[String(o.x.id)]
                    ? "bg-green-100 text-green-700"
                    : "border border-orange-100 bg-white text-gray-600")
                }
              >
                {n + 1}
              </button>
            ))}
          </div>

          <div className={card}>
            <p className="mb-3 text-xs text-gray-500">
              {q.subject} · Question {pos + 1} of {inSub.length}
            </p>
            {q.image_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={q.image_url} alt="Question" className="mb-3 max-h-64 w-full rounded-2xl object-contain" />
            )}
            <p className="mb-4 font-medium text-gray-900">{q.question}</p>
            <div className="space-y-2">
              {q.options.map((o, n) => (
                <button
                  key={n}
                  onClick={() => choose(q, LETTERS[n])}
                  className={
                    "flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left text-sm " +
                    (chosen === LETTERS[n]
                      ? "border-orange-500 bg-orange-50 text-gray-900"
                      : "border-orange-100 bg-white text-gray-800")
                  }
                >
                  <span className="font-semibold">{LETTERS[n]}.</span>
                  <span>{o}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex gap-3">
              <button
                disabled={idx === 0}
                onClick={() => setIdx(idx - 1)}
                className="flex-1 rounded-2xl border border-orange-200 py-3 text-sm font-medium text-orange-700 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={idx === exam.questions.length - 1}
                onClick={() => setIdx(idx + 1)}
                className="flex-1 rounded-2xl bg-orange-500 py-3 text-sm font-medium text-white disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>

          <button
            onClick={submit}
            disabled={busy}
            className="w-full rounded-2xl bg-red-700 py-3.5 font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Submitting..." : "Submit exam"}
          </button>
          {msg && <p className="text-sm text-red-600">{msg}</p>}
        </div>
      </main>
    );
  }

  return (
    <PageShell title="JAMB mode" subtitle="Timed practice exam">
      <div className={card + " text-sm text-gray-500"}>Something went wrong. Please go back and try again.</div>
    </PageShell>
  );
}