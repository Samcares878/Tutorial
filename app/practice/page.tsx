"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import PageShell from "../../components/PageShell";

type BQ = {
  id: number;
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
type Phase = "setup" | "quiz" | "done";

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function Practice() {
  const router = useRouter();
  const [subs, setSubs] = useState<string[]>([]);
  const [subject, setSubject] = useState("");
  const [topics, setTopics] = useState<string[]>([]);
  const [topic, setTopic] = useState("All");
  const [count, setCount] = useState(10);
  const [phase, setPhase] = useState<Phase>("setup");
  const [list, setList] = useState<BQ[]>([]);
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        router.push("/");
        return;
      }
      const { data } = await supabase.from("profiles").select("subjects").eq("id", u.user.id).maybeSingle();
      const s = (data?.subjects as string[] | null)?.length ? (data?.subjects as string[]) : ["English"];
      setSubs(s);
      setSubject(s[0]);
    })();
  }, [router]);

  useEffect(() => {
    if (!subject) return;
    (async () => {
      const { data } = await supabase.from("question_bank").select("topic").eq("subject", subject).limit(1000);
      const t = Array.from(new Set((data ?? []).map((r) => r.topic as string))).sort();
      setTopics(t);
      setTopic("All");
    })();
  }, [subject]);

  async function start() {
    setMsg("");
    setBusy(true);
    let q = supabase.from("question_bank").select("*").eq("subject", subject).limit(1000);
    if (topic !== "All") q = q.eq("topic", topic);
    const { data, error } = await q;
    setBusy(false);
    if (error) {
      setMsg("Could not load questions. Please try again.");
      return;
    }
    if (!data || data.length === 0) {
      setMsg("No questions for this choice yet. Please check back soon.");
      return;
    }
    setList(shuffle(data as BQ[]).slice(0, count));
    setI(0);
    setPick(null);
    setScore(0);
    setPhase("quiz");
  }

  const cur = list[i];
  const opts = cur ? [cur.option_a, cur.option_b, cur.option_c, cur.option_d] : [];
  const right = cur ? "ABCD".indexOf(cur.correct_answer) : -1;

  function choose(n: number) {
    if (pick !== null) return;
    setPick(n);
    if (n === right) setScore((s) => s + 1);
  }

  function next() {
    if (i + 1 >= list.length) setPhase("done");
    else {
      setI(i + 1);
      setPick(null);
    }
  }

  const card = "rounded-3xl bg-white p-4 shadow-xl shadow-orange-900/10";
  const field =
    "w-full rounded-2xl border border-orange-100 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-orange-400";
  const optClass = (n: number) => {
    const base = "flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left text-sm ";
    if (pick !== null && n === right) return base + "border-green-600 bg-green-50 text-green-800";
    if (pick === n) return base + "border-red-600 bg-red-50 text-red-700";
    return base + "border-orange-100 bg-white text-gray-800";
  };

  return (
    <PageShell title="Question bank" subtitle="Practise for JAMB">
      {phase === "setup" && (
        <div className={card + " space-y-3"}>
          <label className="block text-sm text-gray-700">
            Subject
            <select className={field + " mt-1"} value={subject} onChange={(e) => setSubject(e.target.value)}>
              {subs.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-700">
            Topic
            <select className={field + " mt-1"} value={topic} onChange={(e) => setTopic(e.target.value)}>
              <option>All</option>
              {topics.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-700">
            Number of questions
            <select className={field + " mt-1"} value={count} onChange={(e) => setCount(Number(e.target.value))}>
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={40}>40</option>
            </select>
          </label>
          <button
            onClick={start}
            disabled={busy || !subject}
            className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Loading..." : "Start practice"}
          </button>
          {msg && <p className="text-sm text-red-600">{msg}</p>}
        </div>
      )}

      {phase === "quiz" && cur && (
        <div className={card}>
          <div className="mb-3 flex justify-between text-xs text-gray-500">
            <span>
              Question {i + 1} of {list.length}
            </span>
            <span>{cur.topic}</span>
          </div>
                    {cur.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cur.image_url} alt="Question" className="mb-3 max-h-64 w-full rounded-2xl object-contain" />
          )}
          <p className="mb-4 font-medium text-gray-900">{cur.question}</p>
          <div className="space-y-2">
            {opts.map((o, n) => (
              <button key={n} onClick={() => choose(n)} className={optClass(n)}>
                <span className="font-semibold">{"ABCD"[n]}.</span>
                <span>{o}</span>
              </button>
            ))}
          </div>
          {pick !== null && (
            <div className="mt-4">
              <p className={"text-sm font-medium " + (pick === right ? "text-green-700" : "text-red-600")}>
                {pick === right ? "Correct!" : "The answer is " + cur.correct_answer + "."}
              </p>
              {cur.explanation && <p className="mt-1 text-sm text-gray-700">{cur.explanation}</p>}
              <button
                onClick={next}
                className="mt-3 w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold text-white"
              >
                {i + 1 >= list.length ? "See my score" : "Next question"}
              </button>
            </div>
          )}
        </div>
      )}

      {phase === "done" && (
        <div className={card + " text-center"}>
          <p className="text-sm text-gray-500">Your score</p>
          <p className="my-2 text-5xl font-bold text-orange-600">
            {score}/{list.length}
          </p>
          <p className="text-sm text-gray-700">
            {score / list.length >= 0.7
              ? "Excellent work. Keep it up!"
              : score / list.length >= 0.5
              ? "Good effort. Practise this topic again to improve."
              : "Keep practising. Every round makes you stronger."}
          </p>
          <button
            onClick={() => setPhase("setup")}
            className="mt-4 w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold text-white"
          >
            Practise again
          </button>
        </div>
      )}
    </PageShell>
  );
}