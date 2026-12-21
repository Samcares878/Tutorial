"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import PageShell from "../../components/PageShell";

type Row = { entry_date: string; what_i_learnt: string };

export default function Milestone() {
  const router = useRouter();
  const [uid, setUid] = useState("");
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [msg, setMsg] = useState("");

  const load = useCallback(async (id: string) => {
    const { data } = await supabase
      .from("milestones")
      .select("entry_date, what_i_learnt")
      .eq("student_id", id)
      .order("entry_date", { ascending: false })
      .limit(14);
    setRows((data ?? []) as Row[]);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        router.push("/");
        return;
      }
      setUid(u.user.id);
      const today = new Date().toISOString().slice(0, 10);
      const { data } = await supabase
        .from("milestones")
        .select("what_i_learnt")
        .eq("student_id", u.user.id)
        .eq("entry_date", today)
        .maybeSingle();
      if (data) setText(data.what_i_learnt);
      load(u.user.id);
    })();
  }, [router, load]);

  async function save() {
    setMsg("");
    if (!text.trim()) {
      setMsg("Write what you learnt today first.");
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const { error } = await supabase
      .from("milestones")
      .upsert({ student_id: uid, entry_date: today, what_i_learnt: text.trim() }, { onConflict: "student_id,entry_date" });
    if (error) setMsg("Could not save. Please try again.");
    else {
      setMsg("Saved. Well done!");
      load(uid);
    }
  }

  return (
    <PageShell title="Daily milestone" subtitle="What did you learn today?">
      <div className="rounded-3xl bg-white p-4 shadow-xl shadow-orange-900/10">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={5}
          placeholder="Topics I covered, and what I understood or found hard..."
          className="w-full rounded-2xl border border-orange-100 bg-white p-3 text-sm text-gray-900 outline-none focus:border-orange-400"
        />
        <button
          onClick={save}
          className="mt-3 w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 font-semibold text-white"
        >
          Save today&apos;s milestone
        </button>
        {msg && <p className="mt-2 text-sm text-gray-700">{msg}</p>}
      </div>

      <div className="rounded-3xl bg-white p-4 shadow-sm shadow-orange-900/5">
        <h2 className="mb-2 font-semibold text-gray-900">Recent entries</h2>
        {rows.length === 0 ? (
          <p className="text-sm text-gray-500">Nothing yet. Write your first one above.</p>
        ) : (
          <div className="divide-y divide-orange-50">
            {rows.map((r) => (
              <div key={r.entry_date} className="py-3">
                <p className="text-xs font-medium text-orange-600">{r.entry_date}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">{r.what_i_learnt}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </PageShell>
  );
}