import Icon from "../components/Icon";
import PageShell, { navLink } from "../components/PageShell";
import { formatMNT } from "../lib/plans";
import type { AuthApi } from "../state/useAuth";
import { isAdminEmail } from "../state/useAuth";

/** Film-edge strip: the sprocket holes tie the preview to the logo's film reel. */
function Sprockets({ id }: { id: string }) {
  return (
    <svg width="100%" height="12" aria-hidden="true" className="block">
      <defs>
        <pattern id={id} width="16" height="12" patternUnits="userSpaceOnUse">
          <rect x="4" y="2" width="8" height="8" rx="2" style={{ fill: "var(--paper)" }} />
        </pattern>
      </defs>
      <rect width="100%" height="12" fill={`url(#${id})`} />
    </svg>
  );
}

export default function Home({ auth }: { auth: AuthApi }) {
  const nav = (
    <>
      {!auth.user && <a href="/login" className={navLink}>Нэвтрэх</a>}
      {isAdminEmail(auth.user?.email) && <a href="/admin" className={navLink}><Icon name="gear" size={16} />Админ</a>}
    </>
  );
  const editHref = auth.user ? "/editor" : "/login?next=/editor";

  return (
    <PageShell right={nav}>
      <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        {!auth.ready ? (
          <span>Шалгаж байна…</span>
        ) : auth.user ? (
          <>
            <span className={auth.premium ? "vip-mark inline-flex items-center gap-1" : "font-semibold text-ink-2"}>
              {auth.premium && <Icon name="crown" size={15} />}
              {auth.premium ? `VIP · ${auth.vipFree && !auth.paidPremium ? "үнэгүй" : `${auth.daysLeft} хоног`}` : "Энгийн эрх"}
            </span>
            <span className="min-w-0 flex-1 truncate">{auth.user.email}</span>
            <button onClick={() => void auth.signOut()} className="font-semibold text-ink-2 underline underline-offset-2">Гарах</button>
          </>
        ) : (
          <span>Нэвтрээгүй байна</span>
        )}
      </p>

      {!auth.configured && (
        <p className="note note-warn mt-4">Supabase тохируулаагүй байна. <code>.env.local</code> файлд VITE_SUPABASE_URL болон VITE_SUPABASE_ANON_KEY-г оруулна уу (README-г харна уу).</p>
      )}

      <section className="grid items-center gap-8 pt-9 sm:grid-cols-[1.1fr_1fr] sm:gap-10 sm:pt-14">
        <div>
          <h1 className="text-[2.15rem] font-extrabold leading-[1.08] sm:text-[2.6rem]">Бүх skin-ээ нэг зурагт цуглуул</h1>
          <p className="mt-4 max-w-[34ch] text-[1.05rem] leading-relaxed text-ink-2">Collection screenshot-оо оруул. Card бүрийг өөрөө таслаад, template-ийн дагуу байрлуулна. Дараа нь PNG болгон хадгал.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={editHref} className="btn btn-primary btn-lg px-6">Edit хийх</a>
            {!auth.vipFree && <a href="/payment" className="btn btn-lg px-5">VIP эрх авах</a>}
          </div>
        </div>

        <div className="proof proof-settle proof-rot sm:order-last">
          <Sprockets id="sp-top" />
          <img src="/templates/canva-showcase.png" alt="Хадгалсан зургийн жишээ: 120 skin, profile, collection, favorite" width={447} height={400} style={{ aspectRatio: "447 / 400", objectFit: "cover", objectPosition: "top" }} />
          <Sprockets id="sp-bot" />
        </div>
      </section>

      <section className="mt-14 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2">
        <div className="bg-raised p-5">
          <h2 className="text-lg font-bold">Энгийн эрх</h2>
          <p className="mt-1 text-2xl font-extrabold">{formatMNT(auth.skinPrice)}<span className="text-base font-medium text-muted"> / skin</span></p>
          <p className="mt-2 text-sm leading-relaxed text-muted">Зураг хадгалахад л skin бүрийн төлбөр төлнө. Хадгалах чанар 2× хүртэл.</p>
        </div>
        <div className="bg-raised p-5">
          <h2 className="vip-mark flex items-center gap-2 text-lg"><Icon name="crown" size={18} />VIP эрх</h2>
          <p className="mt-1 text-2xl font-extrabold">{auth.vipFree ? "Үнэгүй" : formatMNT(auth.plan.amount)}</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">{auth.user ? "Skin бүр үнэгүй хадгална, 6× хүртэл өндөр чанар, авто crop." : "VIP эрхээ авахын тулд эхлээд нэвтэрнэ үү."}</p>
          {auth.vipFree
            ? <p className="note note-ok mt-3">VIP боломжууд одоогоор бүгдэд үнэгүй</p>
            : <a href="/payment" className="btn btn-ink mt-4 w-full">VIP эрх авах</a>}
        </div>
      </section>
    </PageShell>
  );
}
