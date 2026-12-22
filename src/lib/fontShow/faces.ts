/* ไฟล์ฟอนต์ครบทุกน้ำหนักสำหรับหน้าโชว์ฟอนต์ (BUGS ข้อ 1036)
   ใช้ชื่อแยก (FS …) จากที่โปรแกรมใช้ เพิ่มน้ำหนักที่นี่จึงไม่ทำให้ตัวหนาบางของหน้าอื่นเปลี่ยน · เบราว์เซอร์โหลดเฉพาะไฟล์ที่ใช้วาดจริง */
import type { FontFacts } from "./facts";
import type { FontId } from "./list";

const URLS = import.meta.glob<string>(
  [
    "/node_modules/@fontsource/{sarabun,roboto,gloock,dm-serif-display,zen-kaku-gothic-new,ibm-plex-sans-jp,shippori-mincho,zen-old-mincho}/files/*-{japanese,thai,vietnamese,latin,latin-ext,cyrillic,cyrillic-ext,greek,greek-ext,math,symbols}-[1-9]00-*.woff2",
    "/node_modules/@fontsource-variable/fraunces/files/*-full-*.woff2",
  ],
  { query: "?url", import: "default", eager: true },
);
const byName = new Map(Object.entries(URLS).map(([k, v]) => [k.slice(k.lastIndexOf("/") + 1), v]));
/** ชื่อเต็มของ Yu Gothic แต่ละน้ำหนักในเครื่อง Windows */
const LOCAL: Record<number, string> = { 300: "Light", 400: "Regular", 500: "Medium", 700: "Bold" };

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
        n = LOCAL[s.w];
      const src = f.id === "yugothic" ? `local("Yu Gothic ${n}"), local("YuGothic-${n}")` : url && `url("${url}")`;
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
