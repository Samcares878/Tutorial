"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { Icon, ICONS } from "../lib/icons";

type Mode = "login" | "register" | "renew";

function Field({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-3 rounded-2xl border border-white bg-white/70 px-4 py-3.5 shadow-[0_6px_18px_rgba(234,88,12,0.10)] backdrop-blur focus-within:border-orange-400 focus-within:ring-2 focus-within:ring-orange-200">
      <Icon d={icon} className="h-5 w-5 shrink-0 text-orange-500" />
      {children}
    </label>
  );
}

export default function Home() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [f, setF] = useState({ code: "", name: "", department: "Science", email: "", password: "" });
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [days, setDays] = useState<number | null>(null);
  const set = (k: string, v: string) => setF((o) => ({ ...o, [k]: v }));

  useEffect(() => {
    const diff = new Date("2027-03-15").getTime() - Date.now();
    setDays(Math.max(0, Math.ceil(diff / 86400000)));
    if (window.location.search.includes("expired=1")) {
      setMode("renew");
      setMsg("Your access has expired. Enter your new monthly code to continue.");
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setBusy(true);

    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email: f.email, password: f.password });
      if (error) setMsg(error.message);
      else router.push("/dashboard");
      setBusy(false);
      return;
    }

    if (mode === "renew") {
      const { error } = await supabase.auth.signInWithPassword({ email: f.email, password: f.password });
      if (error) {
        setMsg(error.message);
        setBusy(false);
        return;
      }
      const { error: e2 } = await supabase.rpc("redeem_code", { p_code: f.code.trim() });
      if (e2) setMsg(e2.message);
      else router.push("/dashboard");
      setBusy(false);
      return;
    }

    const { error: e1 } = await supabase.auth.signUp({ email: f.email, password: f.password });
    if (e1 && !e1.message.toLowerCase().includes("already")) {
      setMsg(e1.message);
      setBusy(false);
      return;
    }
    const { error: e3 } = await supabase.auth.signInWithPassword({ email: f.email, password: f.password });
    if (e3) {
      setMsg("This email already has an account with a different password. Use the login tab.");
      setBusy(false);
      return;
    }
    const { error: e2 } = await supabase.rpc("register_student", {
      p_code: f.code.trim(),
      p_name: f.name.trim(),
      p_department: f.department,
    });
    if (e2) setMsg(e2.message);
    else router.push("/dashboard");
    setBusy(false);
  }

  const input = "min-w-0 flex-1 bg-transparent text-gray-900 placeholder-gray-400 outline-none";
  const tab = (on: boolean) =>
    "flex-1 rounded-xl py-2 text-sm transition " + (on ? "bg-white font-medium text-orange-600 shadow" : "text-gray-500");
  const titles = {
    login: ["Welcome back", "Sign in to continue"],
    register: ["Create account", "Join with your access code"],
    renew: ["Renew access", "Enter your new monthly code"],
  };
  const labels = { login: "Log in", register: "Register", renew: "Renew access" };

  return (
    <main className="relative min-h-screen overflow-hidden bg-gradient-to-br from-orange-50 via-white to-orange-100 px-5 py-10 text-gray-900">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full border border-white/70 bg-gradient-to-br from-orange-300/60 to-orange-500/20" />
      <div className="pointer-events-none absolute -right-16 top-1/3 h-40 w-40 rounded-full border border-white/70 bg-gradient-to-br from-orange-200/70 to-orange-400/30" />
      <div className="pointer-events-none absolute -bottom-28 -right-20 h-80 w-80 rounded-full border border-white/70 bg-gradient-to-tl from-orange-400/40 to-orange-100/40" />

      <div className="relative mx-auto max-w-md">
        {days !== null && (
          <div className="mx-auto mb-6 flex w-fit items-center gap-2 rounded-full border border-white bg-white/70 px-4 py-2 text-sm shadow backdrop-blur">
            <span className="h-2 w-2 rounded-full bg-orange-500" />
            <span className="font-semibold text-orange-600">{days}</span>
            <span className="text-gray-600">days remaining to JAMB</span>
          </div>
        )}

        <div className="mx-auto mb-5 flex h-24 w-24 items-center justify-center rounded-[1.75rem] border border-white bg-white/70 shadow-[0_14px_34px_rgba(234,88,12,0.25)] backdrop-blur">
          <svg viewBox="0 0 64 64" className="h-14 w-14">
            <defs>
              <linearGradient id="cap" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#fdba74" />
                <stop offset="1" stopColor="#ea580c" />
              </linearGradient>
            </defs>
            <path d="M32 12 L58 25 L32 38 L6 25 Z" fill="url(#cap)" />
            <path d="M16 33 v11 c0 4 7 8 16 8 s16-4 16-8 V33 l-16 8 z" fill="#c2410c" opacity="0.9" />
            <path d="M56 27 v14" stroke="#ea580c" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </div>

        <h1 className="text-center text-3xl font-bold text-gray-900">{titles[mode][0]}</h1>
        <p className="mb-6 mt-1 text-center text-sm tracking-widest text-gray-500">{titles[mode][1]}</p>

        <div className="mb-4 flex gap-1 rounded-2xl bg-orange-100/70 p-1">
          <button type="button" className={tab(mode === "login")} onClick={() => setMode("login")}>Login</button>
          <button type="button" className={tab(mode === "register")} onClick={() => setMode("register")}>Sign up</button>
          <button type="button" className={tab(mode === "renew")} onClick={() => setMode("renew")}>Renew</button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          {mode !== "login" && (
            <Field icon={ICONS.key}>
              <input className={input} placeholder="Access code e.g. OLOLA-1234" value={f.code} onChange={(e) => set("code", e.target.value)} required />
            </Field>
          )}
          {mode === "register" && (
            <>
              <Field icon={ICONS.user}>
                <input className={input} placeholder="Full name" value={f.name} onChange={(e) => set("name", e.target.value)} required />
              </Field>
              <Field icon={ICONS.book}>
                <select className={input} value={f.department} onChange={(e) => set("department", e.target.value)}>
                  <option>Science</option>
                  <option>Art</option>
                  <option>Commercial</option>
                </select>
              </Field>
            </>
          )}
          <Field icon={ICONS.mail}>
            <input className={input} type="email" placeholder="Email" value={f.email} onChange={(e) => set("email", e.target.value)} required />
          </Field>
          <Field icon={ICONS.lock}>
            <input className={input} type={show ? "text" : "password"} placeholder="Password" value={f.password} onChange={(e) => set("password", e.target.value)} required minLength={6} />
            <button type="button" onClick={() => setShow(!show)} className="text-gray-400" aria-label="Show or hide password">
              <Icon d={show ? ICONS.eyeOff : ICONS.eye} className="h-5 w-5" />
            </button>
          </Field>

          {mode === "register" && (
            <label className="flex items-center gap-2 px-1 pt-1 text-xs text-gray-600">
              <input type="checkbox" required className="h-4 w-4 accent-orange-600" />
              I have accepted the terms and conditions
            </label>
          )}

          <button
            disabled={busy}
            className="relative mt-2 flex w-full items-center justify-center rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-4 font-semibold text-white shadow-lg shadow-orange-500/30 disabled:opacity-60"
          >
            {busy ? "Please wait..." : labels[mode]}
            <span className="absolute right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/25">
              <Icon d={ICONS.arrow} className="h-5 w-5" />
            </span>
          </button>
          {msg && <p className="px-1 text-sm text-red-600">{msg}</p>}
        </form>

        <p className="mt-8 text-center text-xs tracking-[0.3em] text-gray-400">LEARN · PRACTISE · PASS JAMB</p>
      </div>
    </main>
  );
}