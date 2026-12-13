import { useEffect, useState } from "react";
import PageShell, { BackLink } from "../components/PageShell";
import type { AuthApi } from "../state/useAuth";

const errText = (e: unknown) => {
  const m = (e as Error)?.message ?? "";
  if (/invalid login/i.test(m)) return "Имэйл эсвэл нууц үг буруу байна";
  if (/already registered|already been registered/i.test(m)) return "Энэ имэйл бүртгэлтэй байна";
  if (/password/i.test(m) && /6/.test(m)) return "Нууц үг хамгийн багадаа 6 тэмдэгт байна";
  if (/email not confirmed/i.test(m)) return "Имэйлээ баталгаажуулна уу";
  return m || "Алдаа гарлаа";
};

// only allow redirects to our own pages
const nextPath = () => {
  const n = new URLSearchParams(window.location.search).get("next") || "/";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/";
};

export default function Login({ auth }: { auth: AuthApi }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => { if (auth.user) window.location.replace(nextPath()); }, [auth.user]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      if (mode === "register") {
        const r = await auth.signUp(email.trim(), password);
        if (r.needsConfirm) setMsg({ ok: true, text: "Бүртгэл үүслээ. Имэйлээ шалгаад холбоос дээр дарж баталгаажуулна уу." });
      } else await auth.signIn(email.trim(), password);
    } catch (err) { setMsg({ ok: false, text: errText(err) }); }
    finally { setBusy(false); }
  };

  return (
    <PageShell right={<BackLink />}>
      <section className="panel mx-auto mt-10 max-w-md !p-6">
        {!auth.configured && <p className="note note-warn mb-4">Supabase тохируулаагүй байна (README-г харна уу).</p>}
        <form onSubmit={submit}>
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-sunk p-1" role="tablist">
            {(["login", "register"] as const).map((m) => <button type="button" key={m} onClick={() => { setMode(m); setMsg(null); }} role="tab" aria-selected={mode === m} className={`min-h-10 rounded-md px-3 text-sm font-bold ${mode === m ? "bg-raised text-ink shadow-sm" : "text-muted"}`}>{m === "login" ? "Нэвтрэх" : "Бүртгүүлэх"}</button>)}
          </div>
          <label htmlFor="email" className="label">Имэйл</label>
          <input id="email" className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="password" className="label mt-3">Нууц үг</label>
          <input id="password" className="field" type="password" required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
          {msg && <p className={`note mt-3 ${msg.ok ? "note-ok" : "note-err"}`} role="status">{msg.text}</p>}
          <button disabled={busy || !auth.configured} className="btn btn-primary btn-lg mt-5 w-full">{busy ? "…" : mode === "login" ? "Нэвтрэх" : "Бүртгүүлэх"}</button>
        </form>
      </section>
    </PageShell>
  );
}
