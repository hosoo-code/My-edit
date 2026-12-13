import { TEMPLATES, type TemplateId } from "../lib/template";
import Icon from "./Icon";

export default function TemplatePicker({ value, onChange }: { value: TemplateId; onChange: (id: TemplateId) => void }) {
  return (
    <div className="panel mt-5 !p-3">
      <div className="mb-2 text-sm font-bold text-ink-2">Template сонгох</div>
      <div className="grid grid-cols-2 gap-3">
        {TEMPLATES.map((t) => {
          const active = t.id === value;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(t.id)}
              className={`overflow-hidden rounded-lg border-2 text-left ${active ? "border-accent" : "border-line"}`}
            >
              <div className="aspect-square w-full bg-sunk">
                {t.preview ? <img src={t.preview} alt={t.name} className="h-full w-full object-cover" loading="lazy" /> : null}
              </div>
              <div className={`px-2.5 py-2 ${active ? "bg-accent-soft" : "bg-raised"}`}>
                <div className="flex items-center justify-between gap-1 text-sm font-bold text-ink">
                  <span>{t.name}</span>
                  {active && <Icon name="check" size={16} className="text-accent" />}
                </div>
                <div className="mt-0.5 text-xs leading-snug text-muted">{t.tagline}</div>
              </div>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted">Template солиход оруулсан зургууд устахгүй — зөвхөн байрлал өөрчлөгдөнө.</p>
    </div>
  );
}
