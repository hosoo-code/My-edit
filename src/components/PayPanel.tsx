import { useEffect, useState } from "react";
import Icon from "./Icon";
import { formatMNT, type Plan } from "../lib/plans";
import type { AuthApi } from "../state/useAuth";

async function api<T>(path: string, token: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Алдаа гарлаа");
  return data as T;
}

/** Wire (app.wire.mn) hosted checkout: redirect to pay.wire.mn, then verify on return. */
export default function PayPanel({ auth, plan }: { auth: AuthApi; plan: Plan }) {
  const pid = new URLSearchParams(window.location.search).get("pid");
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  const [kind, setKind] = useState<"vip" | "skins">("vip");
  const [skinCount, setSkinCount] = useState(0);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    if (!auth.token) return;
    setBusy(true); setError("");
    try {
      const d = await api<{ url: string }>("/api/wire/create", auth.token, { plan: plan.id });
      window.location.href = d.url;
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  // back from pay.wire.mn (?pid=...): keep checking until Wire reports the payment as succeeded
  useEffect(() => {
    if (!pid || paid || !auth.token) return;
    const token = auth.token;
    const check = async () => {
      try {
        const r = await api<{ paid: boolean; kind?: string; skins?: number }>("/api/wire/check", token, { payment_id: pid });
        if (r.paid) { setKind(r.kind === "skins" ? "skins" : "vip"); setSkinCount(r.skins ?? 0); setPaid(true); await auth.refresh(); }
      } catch { /* keep polling */ }
    };
    check();
    const t = window.setInterval(check, 4000);
    return () => window.clearInterval(t);
  }, [pid, paid, auth]);

  if (paid) return (
    <div className="text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-ok-soft text-ok"><Icon name="check" size={26} /></span>
      <p className="mt-3 text-lg font-extrabold">Төлбөр баталгаажлаа</p>
      <p className="mt-1 text-sm text-muted">{kind === "skins" ? `${skinCount} skin-ийн эрх нэмэгдлээ. Editor руу буцаад “Save photo” дарна уу.` : "VIP эрх идэвхжлээ."}</p>
      <a href="/editor" className="btn btn-primary btn-lg mt-4 w-full">{kind === "skins" ? "Editor руу буцах" : "Edit хийх"}</a>
    </div>
  );
  if (pid) return (
    <div className="text-center">
      <p className="py-6 text-sm text-muted">Төлбөр шалгаж байна…</p>
      <button onClick={start} disabled={busy} className="text-sm font-semibold text-ink-2 underline underline-offset-2">Дахин төлөх</button>
      {error && <p className="note note-err mt-3" role="alert">{error}</p>}
    </div>
  );
  return (
    <div className="text-center">
      <p className="text-4xl font-extrabold tabular-nums">{formatMNT(plan.amount)}</p>
      <p className="mt-1 text-sm text-muted">{plan.days} хоногийн VIP эрх</p>
      <button onClick={start} disabled={busy} className="btn btn-primary btn-lg mt-5 w-full">{busy ? "Түр хүлээнэ үү…" : "Wire-ээр төлөх (QPay)"}</button>
      {error && <p className="note note-err mt-3" role="alert">{error}</p>}
    </div>
  );
}
