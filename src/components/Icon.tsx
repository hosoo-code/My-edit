const PATHS = {
  crown: "M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5L3 8zM5.5 21h13",
  scissors: "M6 9a3 3 0 100-6 3 3 0 000 6zm0 12a3 3 0 100-6 3 3 0 000 6zM8.1 7.9L20 19M8.1 16.1L20 5",
  folder: "M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zm9 3l-4.5-4.5",
  gear: "M12 15a3 3 0 100-6 3 3 0 000 6zm7.4-3a7.4 7.4 0 00-.1-1.2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 00-2.1-1.2L14.4 3h-4l-.4 2.6a7.6 7.6 0 00-2.1 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 000 2.4l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 002.1 1.2l.4 2.6h4l.4-2.6a7.6 7.6 0 002.1-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  chat: "M4 5h16v11H9l-5 4V5z",
  moon: "M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z",
  sun: "M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  check: "M5 12.5l4.5 4.5L19 7.5",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  back: "M15 5l-7 7 7 7",
  android: "M7 9h10v8a1 1 0 01-1 1H8a1 1 0 01-1-1V9zM7 9a5 5 0 0110 0M9.5 5.5L8.5 4M14.5 5.5l1-1.5",
  apple: "M12 7c1.5-2 3.6-1.7 4-1.7-.1 1.8-1.2 3.7-4 3.7zM12 8.5c-2.5-1.5-6 .3-6 4.4 0 3.2 2.2 7.1 4.2 7.1 1 0 1.2-.6 1.8-.6s.8.6 1.8.6c2 0 4.2-3.5 4.2-5.4-2-.9-3-3.9-.5-5.7-1.2-1.4-3.5-1.3-5.5-.4z",
} as const;

export type IconName = keyof typeof PATHS;

export default function Icon({ name, size = 18, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d={PATHS[name]} />
    </svg>
  );
}
