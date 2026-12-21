"use client";
import { useRouter } from "next/navigation";
import { Icon, ICONS } from "../lib/icons";

export default function PageShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <main className="min-h-screen bg-orange-50/60 pb-10 text-gray-900">
      <div className="rounded-b-[2rem] bg-gradient-to-br from-orange-500 to-red-600 px-5 pb-10 pt-8 text-white">
        <div className="mx-auto flex max-w-xl items-center justify-between">
          <div>
            {subtitle && <p className="text-sm text-white/80">{subtitle}</p>}
            <h1 className="text-xl font-semibold">{title}</h1>
          </div>
          <button
            onClick={() => router.push("/dashboard")}
            className="flex items-center gap-1 rounded-full bg-white/20 px-4 py-2 text-sm"
          >
            <Icon d={ICONS.home} className="h-4 w-4" /> Home
          </button>
        </div>
      </div>
      <div className="mx-auto -mt-5 max-w-xl space-y-4 px-5">{children}</div>
    </main>
  );
}