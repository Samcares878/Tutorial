"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import PageShell from "../../../components/PageShell";

type N = { id: number; title: string; message: string; audience: string; created_at: string };

const AUDIENCES: [string, string][] = [
  ["all", "Everyone"],
  ["Science", "Science students"],
  ["Art", "Art students"],
  ["Commercial", "Commercial students"],
];

export default function AdminNotices() {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  const [list, setList] = useState<N[]>([]);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState("all");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(50);
    if (error) setMsg(error.message);
    else setList(data as N[]);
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

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const { error } = await supabase
      .from("notifications")
      .insert({ title: title.trim(), message: message.trim(), audience });
    if (error) setMsg(error.message);
    else {
      setTitle("");
      setMessage("");
      setMsg("Sent. Students will see it on their dashboard.");
      load();
    }
  }

  async function remove(id: number) {
    await supabase.from("notifications").delete().eq("id", id);
    load();
  }

  if (!ok) return <p className="p-6 text-gray-700">Loading...</p>;

  const card = "rounded-3xl bg-white p-4 shadow-xl shadow-orange-900/10";
  const input =
    "w-full rounded-2xl border border-orange-100 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-orange-400";
  const label = (a: string) => AUDIENCES.find((x) => x[0] === a)?.[1] ?? a;

  return (
    <PageShell title="Send notification" subtitle="Message your students">
      <form onSubmit={send} className={card + " space-y-2"}>
        <select className={input} value={audience} onChange={(e) => setAudience(e.target.value)}>
          {AUDIENCES.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <input className={input} placeholder="Title, e.g. Class moved to 4pm" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <textarea className={input} rows={5} placeholder="Write your message" value={message} onChange={(e) => setMessage(e.target.value)} required />
        <button className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold text-white">
          Send notification
        </button>
        {msg && <p className="text-sm text-gray-800">{msg}</p>}
      </form>

      <div className={card}>
        <h2 className="mb-2 font-semibold text-gray-900">Sent ({list.length})</h2>
        <div className="divide-y divide-orange-50">
          {list.map((n) => (
            <div key={n.id} className="py-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-gray-900">{n.title}</p>
                <button onClick={() => remove(n.id)} className="shrink-0 text-xs text-red-600 underline">delete</button>
              </div>
              <p className="mt-1 text-sm text-gray-700">{n.message}</p>
              <p className="mt-1 text-[11px] text-gray-400">
                {label(n.audience)} · {new Date(n.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
          ))}
          {list.length === 0 && <p className="text-sm text-gray-500">Nothing sent yet.</p>}
        </div>
      </div>
    </PageShell>
  );
}