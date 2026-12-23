/* คิดเลขสี · แปลงสีตระกูลชมพูให้เข้าโทนที่เลือก และวัดความต่างของคู่สี (ไม่แตะหน้าจอ)
   แยกจาก tones.ts ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) */
import type { Tone } from "./list";

const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHsl = ([r0, g0, b0]: number[]): [number, number, number] => {
  const r = r0 / 255,
    g = g0 / 255,
    b = b0 / 255,
    a = Math.max(r, g, b),
    z = Math.min(r, g, b),
    l = (a + z) / 2,
    d = a - z;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = a === r ? ((g - b) / d + 6) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
};
const fromHsl = (h: number, s: number, l: number) => {
  const c = (1 - Math.abs(2 * l - 1)) * s,
    x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
    m = l - c / 2;
  const [a, b, d] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return [a, b, d].map((v) => Math.round((v + m) * 255));
};
/** bg = สีพื้น · พื้นอ่อนของปุ่มเหลือง เขียว แดง ในโทนมืดต้องมืดตาม เพราะตัวหนังสือบนพื้นถูกแปลงให้สว่างแล้ว เดิมเหลืองอ่อนบนครีมอ่านไม่ออก (BUGS ข้อ 835) */
function mapRgb(tone: Tone, rgb: number[], bg: boolean) {
  const [h, s, l] = toHsl(rgb),
    chroma = Math.max(...rgb) - Math.min(...rgb),
    pure = chroma === 0;
  const family = (h >= 300 && h <= 352 && chroma > 2) || ((h > 352 || h <= 30) && chroma > 2 && chroma < 40);
  if (!family && !pure && tone.dark && bg && l > 0.82) return fromHsl(h, Math.min(s, 0.4), 0.17);
  if (!family && !pure && tone.dark && l < 0.6) return fromHsl(h, Math.min(s, 0.75), 0.78);
  if (!family && !(pure && (l === 1 || tone.dark))) return rgb;
  if (pure && l === 1) return hexRgb(tone.v.surface);
  const [th, ts] = toHsl(hexRgb(tone.v.accent));
  let L = l,
    S = Math.min(s, ts + 0.12);
  if (l > 0.82) S = Math.min(S, ts * 0.9);
  if (l < 0.4) S = Math.min(S, ts * 0.75);
  if (tone.dark) {
    L = 1 - l * 0.92;
    S = Math.min(S, 0.3);
    if (L > 0.55 && chroma > 60) {
      S = ts;
      L = Math.max(L, 0.72);
    }
  }
  return fromHsl(th, S, L);
}
/** แปลงทุกสีในข้อความสไตล์ให้เข้าโทนนี้ */
export const mapColors = (tone: Tone, val: string, bg = false) =>
  val
    .replace(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)((?:[ ,/]+[\d.]+%?)?)\s*\)/g, (_m, r, g, b, rest: string) => {
      const c = mapRgb(tone, [+r, +g, +b], bg);
      const al = rest.replace(/[ ,/]+/, "").trim();
      return al ? `rgba(${c.join(",")},${al})` : `rgb(${c.join(",")})`;
    })
    .replace(
      /#[0-9a-fA-F]{6}\b/g,
      (m) =>
        "#" +
        mapRgb(tone, hexRgb(m), bg)
          .map((x) => x.toString(16).padStart(2, "0"))
          .join(""),
    );

const lum = (h: string) => {
  const c = hexRgb(h)
    .map((x) => x / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** คู่สีที่จางสุดของโทนนี้ เกณฑ์ 4.5 */
export function minContrast(t: Tone) {
  const v = t.v;
  const list: string[][] = [
    ["ตัวหนังสือ", v.txt, v.canvas],
    ["ตัวรอง", v.txt2, v.canvas],
    ["ตัวจาง", v.txt3, v.surface],
    ["ตัวจางบนพื้นรอง", v.txt3, v.panel],
    ["ปุ่มหลัก", v.on, v.accent],
    ["ปุ่มหลักตอนชี้", v.on, v["accent-h"]],
    ["ที่เลือก", v["soft-ink"], v.soft],
    ["เมนู", v["side-txt"], v.side],
    ["เมนูจาง", v["side-txt2"], v.side],
    ["เมนูที่เลือก", v["side-ontxt"], v["side-on"]],
    ["ป้ายดี", v["ok-ink"], v["ok-bg"]],
    ["ป้ายเตือน", v["warn-ink"], v["warn-bg"]],
    ["ป้ายผิด", v["bad-ink"], v["bad-bg"]],
    ["ตัวหนังสือแดงบนขาว", v["bad-ink"], v.surface],
    ["ตัวหนังสือแดงบนพื้นรอง", v["bad-ink"], v.panel],
    ["ปุ่มยืนยันตอนชี้", v.surface, v["ok-ink"]],
    ["ตัวเน้นบนขาว", v["soft-ink"], v.surface],
    ["ตัวเน้นบนพื้นรอง", v["soft-ink"], v.panel],
    ["ตัวจางบนแถบเอียง", v.txt3, v.st2],
    ["ตัวรองบนพื้นรอง", v.txt2, v.panel],
    ["ตัวจางบนพื้น", v.txt3, v.canvas],
    ["สีเน้นบนพื้น", v.accent, v.canvas],
    ["สีเน้นบนขาว", v.accent, v.surface],
    ["ตัวรองในที่เลือก", v.txt2, v.soft],
    ["เมนูจางตอนชี้", v["side-txt2"], v["side-hover"]],
    ["เมนูตอนชี้", v["side-txt"], v["side-hover"]],
  ];
  return Math.min(...list.map(([, a, b]) => ratio(a, b)));
}
