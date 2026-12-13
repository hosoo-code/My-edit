import { useEffect } from "react";
import Icon from "../components/Icon";
import PageShell, { BackLink } from "../components/PageShell";
import PayPanel from "../components/PayPanel";
import type { AuthApi } from "../state/useAuth";

export default function Payment({ auth }: { auth: AuthApi }) {
  useEffect(() => { if (auth.ready && auth.configured && !auth.user) window.location.replace("/login?next=/payment"); }, [auth.ready, auth.configured, auth.user]);

  return (
    <PageShell right={<BackLink />}>
      <section className="panel mx-auto mt-10 max-w-md !p-6">
        <h1 className="vip-mark mb-4 flex items-center justify-center gap-2 text-2xl"><Icon name="crown" size={22} />VIP эрх</h1>
        {auth.paidPremium && <p className="note note-ok mb-3 text-center">Таны VIP {auth.daysLeft} хоног үлдсэн. Дахин төлвөл нэмэгдэж сунгагдана.</p>}
        {!auth.ready || !auth.user ? <p className="py-6 text-center text-sm text-muted">Шалгаж байна…</p> : auth.vipFree ? <div className="note note-ok text-center">VIP эрх одоогоор бүгдэд үнэгүй<a href="/editor" className="btn btn-primary mt-3 w-full">Edit хийх</a></div> : <PayPanel auth={auth} plan={auth.plan} />}
      </section>
    </PageShell>
  );
}
