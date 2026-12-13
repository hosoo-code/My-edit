import { useCallback, useEffect, useRef, useState } from "react";
import { detectCards } from "../cv/detect";
import { cropBitmapFixed, decodeBitmap, downloadBlob, idle, isSupportedImage } from "../lib/image";
import type { NewSkin } from "../state/useEditor";
import type { CropPlatform } from "../cv/types";
import { FREE_MAX_ROW, FREE_MAX_SCALE, MAX_ROW, formatMNT } from "../lib/plans";
import { CANVAS_W, computeLayout, drawTemplate, removeBadge, visibleCounts } from "../lib/template";
import { srcSize } from "../lib/templates/common";
import { CATEGORIES, CATEGORY_LABEL, SLOT_COUNTS, type Category } from "../lib/types";
import type { EditorApi } from "../state/useEditor";
import TemplatePicker from "./TemplatePicker";
import Icon from "./Icon";
import { ThemeButton } from "./PageShell";
import { TEMPLATES, getTemplateMeta } from "../lib/template";

interface Props {
  editor: EditorApi;
  toast: (msg: string, kind?: "ok" | "warn" | "err") => void;
  account?: {
    email: string; vip: boolean; daysLeft: number; free?: boolean; onSignOut: () => void;
    /** pay-per-skin (free plan): 100₮ per skin, paid by QPay through Wire */
    token?: string | null; skinPrice: number; skinCredits: number; setSkinCredits: (n: number) => void;
  };
}

const PAID_KEY = "arhat-paid-skins-v1";
/** hashes of skins this browser already paid for, so re-saving the same skins is not charged twice */
const loadPaid = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(PAID_KEY) || "[]") as string[]); } catch { return new Set(); } };
const storePaid = (s: Set<string>) => { try { localStorage.setItem(PAID_KEY, JSON.stringify([...s].slice(-5000))); } catch { /* ignore */ } };

