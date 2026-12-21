"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { Icon, ICONS } from "../../lib/icons";
import { useUnread } from "../../lib/useUnread";
import TodayClasses from "../../components/TodayClasses";
import TodayActivities from "../../components/TodayActivities";

type Profile = {
  id: string;
  full_name: string;
  department: string;
  role: string;
  subjects: string[] | null;
  profile_complete: boolean | null;
  avatar_url: string | null;
  access_until: string | null;
};
type Q = { id: number; subject: string; question: string; options: string[]; answer: number };
type Score = { subject: string; week: number; score: number; total: number };
type Mode = { type: "daily" | "weekly"; subject: string };
type Tile = { label: string; sub: string; icon: string; tone: string; go?: () => void; soon?: boolean; badge?: number };

const SUBJECTS: Record<string, string[]> = {
  Science: ["English", "Biology"],
  Art: ["English", "Literature"],
  Commercial: ["English", "Economics"],
};
const GRADIENTS = [
  "from-orange-500 to-red-600",
  "from-amber-500 to-orange-600",
  "from-orange-600 to-rose-600",
  "from-yellow-500 to-orange-600",
];
const today = () => new Date().toISOString().slice(0, 10);
const weekNo = () => Math.floor(Date.now() / 604800000);

function Ring({ pct }: { pct: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-20 w-20 shrink-0">
      <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="8" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          stroke="#fb923c"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-lg font-semibold text-white">{pct}%</span>
    </div>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const unread = useUnread();
  const [p, setP] = useState<Profile | null>(null);
  const [err, setErr] = useState("");
  const [qs, setQs] = useState<Q[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [days, setDays] = useState(0);
  const [scores, setScores] = useState<Score[]>([]);
  const [mode, setMode] = useState<Mode | null>(null);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [result, setResult] = useState("");
  const [locked, setLocked] = useState(false);
  const [menu, setMenu] = useState(false);
  const [jamb, setJamb] = useState<number | null>(null);
  const subjectsRef = useRef<HTMLDivElement>(null);
  const scoresRef = useRef<HTMLDivElement>(null);
  const classesRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (uid: string) => {
    const q = await supabase.from("questions").select("*").order("id");
    const t = await supabase.from("task_completions").select("subject, task_date").eq("student_id", uid);
    const s = await supabase
      .from("scores")
      .select("subject, week, score, total")
      .eq("student_id", uid)
      .order("created_at");
    if (q.error) setErr(q.error.message);
    else setQs(q.data as Q[]);
    const rows = (t.data ?? []) as { subject: string; task_date: string }[];
    setDone(rows.filter((r) => r.task_date === today()).map((r) => r.subject));
    setDays(new Set(rows.map((r) => r.task_date)).size);
    const c: Record<string, number> = {};
    rows.forEach((r) => {
      c[r.subject] = (c[r.subject] ?? 0) + 1;
    });
    setCounts(c);
    setScores((s.data ?? []) as Score[]);
  }, []);

  useEffect(() => {
    setJamb(Math.max(0, Math.ceil((new Date("2027-03-15").getTime() - Date.now()) / 86400000)));
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        router.push("/");
        return;
      }
      const { data, error } = await supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle();
      if (error) setErr(error.message);
      else if (!data) setErr("No profile found for this account. Please sign up again with your access code.");
      else if (data.role !== "admin" && (!data.access_until || data.access_until < today())) {
        await supabase.auth.signOut();
        router.push("/?expired=1");
      } else if (!data.profile_complete) router.push("/setup");
      else {
        setP(data as Profile);
        load(u.user.id);
      }
    })();
  }, [router, load]);

  async function logout() {
    await supabase.auth.signOut();
    router.push("/");
  }

  function open(m: Mode) {
    setMode(m);
    setPicked({});
    setResult("");
    setLocked(false);
  }

  const pool = (subject: string) => qs.filter((q) => q.subject === subject);
  const dailyQ = (subject: string) => {
    const list = pool(subject);
    return list.length ? list[Math.floor(Date.now() / 86400000) % list.length] : null;
  };
  const weeklyScore = (subject: string) => scores.find((s) => s.subject === subject && s.week === weekNo());

  async function answerDaily(subject: string, q: Q, i: number) {
    if (locked || !p) return;
    setPicked({ 0: i });
    setLocked(true);
    setResult(i === q.answer ? "Correct! Well done." : "Not quite. The right answer is " + q.options[q.answer] + ".");
    await supabase.from("task_completions").insert({ student_id: p.id, subject });
    load(p.id);
  }

  async function submitWeekly(subject: string) {
    if (!p) return;
    const list = pool(subject);
    if (Object.keys(picked).length < list.length) {
      setResult("Answer all the questions first.");
      return;
    }
    const score = list.reduce((a, q, i) => a + (picked[i] === q.answer ? 1 : 0), 0);
    const { error } = await supabase
      .from("scores")
      .insert({ student_id: p.id, subject, week: weekNo(), score, total: list.length });
    if (error) {
      setResult("Could not save your score. Please try again.");
      return;
    }
    setLocked(true);
    setResult("You scored " + score + " out of " + list.length + ".");
    load(p.id);
  }

  function optClass(chosen: boolean, right: boolean) {
    const base = "block w-full rounded-2xl border px-4 py-3 text-left text-sm transition ";
    if (locked && right) return base + "border-green-600 bg-green-50 text-green-800";
    if (locked && chosen) return base + "border-red-600 bg-red-50 text-red-700";
    if (chosen) return base + "border-orange-500 bg-orange-50 text-gray-900";
    return base + "border-orange-100 bg-white text-gray-800";
  }

  const goTo = (r: React.RefObject<HTMLDivElement | null>) => r.current?.scrollIntoView({ behavior: "smooth" });

  if (err)
    return (
      <main className="p-6 text-gray-900">
        <p className="text-red-600">{err}</p>
        <button onClick={logout} className="mt-4 rounded-full bg-red-700 px-6 py-2 text-sm text-white">
          Back to start
        </button>
      </main>
    );
  if (!p) return <p className="p-6 text-gray-700">Loading...</p>;

  if (mode) {
    const list = mode.type === "daily" ? ([dailyQ(mode.subject)].filter(Boolean) as Q[]) : pool(mode.subject);
    return (
      <main className="min-h-screen bg-orange-50/60 pb-10 text-gray-900">
        <div className="rounded-b-[2rem] bg-gradient-to-br from-orange-500 to-red-600 px-5 pb-10 pt-8 text-white">
          <div className="mx-auto flex max-w-xl items-center justify-between">
            <div>
              <p className="text-sm text-white/80">{mode.type === "daily" ? "Today's task" : "Weekly test"}</p>
              <h1 className="text-xl font-semibold">{mode.subject}</h1>
            </div>
            <button onClick={() => setMode(null)} className="rounded-full bg-white/20 px-4 py-2 text-sm">
              Close
            </button>
          </div>
        </div>
        <div className="mx-auto -mt-5 max-w-xl px-5">
          <div className="space-y-6 rounded-3xl bg-white p-5 shadow-xl shadow-orange-900/10">
            {list.map((q, qi) => (
              <div key={q.id}>
                <p className="mb-3 font-medium text-gray-900">
                  {mode.type === "weekly" ? qi + 1 + ". " : ""}
                  {q.question}
                </p>
                <div className="space-y-2">
                  {q.options.map((o, oi) => (
                    <button
                      key={oi}
                      className={optClass(picked[qi] === oi, oi === q.answer)}
                      onClick={() => {
                        if (locked) return;
                        if (mode.type === "daily") answerDaily(mode.subject, q, oi);
                        else setPicked({ ...picked, [qi]: oi });
                      }}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {mode.type === "weekly" && !locked && (
              <button
                onClick={() => submitWeekly(mode.subject)}
                className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3.5 font-semibold text-white shadow-lg shadow-orange-500/30"
              >
                Submit test
              </button>
            )}
            {result && <p className="font-medium text-gray-900">{result}</p>}
          </div>
        </div>
      </main>
    );
  }

  const mine = p.subjects?.length ? p.subjects : SUBJECTS[p.department] ?? ["English"];
  const isAdmin = p.role === "admin";
  const doneToday = mine.filter((s) => done.includes(s)).length;
  const pct = Math.round((doneToday / mine.length) * 100);
  const next = mine.find((s) => !done.includes(s) && dailyQ(s));
  const accessLeft = p.access_until
    ? Math.max(0, Math.ceil((new Date(p.access_until).getTime() - Date.now()) / 86400000))
    : 0;
  const lowAccess = !isAdmin && accessLeft <= 5;

  const tiles: Tile[] = [
    { label: "Profile", sub: "View and edit", icon: ICONS.user, tone: "bg-orange-50 text-orange-600", go: () => router.push("/setup") },
    { label: "Timetable", sub: "Weekly classes", icon: ICONS.clock, tone: "bg-rose-50 text-rose-600", go: () => router.push("/timetable") },
    { label: "Live class", sub: "Join today's class", icon: ICONS.video, tone: "bg-red-50 text-red-600", go: () => goTo(classesRef) },
    { label: "Question bank", sub: "Practise", icon: ICONS.help, tone: "bg-amber-50 text-amber-600", go: () => router.push("/practice") },
      { label: "JAMB mode", sub: "Timed exam", icon: ICONS.shield, tone: "bg-orange-50 text-orange-700", go: () => router.push("/jamb") },    { label: "Notices", sub: "From your tutors", icon: ICONS.bell, tone: "bg-yellow-50 text-yellow-600", go: () => router.push("/notices"), badge: unread },
    { label: "Milestone", sub: "What I learnt", icon: ICONS.check, tone: "bg-rose-50 text-rose-600", go: () => router.push("/milestone") },
    { label: "Scores", sub: "Your results", icon: ICONS.chart, tone: "bg-amber-50 text-amber-600", go: () => goTo(scoresRef) },
    isAdmin
      ? { label: "Admin", sub: "Manage all", icon: ICONS.shield, tone: "bg-stone-100 text-stone-700", go: () => router.push("/admin") }
      : { label: "Log out", sub: "See you soon", icon: ICONS.logout, tone: "bg-stone-100 text-stone-700", go: logout },
  ];

  return (
    <main className="min-h-screen bg-orange-50/60 pb-28 text-gray-900">
      <header className="rounded-b-[2.5rem] bg-gradient-to-br from-orange-500 via-orange-600 to-red-600 px-5 pb-24 pt-8 text-white">
        <div className="relative mx-auto flex max-w-xl items-center justify-between">
          <div className="min-w-0">
            <p className="text-sm text-white/80">Have a great day ahead</p>
            <h1 className="truncate text-2xl font-semibold">Hello, {p.full_name}</h1>
            <p className="text-sm text-white/80">
              {p.department}
              {isAdmin ? " · admin" : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <button onClick={() => router.push("/notices")} className="relative rounded-full bg-white/20 p-3" aria-label="Notifications">
              <Icon d={ICONS.bell} className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[10px] font-bold text-red-600">
                  {unread}
                </span>
              )}
            </button>
            <button onClick={() => setMenu(!menu)} className="rounded-full border-2 border-white/60">
              {p.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.avatar_url} alt="Profile" className="h-14 w-14 rounded-full object-cover" />
              ) : (
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/20 text-xl font-semibold">
                  {p.full_name.charAt(0)}
                </span>
              )}
            </button>
          </div>
          {menu && (
            <div className="absolute right-0 top-20 z-20 w-44 overflow-hidden rounded-2xl bg-white text-sm text-gray-800 shadow-xl">
              <button onClick={() => router.push("/setup")} className="flex w-full items-center gap-2 px-4 py-3 hover:bg-orange-50">
                <Icon d={ICONS.user} className="h-4 w-4 text-orange-500" /> Edit profile
              </button>
              <button onClick={logout} className="flex w-full items-center gap-2 px-4 py-3 hover:bg-orange-50">
                <Icon d={ICONS.logout} className="h-4 w-4 text-orange-500" /> Log out
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="mx-auto -mt-16 max-w-xl space-y-6 px-5">
        <section className="rounded-3xl bg-gradient-to-br from-stone-900 to-stone-800 p-5 text-white shadow-xl shadow-orange-900/20">
          <div className="flex items-center gap-4">
            <Ring pct={pct} />
            <div>
              <p className="text-sm text-white/70">Today&apos;s progress</p>
              <p className="text-lg font-semibold">
                {doneToday} of {mine.length} tasks done
              </p>
            </div>
          </div>
          <button
            disabled={!next}
            onClick={() => next && open({ type: "daily", subject: next })}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold disabled:opacity-60"
          >
            {next ? "Continue learning" : "All tasks done today"}
            {next && <Icon d={ICONS.arrow} className="h-5 w-5" />}
          </button>
        </section>

        <section className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl bg-white p-3 shadow-sm shadow-orange-900/5">
            <p className="text-2xl font-bold text-orange-600">{jamb ?? "-"}</p>
            <p className="text-xs text-gray-500">days to JAMB</p>
          </div>
          <div className="rounded-2xl bg-white p-3 shadow-sm shadow-orange-900/5">
            <p className="text-2xl font-bold text-orange-600">{days}</p>
            <p className="text-xs text-gray-500">days practised</p>
          </div>
          <div className={"rounded-2xl p-3 shadow-sm shadow-orange-900/5 " + (lowAccess ? "bg-red-50 ring-1 ring-red-200" : "bg-white")}>
            <p className={"text-2xl font-bold " + (lowAccess ? "text-red-600" : "text-orange-600")}>
              {isAdmin ? "∞" : accessLeft}
            </p>
            <p className="text-xs text-gray-500">{isAdmin ? "admin access" : "days of access"}</p>
          </div>
        </section>

                <div ref={classesRef}>
          <TodayClasses />
        </div>

        <TodayActivities />

        <section>
          <h2 className="mb-3 text-lg font-semibold">Quick access</h2>
          <div className="grid grid-cols-3 gap-3">
            {tiles.map((t) => (
              <button
                key={t.label}
                disabled={!t.go}
                onClick={t.go}
                className="relative rounded-2xl bg-white p-3 text-left shadow-sm shadow-orange-900/5 transition active:scale-95"
              >
                {t.soon && (
                  <span className="absolute right-2 top-2 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-medium text-orange-700">
                    Soon
                  </span>
                )}
                {!!t.badge && (
                  <span className="absolute right-2 top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                    {t.badge}
                  </span>
                )}
                <span className={"mb-2 flex h-10 w-10 items-center justify-center rounded-full " + t.tone}>
                  <Icon d={t.icon} className="h-5 w-5" />
                </span>
                <p className="text-sm font-medium text-gray-900">{t.label}</p>
                <p className="text-[11px] text-gray-500">{t.sub}</p>
              </button>
            ))}
          </div>
        </section>

        <section ref={subjectsRef}>
          <h2 className="mb-3 text-lg font-semibold">My subjects</h2>
          <div className="space-y-3">
            {mine.map((s, i) => {
              const ws = weeklyScore(s);
              return (
                <div key={s} className={"rounded-3xl bg-gradient-to-br p-4 text-white shadow-lg shadow-orange-900/15 " + GRADIENTS[i % GRADIENTS.length]}>
                  <div className="flex items-center justify-between">
                    <p className="text-xl font-semibold">{s}</p>
                    <p className="text-xs text-white/80">{counts[s] ?? 0} tasks done</p>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      disabled={done.includes(s) || !dailyQ(s)}
                      onClick={() => open({ type: "daily", subject: s })}
                      className="rounded-full bg-white px-5 py-2 text-sm font-medium text-orange-700 disabled:opacity-60"
                    >
                      {done.includes(s) ? "Today's task done" : !dailyQ(s) ? "Coming soon" : "Today's task"}
                    </button>
                    <button
                      disabled={!!ws || !pool(s).length}
                      onClick={() => open({ type: "weekly", subject: s })}
                      className="rounded-full border border-white/70 px-5 py-2 text-sm text-white disabled:opacity-60"
                    >
                      {ws ? "Weekly test: " + ws.score + "/" + ws.total : "Weekly test"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section ref={scoresRef}>
          <h2 className="mb-3 text-lg font-semibold">Your scores</h2>
          <div className="rounded-3xl bg-white p-4 shadow-sm shadow-orange-900/5">
            {scores.length === 0 ? (
              <p className="text-sm text-gray-500">No test taken yet. Your results will show here.</p>
            ) : (
              <div className="divide-y divide-orange-50 text-sm">
                {scores.map((s, i) => {
                  const good = s.score / s.total >= 0.5;
                  return (
                    <div key={i} className="flex items-center justify-between py-2.5">
                      <span className="text-gray-800">{s.subject}</span>
                      <span
                        className={
                          "rounded-full px-3 py-1 text-xs font-semibold " +
                          (good ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600")
                        }
                      >
                        {s.score}/{s.total}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-orange-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-xl justify-around py-2 text-[11px] text-gray-500">
          {[
            { l: "Home", i: ICONS.home, f: () => window.scrollTo({ top: 0, behavior: "smooth" }), on: true },
            { l: "Subjects", i: ICONS.book, f: () => goTo(subjectsRef) },
            { l: "Scores", i: ICONS.chart, f: () => goTo(scoresRef) },
            { l: "Profile", i: ICONS.user, f: () => router.push("/setup") },
          ].map((n) => (
            <button key={n.l} onClick={n.f} className={"flex flex-col items-center gap-0.5 px-4 " + (n.on ? "text-orange-600" : "")}>
              <Icon d={n.i} className="h-6 w-6" />
              {n.l}
            </button>
          ))}
        </div>
      </nav>
    </main>
  );
}