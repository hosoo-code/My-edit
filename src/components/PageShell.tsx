import { useEffect, useState, type ReactNode } from "react";
import Icon from "./Icon";

export function useTheme() {
  const [dark, setDark] = useState(() => { try { return localStorage.getItem("lynx-theme") !== "light"; } catch { return true; } });
  useEffect(() => { document.documentElement.classList.toggle("lynx-dark", dark); }, [dark]);
  const toggle = () => setDark((d) => { const n = !d; try { localStorage.setItem("lynx-theme", n ? "dark" : "light"); } catch { /* ignore */ } return n; });
  return { dark, toggle };
}

/** Theme switch: shows the mode you will get, not the one you are in. */
export function ThemeButton({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  return (
    <button onClick={toggle} aria-label={dark ? "Гэрэлтэй горим" : "Харанхуй горим"} className="btn btn-quiet h-11 w-11 !min-h-0 !p-0">
      <Icon name={dark ? "sun" : "moon"} />
    </button>
  );
}

export const card = "panel";
export const field = "field";
export const primaryBtn = "btn btn-primary";
export const navLink = "btn btn-quiet !min-h-10 text-sm";

export function BackLink() {
  return <a href="/" className={navLink}><Icon name="back" size={16} />Нүүр</a>;
}

export function Brand() {
  return (
    <a href="/" className="flex items-center gap-2.5">
      <img src="/logo.png" alt="" className="h-10 w-10 rounded-[10px]" />
      <span className="text-lg font-extrabold tracking-tight">Arhat Edit</span>
    </a>
  );
}

export default function PageShell({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const { dark, toggle } = useTheme();
  return (
    <div className="min-h-screen bg-paper pb-16 text-ink">
      <header className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 pt-4">
        <Brand />
        <div className="flex items-center gap-2">
          {right}
          <ThemeButton dark={dark} toggle={toggle} />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4">{children}</main>
    </div>
  );
}