export default function EditorView({ editor, toast, account }: Props) {
  const { slots, skins, info, fit, selected, templateId } = editor;
  const vip = account ? account.vip : true; // no account object = local dev mode, everything unlocked
  const VIP_CROP_MSG = "Авто crop нь VIP эрхтэй хэрэглэгчдэд нээлттэй";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const images = useRef(new Map<string, HTMLImageElement>());
  const [version, setVersion] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const categoryFileRefs = useRef<Record<Category, HTMLInputElement | null>>({ profile: null, collection: null, favorite: null, skin: null });
  const [rowSize, setRowSize] = useState(() => TEMPLATES.find((t) => t.id === templateId)?.defaultRowSize ?? 10);
  const [scale, setScale] = useState<number | "auto">(account && !account.vip ? FREE_MAX_SCALE : "auto");
  const [saving, setSaving] = useState(false);
  const [payAsk, setPayAsk] = useState<{ unpaid: number; missing: number } | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  const [activeCategory, setActiveCategory] = useState<Category>("profile");
  const startSlot = useRef<number | null>(null);
  const templateSections = getTemplateMeta(templateId).sections;
  const activeSection = templateSections.find((sec) => sec.cat === activeCategory) ?? null;
  const [addOpen, setAddOpen] = useState(false);
  const autoRef = useRef<HTMLInputElement>(null);
  const [autoBusy, setAutoBusy] = useState<string | null>(null);
  const [cropPlatform, setCropPlatform] = useState<CropPlatform>("android");
  const layout = computeLayout(rowSize, visibleCounts(slots, true, skins), templateId);
  const [skinOpen, setSkinOpen] = useState(false);
  const [skinQuery, setSkinQuery] = useState("");
  const [skinResults, setSkinResults] = useState<{ name: string; image: string }[]>([]);
  const [skinBusy, setSkinBusy] = useState(false);
  const [fbOpen, setFbOpen] = useState(false);
  const [fbType, setFbType] = useState<"suggestion" | "complaint" | "skin">("suggestion");
  const [fbText, setFbText] = useState("");
  const [dark, setDark] = useState(() => { try { return localStorage.getItem("lynx-theme") !== "light"; } catch { return true; } });
  const toggleTheme = () => setDark((d) => { const n = !d; try { localStorage.setItem("lynx-theme", n ? "dark" : "light"); } catch { /* ignore */ } return n; });
  useEffect(() => { document.documentElement.classList.toggle("lynx-dark", dark); }, [dark]);
  const SKIN_API = import.meta.env.VITE_SKIN_API as string | undefined;
  const FEEDBACK_API = import.meta.env.VITE_FEEDBACK_API as string | undefined;

  const searchSkins = async () => {
    const q = skinQuery.trim();
    if (!q) return;
    if (!SKIN_API) { toast("Skin database холбогдоогүй байна (VITE_SKIN_API)", "warn"); return; }
    setSkinBusy(true);
    try {
      const res = await fetch(`${SKIN_API}${SKIN_API.includes("?") ? "&" : "?"}q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setSkinResults(Array.isArray(data) ? data : data.results ?? []);
    } catch { toast("Skin хайлт амжилтгүй боллоо", "err"); }
    finally { setSkinBusy(false); }
  };
  const pickSkin = async (item: { name: string; image: string }) => {
    try {
      const blob = await (await fetch(item.image)).blob();
      await addFilesToCategory("skin", [new File([blob], `${item.name}.png`, { type: blob.type || "image/png" })]);
    } catch { toast("Skin зургийг татаж чадсангүй", "err"); }
  };
  const sendFeedback = async () => {
    const text = fbText.trim();
    if (!text) { toast("Мессежээ бичнэ үү", "warn"); return; }
    try {
      if (FEEDBACK_API) {
        const res = await fetch(FEEDBACK_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: fbType, message: text }) });
        if (!res.ok) throw new Error();
      }
      setFbText(""); setFbOpen(false);
      toast("Баярлалаа! Илгээгдлээ");
    } catch { toast("Илгээж чадсангүй", "err"); }
  };

  useEffect(() => {
    const map = images.current;
    for (const id of [...map.keys()]) if (!skins[id]) map.delete(id);
    for (const skin of Object.values(skins)) {
      if (map.has(skin.id)) continue;
      const img = new Image();
      img.onload = () => setVersion((v) => v + 1);
      img.src = skin.url;
      map.set(skin.id, img);
    }
  }, [skins]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = CANVAS_W;
    canvas.height = layout.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const ready = new Map<string, HTMLImageElement>();
    images.current.forEach((img, id) => img.complete && img.naturalWidth && ready.set(id, img));
    drawTemplate(ctx, { slots, images: ready, info, fit, selected, forExport: false, rowSize, active: activeCategory, templateId });
  }, [slots, skins, info, fit, selected, version, rowSize, layout.height, activeCategory, templateId]);

  const onCanvasTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const x = ((e.clientX - bounds.left) / bounds.width) * CANVAS_W;
    const y = ((e.clientY - bounds.top) / bounds.height) * layout.height;
    const hit = [...layout.slots].reverse().find((slot) => x >= slot.x && x <= slot.x + slot.w && y >= slot.y && y <= slot.y + slot.h);
    if (!hit) {
      // Tapping a section (its title or empty area) opens the photo picker for that section.
      const section = layout.titles.find((t) => x >= t.x && x < t.x + t.w && (t.h === undefined || (y >= t.y && y < t.y + t.h)));
      editor.setSelected(null);
      if (section) openCategoryUpload(section.cat);
      return;
    }
    const target = { cat: hit.cat, index: hit.index };
    const hitId = slots[hit.cat][hit.index];
    // Lynx-style X control: tap the top-left badge on a filled skin to remove it immediately.
    const badge = removeBadge(hit.w);
    const small = Math.min(hit.w, hit.h);
    const bs = hit.header ? (small >= 32 ? Math.min(76, small * 0.5) : 0) : badge;
    const onBadge = bs > 0 && x >= hit.x + hit.w - bs && y <= hit.y + bs;
    if (hitId && onBadge) {
      editor.removeAt(target);
      editor.setSelected(null);
      toast("Photo removed");
      return;
    }
    if (hit.cat !== "skin") setActiveCategory(hit.cat);
    // Tapping an empty slot opens the photo picker for that exact slot.
    if (!hitId) {
      editor.setSelected(null);
      startSlot.current = hit.index;
      categoryFileRefs.current[hit.cat]?.click();
      return;
    }
    if (!selected) { editor.setSelected(target); return; }
    if (selected.cat === target.cat && selected.index === target.index) { editor.setSelected(null); return; }
    const fromId = slots[selected.cat][selected.index];
    if (fromId) { editor.swap(selected, target); editor.setSelected(target); }
    else editor.setSelected(target);
  };

  const selId = selected ? slots[selected.cat][selected.index] : null;
  const totalFilled = CATEGORIES.reduce((n, category) => n + slots[category].filter(Boolean).length, 0);

  const addFilesToCategory = async (category: Category, files: FileList | File[] | null) => {
    if (!files || !files.length) return;
    let accepted = Array.from(files).filter((file) => /image\/(png|jpeg|webp)/i.test(file.type));
    
    if (SLOT_COUNTS[category] === 1) {
      // Profile / Collection / Favorite hold a single big photo: the new one replaces the old
      const file = accepted[accepted.length - 1];
      if (!file) { toast("Choose JPG, PNG or WEBP images", "warn"); return; }
      try { await editor.setFromFile({ cat: category, index: 0 }, file, file.name); toast(`${CATEGORY_LABEL[category]} photo set`); }
      catch { toast("Could not read this image", "err"); }
      return;
    }
    if (!accepted.length) { toast("Choose JPG, PNG or WEBP images", "warn"); return; }
    if (category === "skin" && vip) {
      // collection screenshots (2+ cards found) are auto-cropped even when added through the normal upload
      const shots: File[] = [];
      const plain: File[] = [];
      setAutoBusy("Screenshot шалгаж байна…");
      for (const file of accepted) {
        let bmp: ImageBitmap | null = null;
        try {
          bmp = await decodeBitmap(file);
          const res = await detectCards(bmp, { sensitivity: 1, platform: cropPlatform });
          (res.boxes.length >= 2 || (res.boxes.length === 1 && res.boxes[0].w < bmp.width * 0.9) ? shots : plain).push(file);
        } catch { plain.push(file); }
        finally { bmp?.close(); }
      }
      setAutoBusy(null);
      if (shots.length) await autoCropShots(shots);
      accepted = plain;
      if (!accepted.length) return;
    }
    // Track newly occupied positions locally because React props update after each commit.
    const occupied = [...slots[category]];
    let added = 0;
    let failed = 0;
    for (const file of accepted) {
      let index = occupied.findIndex((value) => value === null);
      if (startSlot.current !== null && occupied[startSlot.current] === null) index = startSlot.current;
      startSlot.current = null;
      if (index < 0) break;
      occupied[index] = "__pending__";
      try {
        await editor.setFromFile({ cat: category, index }, file, file.name);
        added++;
      } catch {
        occupied[index] = null;
        failed++;
      }
    }
    const full = accepted.length - added - failed;
    if (added) toast(`${added} photo${added === 1 ? "" : "s"} added to ${CATEGORY_LABEL[category]}`);
    if (full) toast(`${full} photo${full === 1 ? "" : "s"} could not fit: ${CATEGORY_LABEL[category]} is full`, "warn");
    if (failed) toast(`${failed} image${failed === 1 ? "" : "s"} could not be read`, "err");
  };

  /** Auto crop is a VIP feature: free accounts are told so instead of opening the file picker. */
  const openAutoCrop = () => { if (!vip) { toast(VIP_CROP_MSG, "warn"); return; } autoRef.current?.click(); };

  /** Collection screenshot(s) -> detect every skin card, crop it, and drop it straight into the next free skin cell. */
  const autoCropShots = async (files: FileList | File[] | null) => {
    if (!files || !files.length || autoBusy) return;
    if (!vip) { toast(VIP_CROP_MSG, "warn"); return; }
    const shots = Array.from(files).filter(isSupportedImage);
    if (!shots.length) { toast("Choose JPG, PNG or WEBP images", "warn"); return; }
    let placed = 0, dups = 0, full = 0, empty = 0, failed = 0;
    for (let i = 0; i < shots.length; i++) {
      setAutoBusy(`Screenshot ${i + 1}/${shots.length} — card хайж байна…`);
      let bmp: ImageBitmap | null = null;
      try {
        bmp = await decodeBitmap(shots[i]);
        const res = await detectCards(bmp, { sensitivity: 1, platform: cropPlatform });
        if (!res.boxes.length) { empty++; continue; }
        const items: NewSkin[] = [];
        for (let k = 0; k < res.boxes.length; k++) {
          setAutoBusy(`Screenshot ${i + 1}/${shots.length} — crop ${k + 1}/${res.boxes.length}`);
          items.push({ ...(await cropBitmapFixed(bmp, res.boxes[k])), source: `${shots[i].name}#${k + 1}` });
          await idle();
        }
        const available = items.length;
        const batch = items.slice(0, available);
        if (batch.length < items.length) full += items.length - batch.length;
        const rep = batch.length ? editor.addSkins(batch, "skin", false) : { placed: 0, duplicates: 0, full: 0 };
        placed += rep.placed; dups += rep.duplicates; full += rep.full;
      } catch { failed++; }
      finally { bmp?.close(); }
    }
    setAutoBusy(null);
    if (placed) toast(`${placed} skin автоматаар crop хийгдэж орлоо${dups ? ` · ${dups} давхардсан алгассан` : ""}`);
    if (full) toast(`${full} skin багтсангүй (Skin мөр дүүрсэн)`, "warn");
    if (empty && !placed) toast("Card олдсонгүй. Skin-үүд тор (grid) хэлбэртэй, завсартай харагдаж байгаа screenshot оруулна уу", "warn");
    else if (empty) toast(`${empty} зургаас card олдсонгүй`, "warn");
    if (failed) toast(`${failed} зургийг уншиж чадсангүй`, "err");
    if (!placed && dups && !empty) toast("Бүх skin өмнө нь орсон байна", "warn");
  };

  const openCategoryUpload = (category: Category) => {
    startSlot.current = null;
    if (category !== "skin") setActiveCategory(category);
    categoryFileRefs.current[category]?.click();
  };

  const savePhoto = useCallback(async () => {
    setSaving(true);
    try {
      const ready = new Map<string, HTMLImageElement>();
      await Promise.all(Object.values(skins).map((skin) => new Promise<void>((resolve) => {
        const cached = images.current.get(skin.id);
        if (cached?.complete && cached.naturalWidth) { ready.set(skin.id, cached); resolve(); return; }
        const img = new Image();
        img.onload = () => { ready.set(skin.id, img); resolve(); };
        img.onerror = () => resolve();
        img.src = skin.url;
      })));
      const out = document.createElement("canvas");
      const exportLayout = computeLayout(rowSize, visibleCounts(slots, false, skins), templateId);
      // Browsers limit canvas size, so step the scale down only if the result would be too large.
      const MAX_PIXELS = 36_000_000;
      // "auto": the smallest scale at which no photo is shrunk below its own resolution (capped at 8x).
      let wanted: number;
      if (scale === "auto") {
        let need = 1;
        for (const sl of exportLayout.slots) {
          const id = slots[sl.cat][sl.index];
          const img = id ? ready.get(id) : undefined;
          if (!img) continue;
          const { w: iw, h: ih } = srcSize(img);
          if (iw && ih) need = Math.max(need, 1 / Math.max(sl.w / iw, sl.h / ih));
        }
        wanted = Math.min(8, Math.ceil(need * 10) / 10);
      } else wanted = scale;
      const k = Math.min(vip ? wanted : Math.min(wanted, FREE_MAX_SCALE), Math.floor(Math.sqrt(MAX_PIXELS / (CANVAS_W * exportLayout.height)) * 100) / 100);
      out.width = Math.round(CANVAS_W * k);
      out.height = Math.round(exportLayout.height * k);
      const ctx = out.getContext("2d");
      if (!ctx) throw new Error("Canvas is unavailable");
      ctx.scale(out.width / CANVAS_W, out.height / exportLayout.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      drawTemplate(ctx, { slots, images: ready, info, fit, selected: null, forExport: true, rowSize, active: null, templateId });
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("PNG export failed");

      // free plan: 100₮ per skin in the skin row (VIP / dev mode skip this)
      if (account && !vip) {
        const paid = loadPaid();
        const unpaid = (slots.skin.filter(Boolean) as string[]).map((id) => skins[id]?.hash || id).filter((h) => !paid.has(h));
        if (unpaid.length) {
          const credits = account.skinCredits;
          if (credits < unpaid.length) { setPayAsk({ unpaid: unpaid.length, missing: unpaid.length - credits }); return; }
          if (!account.token) throw new Error("Дахин нэвтэрнэ үү");
          const r = await fetch("/api/skins/consume", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${account.token}` }, body: JSON.stringify({ count: unpaid.length }) });
          const d = (await r.json().catch(() => ({}))) as { error?: string; credits?: number };
          if (r.status === 402) { setPayAsk({ unpaid: unpaid.length, missing: Math.max(1, unpaid.length - credits) }); return; }
          if (!r.ok) throw new Error(d.error || "Skin эрх хасаж чадсангүй");
          account.setSkinCredits(d.credits ?? Math.max(0, credits - unpaid.length));
          for (const h of unpaid) paid.add(h);
          storePaid(paid);
        }
      }
      downloadBlob(blob, `arhat-edit-${(info.name.trim() || "showcase").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`);
      toast(`Saved ${out.width} × ${out.height} PNG`);
    } catch (error) { toast((error as Error).message || "Could not export image", "err"); }
    finally { setSaving(false); }
  }, [skins, slots, info, fit, scale, toast, rowSize, vip, account, templateId]);

  const payForSkins = async () => {
    if (!payAsk || !account?.token) return;
    setPayBusy(true);
    try {
      const res = await fetch("/api/wire/create", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${account.token}` }, body: JSON.stringify({ kind: "skins", skins: payAsk.missing }) });
      const d = (await res.json().catch(() => ({}))) as { error?: string; url?: string };
      if (!res.ok || !d.url) throw new Error(d.error || "Төлбөрийн нэхэмжлэл үүсгэж чадсангүй");
      window.location.href = d.url;
    } catch (e) { toast((e as Error).message, "err"); setPayBusy(false); }
  };

  const tabClass = (category: Category) => `btn min-h-14 flex-1 !px-2 text-[15px] ${activeCategory === category ? "btn-ink" : ""}`;
  const unpaidInfo = (() => {
    if (!account || vip) return null;
    const paid = loadPaid();
    const unpaid = (slots.skin.filter(Boolean) as string[]).filter((id) => !paid.has(skins[id]?.hash || id)).length;
    return { unpaid, due: Math.max(0, unpaid - account.skinCredits) };
  })();

  return (
    <div className="min-h-screen bg-paper pb-32 text-ink">
      <header className="border-b border-line">
        <div className="mx-auto max-w-5xl px-4 pb-3 pt-4">
          <div className="flex items-center justify-between gap-2">
            <a href="/" className="flex items-center gap-2.5"><img src="/logo.png" alt="" className="h-10 w-10 rounded-[10px]" /><span className="text-lg font-extrabold tracking-tight">Arhat Edit</span></a>
            <div className="flex items-center gap-2">
              <a href="/" className="btn btn-quiet !min-h-10 text-sm"><Icon name="back" size={16} />Нүүр</a>
              <ThemeButton dark={dark} toggle={toggleTheme} />
            </div>
          </div>
          {account && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <span className="break-all">{account.email}</span>
              {account.vip
                ? <span className="vip-mark inline-flex items-center gap-1"><Icon name="crown" size={15} />VIP · {account.free ? "үнэгүй" : `${account.daysLeft} хоног`}</span>
                : <a href="/payment" className="font-semibold text-accent underline underline-offset-2">Энгийн эрх · VIP авах</a>}
              <button onClick={account.onSignOut} className="font-semibold text-ink-2 underline underline-offset-2">Гарах</button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5">
        {/* Section tabs come from the selected template: each template decides which sections and upload slots it has */}
        <div className="flex gap-2">
          {templateSections.map((sec) => (
            <button
              key={sec.cat}
              className={tabClass(sec.cat)}
              aria-pressed={activeCategory === sec.cat}
              onClick={() => {
                editor.setSelected(null);
                if (sec.slots.length > 1) { setActiveCategory(sec.cat); return; } // pick a slot below
                openCategoryUpload(sec.cat);
              }}
            >{sec.label}</button>
          ))}
        </div>
        {activeSection && activeSection.slots.length > 1 && (
          <div className="panel mt-3 !p-3">
            {activeSection.hint && <div className="mb-2 text-sm text-muted">{activeSection.hint}</div>}
            <div className="flex flex-wrap gap-2">
              {activeSection.slots.map((sl) => {
                const filled = !!slots[activeSection.cat][sl.index];
                const isSel = !!selected && selected.cat === activeSection.cat && selected.index === sl.index;
                return (
                  <button
                    key={sl.index}
                    onClick={() => {
                      if (filled) { editor.setSelected({ cat: activeSection.cat, index: sl.index }); return; }
                      editor.setSelected(null);
                      startSlot.current = sl.index;
                      categoryFileRefs.current[activeSection.cat]?.click();
                    }}
                    className={`chip ${filled ? "is-filled" : "is-empty"} ${isSel ? "!outline !outline-2 !outline-offset-2 !outline-accent" : ""}`}
                  ><Icon name={filled ? "check" : "plus"} size={15} />{sl.label}</button>
                );
              })}
            </div>
            <div className="mt-2 text-xs text-muted">Хоосон слот дээр дарж зураг нэмнэ. Дүүрсэн слотыг сонгоод солих эсвэл устгана.</div>
          </div>
        )}

        {TEMPLATES.length > 1 && <TemplatePicker value={templateId} onChange={(id) => { editor.setSelected(null); editor.setTemplateId(id); setRowSize(TEMPLATES.find((t) => t.id === id)?.defaultRowSize ?? 10); }} />}

        <div className="panel mt-4 !p-3">
          <div className="mb-2 text-sm font-bold text-ink-2">Collection crop төрөл сонгох</div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="chip !min-h-12 justify-center" aria-pressed={cropPlatform === "android"} onClick={() => setCropPlatform("android")}><Icon name="android" />Android</button>
            <button type="button" className="chip !min-h-12 justify-center" aria-pressed={cropPlatform === "ios"} onClick={() => setCropPlatform("ios")}><Icon name="apple" />iOS</button>
          </div>
          <p className="mt-2 text-xs text-muted">Оруулах Collection screenshot-ийн төхөөрөмжтэй тааруулж сонгоно.{vip ? "" : " Авто crop нь VIP эрхтэй."}</p>
        </div>

        {CATEGORIES.map((category) => (
          <input key={`file-${category}`} ref={(node) => { categoryFileRefs.current[category] = node; }} type="file" multiple accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" className="hidden" onChange={(event) => { void addFilesToCategory(category, event.target.files); event.target.value = ""; }} />
        ))}

        <input ref={autoRef} type="file" multiple accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" className="hidden" onChange={(event) => { void autoCropShots(event.target.files); event.target.value = ""; }} />
        <button onClick={openAutoCrop} disabled={!!autoBusy} className="btn btn-ink btn-lg mt-4 w-full !min-h-16"><Icon name="scissors" size={20} />{autoBusy ?? "Collection screenshot оруулах (авто crop)"}{!autoBusy && !vip && <span className="rounded bg-gold-soft px-1.5 py-0.5 text-xs font-bold text-gold">VIP</span>}</button>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button onClick={() => setAddOpen(true)} className="btn btn-lg"><Icon name="plus" size={18} />Add Photos</button>
          <button onClick={() => { if (confirm("Clear all Profile, Collection and Favorite photos?")) { editor.clearAll(); toast("All photos cleared"); } }} className="btn btn-danger btn-lg">Clear All</button>
        </div>

        <div className="panel mt-4 flex items-center justify-between gap-3 !py-2.5">
          <span className="text-sm font-semibold text-ink-2">Row size</span>
          <div className="flex items-center gap-2">
            <button aria-label="Decrease row size" onClick={() => setRowSize((v) => Math.max(5, v - 1))} disabled={rowSize <= 5} className="btn h-11 w-11 !min-h-0 !p-0 text-xl">−</button>
            <span className="min-w-9 text-center text-xl font-extrabold tabular-nums">{rowSize}</span>
            <button aria-label="Increase row size" onClick={() => { if (!vip && rowSize >= FREE_MAX_ROW) { toast(`Row size ${FREE_MAX_ROW}-аас дээш VIP эрх шаардлагатай`, "warn"); return; } setRowSize((v) => Math.min(MAX_ROW, v + 1)); }} disabled={rowSize >= MAX_ROW} className="btn h-11 w-11 !min-h-0 !p-0 text-xl">+</button>
          </div>
        </div>

        <div className="mt-6 overflow-hidden rounded-lg border border-line bg-sunk p-2 sm:p-3">
          <canvas ref={canvasRef} onClick={onCanvasTap} className="block h-auto w-full touch-manipulation rounded-[3px]" style={{ aspectRatio: `${CANVAS_W} / ${layout.height}` }} />
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-muted">
          <span>{totalFilled} photos placed</span>
          <span>Tap a section title or tab to add there. "+ ADD" adds a skin.</span>
        </div>

        {selected && (
          <section className="panel mt-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="text-sm font-bold">{CATEGORY_LABEL[selected.cat]} · Slot {selected.index + 1} <span className="font-medium text-muted">{selId ? "(filled)" : "(empty)"}</span></div>
              <button onClick={() => editor.setSelected(null)} className="btn btn-quiet !min-h-9 text-xs">Close</button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => fileRef.current?.click()} className="btn btn-quiet">{selId ? "Replace image" : "Upload image here"}</button>
              <button disabled={!selId} onClick={() => { editor.removeAt(selected); toast("Photo removed"); }} className="btn btn-danger">Remove photo</button>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {CATEGORIES.filter((category) => category !== selected.cat).map((category) => <button key={category} disabled={!selId} onClick={() => { const to = editor.moveToCategory(selected, category); if (to) { editor.setSelected(to); setActiveCategory(category); } else toast(`${CATEGORY_LABEL[category]} is full`, "warn"); }} className="btn btn-quiet !min-h-10 !px-2 text-xs">Move to {CATEGORY_LABEL[category]}</button>)}
            </div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" className="hidden" onChange={async (event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) { try { await editor.setFromFile(selected, file, file.name); toast("Photo added"); } catch { toast("Could not read this image", "err"); } } }} />
          </section>
        )}

        <button onClick={() => setAddOpen(true)} className="mt-6 flex min-h-24 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong/60 px-4 text-center text-base font-semibold text-ink-2 hover:border-accent hover:text-accent"><Icon name="plus" />Зураг нэмэх</button>

        <details open className="panel mt-4 !py-3 text-sm text-muted">
          <summary className="font-bold text-ink-2">Advanced image settings</summary>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span>Export resolution</span>
            {(["auto", 1, 2, 3, 4, 6] as const).map((value) => <button key={value} aria-pressed={scale === value} onClick={() => { if (value !== "auto" && !vip && value > FREE_MAX_SCALE) { toast("Өндөр чанар нь VIP эрхтэй", "warn"); return; } setScale(value); }} className="chip !min-h-10 tabular-nums">{value === "auto" ? "Max" : `${value}×`}{value !== "auto" && !vip && value > FREE_MAX_SCALE && <Icon name="crown" size={13} className="text-gold" />}</button>)}
          </div>
        </details>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 p-3 backdrop-blur">
        <div className="mx-auto max-w-5xl">
          <button onClick={() => void savePhoto()} disabled={saving} className="btn btn-primary btn-lg w-full !min-h-14">{saving ? "Saving…" : "Save photo"}</button>
          {unpaidInfo && account && (
            <p className="mt-1.5 text-center text-xs text-muted">{unpaidInfo.unpaid === 0 ? "Төлөх skin алга, үнэгүй хадгална" : `${unpaidInfo.unpaid} skin × ${formatMNT(account.skinPrice)}${account.skinCredits ? ` · эрх ${account.skinCredits}` : ""} = ${formatMNT(unpaidInfo.due * account.skinPrice)}`} · VIP бол үнэгүй</p>
          )}
        </div>
      </div>

      {payAsk && account && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-scrim p-4 sm:items-center" onClick={() => !payBusy && setPayAsk(null)}>
          <div role="dialog" aria-modal="true" aria-label="Skin-ийн төлбөр" className="w-full max-w-sm rounded-xl border border-line bg-raised p-5 text-ink" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold">Skin-ийн төлбөр</h3>
            <p className="mt-1 text-sm text-muted">Энгийн эрхээр хадгалахад skin бүр {formatMNT(account.skinPrice)}. VIP эрхтэй бол үнэгүй.</p>
            <div className="mt-4 space-y-1 rounded-lg bg-sunk p-3 text-sm font-semibold">
              <div className="flex justify-between"><span>Төлөх skin</span><span className="tabular-nums">{payAsk.missing}</span></div>
              {account.skinCredits > 0 && <div className="flex justify-between text-muted"><span>Үлдэгдэл эрх</span><span className="tabular-nums">{account.skinCredits}</span></div>}
              <div className="flex justify-between border-t border-line pt-2 text-base font-extrabold"><span>Нийт</span><span className="tabular-nums">{formatMNT(payAsk.missing * account.skinPrice)}</span></div>
            </div>
            <button onClick={() => void payForSkins()} disabled={payBusy} className="btn btn-primary btn-lg mt-4 w-full">{payBusy ? "Түр хүлээнэ үү…" : "QPay-ээр төлөх"}</button>
            <p className="mt-2 text-center text-xs text-muted">Төлсний дараа энд буцаж ирээд “Save photo” дарна. Зураг чинь төхөөрөмж дээрээ хадгалагдсан хэвээр байна.</p>
            <button onClick={() => setPayAsk(null)} disabled={payBusy} className="btn btn-quiet mt-2 w-full">Болих</button>
          </div>
        </div>
      )}
      <button onClick={() => setFbOpen(true)} className="btn fixed bottom-24 right-3 z-30 !min-h-10 rounded-full text-sm shadow-lg"><Icon name="chat" size={16} />Санал, гомдол</button>

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-scrim p-4 sm:items-center" onClick={() => setAddOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Зураг нэмэх" className="w-full max-w-md rounded-xl border border-line bg-raised p-5 text-ink" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">Зураг нэмэх</h2><button onClick={() => setAddOpen(false)} aria-label="Close" className="btn btn-quiet h-10 w-10 !min-h-0 !p-0"><Icon name="close" /></button></div>
            <button onClick={() => { setAddOpen(false); openAutoCrop(); }} className="mb-2 flex w-full items-start gap-3 rounded-lg border border-accent bg-accent-soft p-4 text-left"><Icon name="scissors" size={22} className="mt-0.5 text-accent" /><span><b className="block">Collection screenshot ({cropPlatform === "ios" ? "iOS" : "Android"} crop){vip ? "" : " · VIP"}</b><span className="text-sm text-ink-2">Сонгосон төхөөрөмжийн grid-д тааруулж skin card бүрийг бүтнээр нь crop хийнэ</span></span></button>
            <button onClick={() => { setAddOpen(false); openCategoryUpload("skin"); }} className="mb-2 flex w-full items-start gap-3 rounded-lg border border-line p-4 text-left hover:border-line-strong"><Icon name="folder" size={22} className="mt-0.5 text-ink-2" /><span><b className="block">Өөрөө оруулах</b><span className="text-sm text-muted">Утас эсвэл компьютероосоо зураг сонгох</span></span></button>
            <button onClick={() => { setAddOpen(false); setSkinOpen(true); }} className="flex w-full items-start gap-3 rounded-lg border border-line p-4 text-left hover:border-line-strong"><Icon name="search" size={22} className="mt-0.5 text-ink-2" /><span><b className="block">Skin хайх</b><span className="text-sm text-muted">MLBB skin-ийг нэрээр нь database-аас хайх</span></span></button>
          </div>
        </div>
      )}

      {skinOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-scrim p-4 sm:items-center" onClick={() => setSkinOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="MLBB skin хайх" className="max-h-[85vh] w-full max-w-md overflow-auto rounded-xl border border-line bg-raised p-5 text-ink" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">MLBB skin хайх</h2><button onClick={() => setSkinOpen(false)} aria-label="Close" className="btn btn-quiet h-10 w-10 !min-h-0 !p-0"><Icon name="close" /></button></div>
            <form onSubmit={(e) => { e.preventDefault(); void searchSkins(); }} className="flex gap-2">
              <input value={skinQuery} onChange={(e) => setSkinQuery(e.target.value)} placeholder="Skin-ий нэрийг бичнэ үү" aria-label="Skin-ий нэр" className="field min-w-0 flex-1" />
              <button className="btn btn-ink">{skinBusy ? "…" : "Хайх"}</button>
            </form>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {skinResults.map((r) => <button key={r.name} onClick={() => void pickSkin(r)} className="text-left text-xs font-semibold"><img src={r.image} alt={r.name} className="mb-1 aspect-square w-full rounded-md object-cover" />{r.name}</button>)}
            </div>
          </div>
        </div>
      )}

      {fbOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-scrim p-4 sm:items-center" onClick={() => setFbOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Санал, гомдол" className="w-full max-w-md rounded-xl border border-line bg-raised p-5 text-ink" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-3 text-lg font-bold">Санал, гомдол</h2>
            <div className="mb-3 grid grid-cols-3 gap-2">
              {([["suggestion", "Санал"], ["complaint", "Гомдол"], ["skin", "Skin хүсэлт"]] as const).map(([k, label]) => <button key={k} aria-pressed={fbType === k} onClick={() => setFbType(k)} className="chip justify-center !px-2">{label}</button>)}
            </div>
            <textarea value={fbText} onChange={(e) => setFbText(e.target.value)} rows={5} aria-label="Мессеж" className="field" />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => setFbOpen(false)} className="btn btn-quiet">Болих</button>
              <button onClick={() => void sendFeedback()} className="btn btn-primary">Илгээх</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
