/* วิดีโอจำลองแบบ Aegisub ขนาด อัตราเฟรม ชื่อที่จำไว้ในไฟล์ ASS และสีตารางหมากรุก (video_provider_dummy.cpp · dialog_dummy_video.cpp) (แบ่งไฟล์ BUGS ข้อ 1294) */
import { Framerate } from "./framerate";

export type DummySpec = {
  fps: string;
  frames: number;
  w: number;
  h: number;
  r: number;
  g: number;
  b: number;
  pattern: boolean;
};
/** ค่าตั้งต้นของ Aegisub (default_config.json) */
export const DUMMY_DEFAULT: DummySpec = {
  fps: "24000/1001",
  frames: 40000,
  w: 1280,
  h: 720,
  r: 47,
  g: 163,
  b: 254,
  pattern: false,
};
/** ขนาดสำเร็จรูป 12 ขนาดตามหน้าต่างวิดีโอจำลองของ Aegisub */
export const DUMMY_SIZES: { w: number; h: number; label: string }[] = [
  { w: 640, h: 480, label: "SD จอ 4:3" },
  { w: 704, h: 480, label: "SD anamorphic" },
  { w: 640, h: 360, label: "SD จอกว้าง" },
  { w: 704, h: 396, label: "SD จอกว้าง" },
  { w: 640, h: 352, label: "SD จอกว้าง MOD16" },
  { w: 704, h: 400, label: "SD จอกว้าง MOD16" },
  { w: 1024, h: 576, label: "SuperPAL จอกว้าง" },
  { w: 1280, h: 720, label: "HD 720p" },
  { w: 1920, h: 1080, label: "FHD 1080p" },
  { w: 2560, h: 1440, label: "QHD 1440p" },
  { w: 3840, h: 2160, label: "4K UHD 2160p" },
  { w: 1080, h: 1920, label: "FHD แนวตั้ง" },
];

/** อัตราเฟรมของวิดีโอจำลอง ทศนิยมหรือเศษส่วน (TryParseFramerate) · ใช้ไม่ได้ = null */
export function dummyRate(fps: string, frames = 0): Framerate | null {
  const s = fps.trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Framerate.fps(parseFloat(s), frames);
  const m = /^(\d+)\/(\d+)$/.exec(s);
  return m ? Framerate.ratio(parseInt(m[1], 10), parseInt(m[2], 10), frames) : null;
}

/** ชื่อแบบที่ Aegisub จำไว้ในไฟล์ ASS `?dummy:fps:เฟรม:กว้าง:สูง:r:g:b:c` */
export const dummyName = (d: DummySpec) =>
  `?dummy:${d.fps}:${d.frames}:${d.w}:${d.h}:${d.r}:${d.g}:${d.b}:${d.pattern ? "c" : ""}`;
export function parseDummy(s: string): DummySpec | null {
  const p = s.trim().split(":");
  if (p[0] !== "?dummy" || p.length < 8) return null;
  const n = p.slice(2, 8).map((x) => parseInt(x, 10));
  if (n.some((x) => !isFinite(x)) || !dummyRate(p[1])) return null;
  const [frames, w, h, r, g, b] = n;
  if (frames < 1 || w < 1 || h < 1) return null;
  return { fps: p[1], frames, w, h, r: r & 255, g: g & 255, b: b & 255, pattern: p[8] === "c" };
}

/** สีอ่อนของตารางหมากรุก · Aegisub แปลงเป็น HSL เพิ่มความสว่าง 24 จาก 255 ล้นแล้วลด 48 แทน */
export function dummyLight(r: number, g: number, b: number): [number, number, number] {
  const R = r / 255,
    G = g / 255,
    B = b / 255,
    mx = Math.max(R, G, B),
    mn = Math.min(R, G, B);
  let h = 0,
    s = 0;
  const l0 = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn;
    s = l0 > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === R ? (G - B) / d + (G < B ? 6 : 0) : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h /= 6;
  }
  // เพิ่ม 24 แบบตัวเลข 0 ถึง 255 · ล้นแล้ว Aegisub ลด 48 จากค่าที่ล้น จึงได้ค่าเดิมลบ 24 (สีสว่างมากได้สีเข้มขึ้นแทน)
  let l8 = Math.round(l0 * 255) + 24;
  if (l8 > 255) l8 -= 48;
  const l = l8 / 255;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s,
    p = 2 * l - q;
  const hue = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  return [Math.round(hue(h + 1 / 3) * 255), Math.round(hue(h) * 255), Math.round(hue(h - 1 / 3) * 255)];
}
