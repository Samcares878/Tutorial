"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { Icon, ICONS } from "../../lib/icons";

const OPTIONS = [
  "Mathematics", "Physics", "Chemistry", "Biology", "Literature", "Government",
  "Economics", "Accounting", "Commerce", "CRS", "IRS", "Geography",
  "Agricultural Science", "History",
];

function Field({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-3 rounded-2xl border border-white bg-white/70 px-4 py-3.5 shadow-[0_6px_18px_rgba(234,88,12,0.10)] backdrop-blur focus-within:border-orange-400 focus-within:ring-2 focus-within:ring-orange-200">
      <Icon d={icon} className="h-5 w-5 shrink-0 text-orange-500" />
      {children}
    </label>
  );
}

export default function Setup() {
  const router = useRouter();
  const [uid, setUid] = useState("");
  const [f, setF] = useState({ name: "", address: "", age: "", institution: "", course: "", guardian: "" });
  const [subs, setSubs] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setF((o) => ({ ...o, [k]: v }));

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        router.push("/");
        return;
      }
      setUid(u.user.id);
      const { data } = await supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle();
      if (data) {
        setF({
          name: data.full_name ?? "",
          address: data.address ?? "",
          age: data.age ? String(data.age) : "",
          institution: data.institution ?? "",
          course: data.course ?? "",
          guardian: data.guardian_phone ?? "",
        });
        if (data.avatar_url) setPreview(data.avatar_url);
        if (data.subjects) setSubs((data.subjects as string[]).filter((s) => s !== "English"));
      }
    })();
  }, [router]);

  function toggle(s: string) {
    setSubs((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : cur.length < 3 ? [...cur, s] : cur));
  }

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0];
    if (!chosen) return;
    if (chosen.size > 2 * 1024 * 1024) {
      setMsg("Please choose a picture smaller than 2MB.");
      return;
    }
    setMsg("");
    setFile(chosen);
    setPreview(URL.createObjectURL(chosen));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    if (subs.length !== 3) {
      setMsg("Choose exactly 3 subjects. English is already included.");
      return;
    }
    if (!file && !preview) {
      setMsg("Please add a profile picture.");
      return;
    }
    setBusy(true);
    let url = preview;
    if (file) {
      const ext = file.name.split(".").pop() || "jpg";
      const path = uid + "/" + Date.now() + "." + ext;
      const up = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type });
      if (up.error) {
        setMsg("Could not upload the picture: " + up.error.message);
        setBusy(false);
        return;
      }
      url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    }
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: f.name.trim(),
        address: f.address.trim(),
        age: Number(f.age),
        institution: f.institution.trim(),
        course: f.course.trim(),
        guardian_phone: f.guardian.trim(),
        avatar_url: url,
        subjects: ["English", ...subs],
        profile_complete: true,
      })
      .eq("id", uid);
    if (error) {
      setMsg(error.message);
      setBusy(false);
      return;
    }
    router.push("/dashboard");
  }

  const input = "min-w-0 flex-1 bg-transparent text-gray-900 placeholder-gray-400 outline-none";
  const heading = "px-1 pt-3 text-xs font-semibold uppercase tracking-widest text-orange-600";

  return (
    <main className="relative min-h-screen overflow-hidden bg-gradient-to-br from-orange-50 via-white to-orange-100 px-5 py-8 text-gray-900">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full border border-white/70 bg-gradient-to-br from-orange-300/60 to-orange-500/20" />
      <div className="pointer-events-none absolute -bottom-28 -right-20 h-80 w-80 rounded-full border border-white/70 bg-gradient-to-tl from-orange-400/40 to-orange-100/40" />

      <form onSubmit={save} className="relative mx-auto max-w-md space-y-3">
        <h1 className="text-center text-3xl font-bold">Set up your profile</h1>
        <p className="mb-2 text-center text-sm text-gray-500">A few details so we can guide your JAMB preparation</p>

        <div className="flex justify-center py-2">
          <label className="relative cursor-pointer">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Profile" className="h-28 w-28 rounded-full border-4 border-white object-cover shadow-[0_14px_34px_rgba(234,88,12,0.25)]" />
            ) : (
              <span className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-white bg-orange-100 text-orange-400 shadow-[0_14px_34px_rgba(234,88,12,0.25)]">
                <Icon d={ICONS.user} className="h-12 w-12" />
              </span>
            )}
            <span className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-red-500 text-white shadow-lg">
              <Icon d={ICONS.camera} className="h-5 w-5" />
            </span>
            <input type="file" accept="image/*" onChange={pick} className="hidden" />
          </label>
        </div>

        <p className={heading}>About you</p>
        <Field icon={ICONS.user}>
          <input className={input} placeholder="Full name" value={f.name} onChange={(e) => set("name", e.target.value)} required />
        </Field>
        <Field icon={ICONS.pin}>
          <input className={input} placeholder="Home address" value={f.address} onChange={(e) => set("address", e.target.value)} required />
        </Field>
        <Field icon={ICONS.calendar}>
          <input className={input} type="number" min={10} max={45} placeholder="Age" value={f.age} onChange={(e) => set("age", e.target.value)} required />
        </Field>
        <Field icon={ICONS.phone}>
          <input
            className={input}
            type="tel"
            placeholder="Guardian phone, e.g. 08012345678"
            pattern="0[0-9]{10}"
            title="Enter an 11 digit phone number starting with 0"
            value={f.guardian}
            onChange={(e) => set("guardian", e.target.value)}
            required
          />
        </Field>

        <p className={heading}>Your goal</p>
        <Field icon={ICONS.building}>
          <input className={input} placeholder="Institution you are aspiring to" value={f.institution} onChange={(e) => set("institution", e.target.value)} required />
        </Field>
        <Field icon={ICONS.book}>
          <input className={input} placeholder="Course you want to study" value={f.course} onChange={(e) => set("course", e.target.value)} required />
        </Field>

        <p className={heading}>Your four subjects ({subs.length + 1} of 4)</p>
        <div className="flex flex-wrap gap-2 rounded-2xl border border-white bg-white/70 p-3 shadow-[0_6px_18px_rgba(234,88,12,0.10)] backdrop-blur">
          <span className="rounded-full bg-gray-900 px-4 py-2 text-sm text-white">English</span>
          {OPTIONS.map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => toggle(s)}
              className={
                "rounded-full border px-4 py-2 text-sm transition " +
                (subs.includes(s)
                  ? "border-orange-500 bg-gradient-to-r from-orange-500 to-red-500 text-white shadow"
                  : "border-orange-100 bg-white text-gray-800")
              }
            >
              {s}
            </button>
          ))}
        </div>
        <p className="px-1 text-xs text-gray-500">English is compulsory in JAMB, so it is already included. Choose 3 more.</p>

        <button
          disabled={busy}
          className="relative mt-2 flex w-full items-center justify-center rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-4 font-semibold text-white shadow-lg shadow-orange-500/30 disabled:opacity-60"
        >
          {busy ? "Saving..." : "Save and continue"}
          <span className="absolute right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/25">
            <Icon d={ICONS.arrow} className="h-5 w-5" />
          </span>
        </button>
        {msg && <p className="px-1 text-sm text-red-600">{msg}</p>}
      </form>
    </main>
  );
}