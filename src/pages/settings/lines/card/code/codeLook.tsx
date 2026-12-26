/* หน้าตาของช่องโค้ดที่ผู้ใช้เลือกไว้ ธีม ขนาดตัวหนังสือ แผนที่ย่อ จำไว้ในเครื่อง (BUGS ข้อ 1225.7)
   ธีมใช้สีชุดเดียวกับธีมตัวเขียนโค้ดของผังไฟล์ */
import { useState, type CSSProperties } from "react";
import { THEMES, type Theme } from "../../tree/treeThemes";
import type { Ink } from "./ink";

export type Look = {
  theme: string;
  size: number;
  wrap: boolean;
  /** รวมบรรทัดที่ตัวจัดบรรทัดถ่างออก */ pack: boolean;
  map: boolean;
  /** ความกว้างของแผนที่ย่อ */ mapW: number;
};
export const LOOK: Look = { theme: "app", size: 13, wrap: false, pack: false, map: true, mapW: 84 };
export const SIZE_MIN = 10,
  SIZE_MAX = 22;
const KEY = "file-card-code";
const load = (): Look => {
  try {
    return { ...LOOK, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Look>) };
  } catch {
    return LOOK;
  }
};
export function useLook() {
  const [look, setLook] = useState(load);
  const save = (x: Partial<Look>) => {
    const next = { ...look, ...x };
    setLook(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };
  return [look, save] as const;
}

export const CODE_THEMES = THEMES.filter((t) => t.id === "app" || t.group === "ตัวเขียนโค้ด");
export const codeTheme = (id: string): Theme => (CODE_THEMES.find((t) => t.id === id) ?? CODE_THEMES[0])!;

/** สีของธีม ส่งเป็นตัวแปรให้ไฟล์สไตล์ · แบบตามโปรแกรมใช้ค่าในไฟล์สไตล์ */
export function paint(t: Theme): CSSProperties {
  if (t.id === "app" || !t.files) return {};
  const f = t.files;
  return {
    "--cd-bg": t.c.bg,
    "--cd-ink": t.c.ink,
    "--cd-no": t.c.dim,
    "--cd-c": t.c.dim,
    "--cd-s": f.ts,
    "--cd-n": t.c.num,
    "--cd-k": f.css,
    "--cd-t": f.tsx,
    "--cd-f": f.script,
    "--cd-hit": t.c.cur,
  } as CSSProperties;
}

/** [สี, เริ่มที่, ยาว] ของแต่ละแถวในรูปตัวอย่าง */
const SAMPLE: [Ink, number, number][][] = [
  [["c", 4, 26]],
  [
    ["k", 4, 9],
    ["f", 15, 13],
    ["", 30, 8],
  ],
  [
    ["k", 9, 7],
    ["t", 18, 11],
    ["n", 31, 7],
  ],
  [
    ["f", 9, 12],
    ["s", 23, 20],
  ],
  [["", 4, 5]],
];
/** รูปตัวอย่างของธีมในช่องเลือก โค้ดห้าบรรทัดย่อ ๆ ด้วยสีจริงของธีมนั้น */
export const CodeThumb = ({ t }: { t: Theme }) => (
  <svg className="theme-thumb fc-thumb" width="54" height="34" viewBox="0 0 54 34" style={paint(t)} data-thumb={t.id}>
    <rect width="54" height="34" rx="4" style={{ fill: "var(--cd-bg)" }} />
    {SAMPLE.flatMap((row, i) =>
      row.map(([k, x, w]) => (
        <rect
          key={`${i}-${x}`}
          x={x}
          y={4 + i * 6}
          width={w}
          height="3"
          rx="1"
          style={{ fill: k ? `var(--cd-${k})` : "var(--cd-ink)" }}
        />
      )),
    )}
  </svg>
);
