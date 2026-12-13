import { useEffect, useState } from "react";
import Icon from "../components/Icon";
import PageShell, { BackLink } from "../components/PageShell";
import { isAdminEmail, type AuthApi } from "../state/useAuth";

export default function Admin({ auth }: { auth: AuthApi }) {
  const [email, setEmail] = useState("");
  const [days, setDays] = useState("30");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [price, setPrice] = useState("");
  const [planDays, setPlanDays] = useState("");
  const [free, setFree] = useState(false);
  const [skinPrice, setSkinPrice] = useState("100");
  type Pay = { id: string; email: string; kind: string; skins: number; amount: number; status: string; created_at: string };
  const [stats, setStats] = useState<{ totals: { revenue: number; today: number; skinsSold: number; paidCount: number }; recent: Pay[] } | null>(null);
  const [statsErr, setStatsErr] = useState("");
  const isAdmin = isAdminEmail(auth.user?.email);

  useEffect(() => {
    if (!auth.ready || !isAdmin || !auth.token) return;
    fetch("/api/admin/payments", { method: "POST", headers: { Authorization: `Bearer ${auth.token}` } })
      .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error((d as { error?: string }).error || "Алдаа гарлаа"); setStats(d); })
      .catch((e: Error) => setStatsErr(e.message));
  }, [auth.ready, auth.token, isAdmin]);
  const [pmsg, setPmsg] = useState<{ text: string; ok: boolean } | null>(null);

  // fill the form once the current settings are loaded
  useEffect(() => { if (auth.ready) { setPrice(String(auth.plan.amount)); setPlanDays(String(auth.plan.days)); setFree(auth.vipFree); setSkinPrice(String(auth.skinPrice)); } }, [auth.ready, auth.plan.amount, auth.plan.days, auth.vipFree, auth.skinPrice]);

  const back = <BackLink />;

  if (!auth.ready) return <PageShell right={back}><p className="mt-10 text-center text-muted">Шалгаж байна…</p></PageShell>;
  if (!isAdminEmail(auth.user?.email)) return <PageShell right={back}><p className="panel mx-auto mt-10 max-w-md text-center font-semibold">Админ эрх шаардлагатай.</p></PageShell>;

  const run = async (d: number) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/grant", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` }, body: JSON.stringify({ email, days: d }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error || "Алдаа гарлаа");
      setMsg({ ok: true, text: d === 0 ? "VIP эрх цуцлагдлаа" : `VIP ${d} хоногоор сунгагдлаа` });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  const saveSettings = async () => {
    setBusy(true);
    setPmsg(null);
    try {
      const res = await fetch("/api/admin/settings", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` }, body: JSON.stringify({ price: Number(price), days: Number(planDays), free, skin_price: Number(skinPrice) }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error || "Алдаа гарлаа");
      await auth.refresh();
      setPmsg({ ok: true, text: free ? "Хадгаллаа · VIP одоо бүгдэд үнэгүй" : `Хадгаллаа · ${Number(price).toLocaleString("en-US")}₮ / ${planDays} хоног` });
    } catch (e) { setPmsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  return (
    <PageShell right={back}>
      <section className="panel mx-auto mt-8 max-w-md !p-5">
        <h1 className="mb-4 text-lg font-bold">Орлого</h1>
        {statsErr && <p className="note note-err">{statsErr}</p>}
        {!stats && !statsErr && <p className="text-sm text-muted">Уншиж байна…</p>}
        {stats && (<>
          <div className="grid grid-cols-2 gap-2">
            {([["Нийт орлого", `${stats.totals.revenue.toLocaleString("en-US")}₮`], ["Өнөөдөр", `${stats.totals.today.toLocaleString("en-US")}₮`], ["Зарагдсан skin", String(stats.totals.skinsSold)], ["Төлөгдсөн", String(stats.totals.paidCount)]] as const).map(([k, v]) => (
              <div key={k} className="rounded-lg bg-sunk p-3"><div className="text-xs font-semibold text-muted">{k}</div><div className="text-xl font-extrabold tabular-nums">{v}</div></div>
            ))}
          </div>
          <ul className="mt-3 max-h-72 space-y-1 overflow-auto text-xs">
            {stats.recent.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-line px-2 py-1.5">
                <span className="min-w-0 flex-1 truncate font-semibold">{p.email}</span>
                <span className="whitespace-nowrap text-muted">{p.kind === "skins" ? `${p.skins} skin` : "VIP"}</span>
                <span className="whitespace-nowrap font-bold tabular-nums">{p.amount.toLocaleString("en-US")}₮</span>
                <span className={`whitespace-nowrap font-bold ${p.status === "paid" ? "text-ok" : "text-warn"}`}>{p.status === "paid" ? "Төлсөн" : "Хүлээгдэж байна"}</span>
              </li>
            ))}
          </ul>
        </>)}
      </section>

      <section className="panel mx-auto mt-6 max-w-md !p-5">
        <h1 className="mb-4 text-lg font-bold">VIP үнэ тохируулах</h1>
        <label className="label">Үнэ (₮)</label>
        <input className="field" type="number" min={100} step={100} value={price} onChange={(e) => setPrice(e.target.value)} />
        <label className="label mt-3">Хэдэн хоногийн эрх</label>
        <input className="field" type="number" min={1} value={planDays} onChange={(e) => setPlanDays(e.target.value)} />
        <label className="label mt-3">Skin тутамд (₮), Энгийн эрхтэй хэрэглэгч</label>
        <input className="field" type="number" min={100} step={100} value={skinPrice} onChange={(e) => setSkinPrice(e.target.value)} />
        <label className="mt-4 flex items-center gap-3 rounded-lg border border-line p-3 text-sm font-semibold">
          <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={free} onChange={(e) => setFree(e.target.checked)} />
          <span>VIP-г бүгдэд үнэгүй болгох</span>
        </label>
        {pmsg && <p className={`note mt-3 ${pmsg.ok ? "note-ok" : "note-err"}`} role="status">{pmsg.text}</p>}
        <button disabled={busy} onClick={() => void saveSettings()} className="btn btn-primary mt-4 w-full">Хадгалах</button>
      </section>

      <section className="panel mx-auto mt-6 max-w-md !p-5">
        <h1 className="vip-mark mb-4 flex items-center gap-2 text-lg"><Icon name="crown" size={18} />VIP олгох</h1>
        <label className="label">Хэрэглэгчийн имэйл</label>
        <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="label mt-3">Хоног</label>
        <input className="field" type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} />
        {msg && <p className={`note mt-3 ${msg.ok ? "note-ok" : "note-err"}`} role="status">{msg.text}</p>}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button disabled={busy || !email} onClick={() => void run(Number(days))} className="btn btn-primary">VIP олгох</button>
          <button disabled={busy || !email} onClick={() => void run(0)} className="btn btn-danger">Цуцлах</button>
        </div>
      </section>
    </PageShell>
  );
}
