/* กล่อง ⓘ ของแต่ละหมวดในรายละเอียดฟอนต์ (BUGS ข้อ 1036.7) ข้อความอยู่ในทะเบียน src/lib/tips/settings.json
   ขึ้นเฉพาะบรรทัดที่ฟอนต์นี้มี เช่น ฟอนต์ที่ไม่มีอักษรไทยไม่ต้องอธิบายคำว่า Thai */
import type { Tip } from "../../../lib/codecAdv";
import { featureName } from "../../../lib/fontShow/features";
import { tip } from "../../../lib/tips";

const TIPS: Record<string, Tip> = {
  General: tip("fontshow.GENERAL"),
  Format: tip("fontshow.FORMAT"),
  Characters: tip("fontshow.CHARS"),
  Metrics: tip("fontshow.METRICS"),
  "OpenType layout": tip("fontshow.LAYOUT"),
  Styles: tip("fontshow.STYLES"),
  License: tip("fontshow.LICENSE"),
};

/** กล่องของหมวด title · rows บรรทัดที่ขึ้นบนจอ · tags รหัสความสามารถ OpenType ที่ฟอนต์มี */
export function sectionTip(title: string, rows: [string, string][], tags: string[]): Tip {
  const t = TIPS[title] ?? tip("fontshow.GENERAL"),
    // สิทธิ์ฝังมีสี่แบบ อธิบายเฉพาะแบบที่ฟอนต์นี้เป็น (BUGS ข้อ 1313)
    labels = new Set(rows.flatMap(([k, v]) => (k === "Embedding" ? [k, v] : [k]))),
    // ชื่อแบบมีหลายคำ เช่น Bold 700 Italic
    words = new Set(title === "Styles" ? rows.flatMap(([k]) => k.split(" ")) : []);
  const o = t.o?.flatMap((r): [string, string, string, string][] => {
    if (tags.includes(r[0])) return [[`${r[0]} (${featureName(r[0])})`, r[1], r[2], r[3]]];
    return labels.has(r[0]) || words.has(r[0]) ? [r] : [];
  });
  return { ...t, o };
}
