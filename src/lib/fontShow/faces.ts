/* ไฟล์ฟอนต์ครบทุกน้ำหนักสำหรับหน้าโชว์ฟอนต์ (BUGS ข้อ 1036)
   ใช้ชื่อแยก (FS …) จากที่โปรแกรมใช้ เพิ่มน้ำหนักที่นี่จึงไม่ทำให้ตัวหนาบางของหน้าอื่นเปลี่ยน · เบราว์เซอร์โหลดเฉพาะไฟล์ที่ใช้วาดจริง */
import type { FontFacts } from "./facts";
import type { FontId } from "./list";

const URLS = import.meta.glob<string>(
  [
    "/node_modules/@fontsource/{sarabun,roboto,gloock,dm-serif-display,zen-kaku-gothic-new,ibm-plex-sans-jp,shippori-mincho,zen-old-mincho}/files/*-{japanese,thai,vietnamese,latin,latin-ext,cyrillic,cyrillic-ext,greek,greek-ext,math,symbols}-[1-9]00-*.woff2",
    "/node_modules/@fontsource/{inter,roboto-mono,dejavu-mono,cascadia-mono,vt323}/files/*.woff2",
    "/node_modules/@fontsource-variable/fraunces/files/*-full-*.woff2",
  ],
  { query: "?url", import: "default", eager: true },
);
/** แยกจากข้างบน รวมในรายการเดียวแล้ว Vite ข้าม node_modules ทั้งหมด ฟอนต์อื่นหายหมด */
const OWN = import.meta.glob<string>("/src/assets/fonts/*.woff", { query: "?url", import: "default", eager: true });
const byName = new Map(Object.entries({ ...URLS, ...OWN }).map(([k, v]) => [k.slice(k.lastIndexOf("/") + 1), v]));
/** ชื่อเต็มของฟอนต์ในเครื่อง Windows แต่ละน้ำหนัก i คือตัวเอียง · ไม่ได้แนบไปกับโปรแกรม */
const LOCAL: Partial<Record<FontId, Record<string, string[]>>> = {
  yugothic: {
    300: ["Yu Gothic Light", "YuGothic-Light"],
    400: ["Yu Gothic Regular", "YuGothic-Regular"],
    500: ["Yu Gothic Medium", "YuGothic-Medium"],
    700: ["Yu Gothic Bold", "YuGothic-Bold"],
  },
  segoe: {
    300: ["Segoe UI Light", "SegoeUI-Light"],
    400: ["Segoe UI", "SegoeUI"],
    600: ["Segoe UI Semibold", "SegoeUI-Semibold"],
    700: ["Segoe UI Bold", "SegoeUI-Bold"],
    "400i": ["Segoe UI Italic", "SegoeUI-Italic"],
    "700i": ["Segoe UI Bold Italic", "SegoeUI-BoldItalic"],
  },
  consolas: {
    400: ["Consolas"],
    700: ["Consolas Bold", "Consolas-Bold"],
    "400i": ["Consolas Italic", "Consolas-Italic"],
    "700i": ["Consolas Bold Italic", "Consolas-BoldItalic"],
  },
  tahoma: { 400: ["Tahoma"], 700: ["Tahoma Bold", "Tahoma-Bold"] },
  sans98: { 400: ["Microsoft Sans Serif", "MicrosoftSansSerif"] },
};

const done = new Set<FontId>();
export const showFamily = (id: FontId) => `FS ${id}`;
/** ลงทะเบียนทุกแบบของฟอนต์นี้ครั้งเดียว · ชุดละตินอยู่ท้ายสุด ตัวที่มีสองไฟล์ใช้ของชุดละติน */
export function addFaces(f: FontFacts) {
  if (done.has(f.id)) return;
  done.add(f.id);
  const wght = f.axes.find((a) => a.tag === "wght");
  for (const s of f.styles) {
    const files = [...s.files].sort(
      (a, b) =>
        Number(a.sub === "latin") - Number(b.sub === "latin") ||
        Number(b.sub === "japanese") - Number(a.sub === "japanese"),
    );
    for (const x of files) {
      const url = byName.get(x.file),
        names = LOCAL[f.id]?.[s.w + (s.italic ? "i" : "")];
      const src = names ? names.map((n) => `local("${n}")`).join(", ") : url && `url("${url}")`;
      if (!src) continue;
      document.fonts.add(
        new FontFace(showFamily(f.id), src, {
          weight: wght ? `${wght.min} ${wght.max}` : String(s.w),
          style: s.italic ? "italic" : "normal",
          unicodeRange: f.subsets[x.sub] || undefined,
          display: "block",
        }),
      );
    }
  }
}
