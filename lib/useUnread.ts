"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";

export function useUnread() {
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const n = await supabase.from("notifications").select("id");
    const r = await supabase.from("notification_reads").select("notification_id").eq("student_id", u.user.id);
    if (n.error || r.error) return;
    const seen = new Set((r.data ?? []).map((x) => x.notification_id as number));
    setCount((n.data ?? []).filter((x) => !seen.has(x.id as number)).length);
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 60000);
    return () => clearInterval(t);
  }, [refresh]);

  return count;
}