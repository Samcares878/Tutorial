"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import PageShell from "../../components/PageShell";

type N = { id: number; title: string; message: string; audience: string; created_at: string };

export default function Notices() {
  const router = useRouter();
  const [list, setList] = useState<N[] | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        router.push("/");
        return;
      }
      const uid = u.user.id;
      const n = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(50);
      if (n.error) {
        setErr(n.error.message);
        setList([]);
        return;
      }
      const r = await supabase.from("notification_reads").select("notification_id").eq("student_id", uid);
      const seen = new Set((r.data ?? []).map((x) => x.notification_id as number));
      const rows = (n.data ?? []) as N[];
      const unseen = rows.filter((x) => !seen.has(x.id));
      setList(rows);
      setFresh(new Set(unseen.map((x) => x.id)));
      if (unseen.length) {
        await supabase
          .from("notification_reads")
          .upsert(
            unseen.map((x) => ({ notification_id: x.id, student_id: uid })),
            { onConflict: "notification_id,student_id", ignoreDuplicates: true }
          );
      }
    })();
  }, [router]);

  const when = (s: string) =>
    new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <PageShell title="Notifications" subtitle="Messages from your tutors">
      {err && <p className="text-sm text-red-600">{err}</p>}
      {list === null && <div className="rounded-3xl bg-white p-4 text-sm text-gray-500 shadow-xl">Loading...</div>}
      {list !== null && list.length === 0 && !err && (
        <div className="rounded-3xl bg-white p-4 text-sm text-gray-500 shadow-xl">No notifications yet.</div>
      )}
      {list?.map((n) => (
        <div
          key={n.id}
          className={"rounded-3xl bg-white p-4 shadow-sm shadow-orange-900/5 " + (fresh.has(n.id) ? "border-l-4 border-orange-500" : "")}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold text-gray-900">{n.title}</p>
            {fresh.has(n.id) && (
              <span className="shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-700">New</span>
            )}
          </div>
          <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">{n.message}</p>
          <p className="mt-2 text-[11px] text-gray-400">{when(n.created_at)}</p>
        </div>
      ))}
    </PageShell>
  );
}