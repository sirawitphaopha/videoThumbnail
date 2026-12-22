/* ข้อมูลกับภาพหนังจำลองของมอคอัปหน้าฉาก scene-page.html (BUGS ข้อ 1047.2)
   ภาพวาดเองด้วย SVG ขยับตามเวลาจริง ไม่ใช่ภาพจากหนังเรื่องไหน */

export const FPS = 24000 / 1001;
export const DUR = 5400;
export const MOVIE = "ดาวเหนือ (2023)";
export const frameOf = (t: number) => Math.round(t * FPS);
export const timeOf = (n: number) => n / FPS;

/** สุ่มแบบได้ค่าเดิมทุกครั้ง */
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** จุดเปลี่ยนฉากของหนังทั้งเรื่อง ห่างกัน 2 ถึง 9 วินาที ตรงเฟรมพอดี */
export const CUTS: number[] = [0];
for (let i = 1, t = 0; t < DUR; i++) {
  t += 2 + rnd(i) * 7;
  CUTS.push(timeOf(frameOf(t)));
}
const shotAt = (t: number) => {
  let lo = 0;
  let hi = CUTS.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if ((CUTS[m] ?? 0) <= t + 1e-6) lo = m;
    else hi = m - 1;
  }
  return lo;
};
/** ความดังของเสียงที่เวลา t ค่า 0 ถึง 1 ใช้วาดคลื่นเสียง */
export const loud = (t: number) => {
  const s = shotAt(t);
  const talk = Math.max(0, Math.sin(t * 2.1 + s)) * (rnd(s + 40) > 0.4 ? 0.7 : 0.15);
  return Math.min(1, 0.08 + talk * (0.5 + 0.5 * rnd(Math.floor(t * 40))) + 0.12 * rnd(Math.floor(t * 90)));
};

const stars = Array.from({ length: 46 }, (_, i) => [rnd(i) * 480, rnd(i + 99) * 165, 0.4 + rnd(i + 7) * 1.1] as const);
const sky = (a: string, b: string, c: string) =>
  `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".62" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs><rect width="480" height="270" fill="url(#s)"/>`;
const starry = (dx: number) =>
  stars.map(([x, y, r]) => `<circle cx="${((x + dx + 480) % 480).toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#fff" opacity=".8"/>`).join("");
const north = (x: number, y: number, k: number) =>
  `<g transform="translate(${x.toFixed(1)} ${y}) scale(${k.toFixed(2)})"><circle r="15" fill="#cfe9ff" opacity=".22"/><path d="M0-13 2-2 13 0 2 2 0 13-2 2-13 0-2-2z" fill="#fff"/></g>`;
const sea = (p: number, c: string, c2: string) => {
  const w = (y: number, a: number, k: number) => {
    let d = `M0 270V${y}`;
    for (let x = 0; x <= 480; x += 24) d += `L${x} ${(y + Math.sin(x / 38 + p * k) * a).toFixed(1)}`;
    return d + "V270z";
  };
  return `<path d="${w(186, 3, 9)}" fill="${c}"/><path d="${w(214, 5, 13)}" fill="${c2}"/>`;
};
const boat = (x: number, p: number, k = 1) =>
  `<g transform="translate(${x.toFixed(1)} ${(188 + Math.sin(p * 11) * 3).toFixed(1)}) rotate(${(Math.sin(p * 9) * 2.5).toFixed(1)}) scale(${k})"><path d="M-46 0H46L34 17H-34z" fill="#1c130f"/><path d="M0-66V0" stroke="#1c130f" stroke-width="3"/><path d="M4-62 36-8H4z" fill="#e9dcc4"/><path d="M-4-50-26-8H-4z" fill="#cdbb9c"/><circle cx="-34" cy="-5" r="4" fill="#ffce6b"/></g>`;

/** ภาพของเฟรมที่เวลา t · สี่มุมกล้องสลับกันตามจุดเปลี่ยนฉาก ของในภาพเดินตามเวลาในช็อตนั้น */
function draw(t: number): string {
  const s = shotAt(t);
  const a = CUTS[s] ?? 0;
  const p = (t - a) / Math.max(0.1, (CUTS[s + 1] ?? DUR) - a);
  const warm = t > 5000;
  const base = warm ? sky("#31406e", "#c96f5a", "#f6c27a") : t > 2800 && t < 3100 ? sky("#161a22", "#2f3a46", "#566571") : sky("#081226", "#14305a", "#3f7793");
  const kind = s % 4;
  if (kind === 0) return base + starry(0) + north(330, 44, 1) + sea(p, "#0f2c47", "#081b30") + boat(90 + p * 250, p);
  if (kind === 1) return base + starry(-p * 40) + north(240 - p * 40, 92, 1.7 + p * 0.9) + `<path d="M0 270V236Q120 214 240 232T480 226V270z" fill="#071424"/>`;
  if (kind === 2)
    return `${base + starry(0) + sea(p, "#0f2c47", "#081b30")}<path d="M96 88 ${(300 + p * 150).toFixed(0)} ${(28 + p * 70).toFixed(0)} ${(320 + p * 150).toFixed(0)} ${(74 + p * 70).toFixed(0)}z" fill="#ffe9ae" opacity=".3"/><path d="M82 196 88 92H104L110 196z" fill="#e7e2da"/><path d="M84 160H108L107 140H85z" fill="#b8433f"/><rect x="86" y="78" width="20" height="15" fill="#ffe08a"/><path d="M83 78 96 64 109 78z" fill="#3a2a2a"/><path d="M40 214Q96 178 156 214z" fill="#14100f"/>${boat(400 - p * 60, p, 0.45)}`;
  return `${base + starry(0) + north(110, 52, 1.1)}<path d="M0 222H480V270H0z" fill="#1c130f"/><path d="M0 214H480" stroke="#4a342a" stroke-width="7"/><g transform="translate(${(290 - p * 26).toFixed(1)} 214)"><path d="M-34 8Q-38-64 0-70 38-64 34 8z" fill="#0d1420"/><circle cy="-90" r="19" fill="#c79a7c"/><path d="M-22-94Q0-124 22-94z" fill="#0d1420"/><rect x="-26" y="-96" width="52" height="6" fill="#0d1420"/></g><circle cx="${(214 - p * 20).toFixed(0)}" cy="188" r="9" fill="#ffcf70"/><circle cx="${(214 - p * 20).toFixed(0)}" cy="188" r="26" fill="#ffcf70" opacity=".18"/>`;
}
const memo = new Map<number, string>();
export function frameUrl(t: number): string {
  const n = frameOf(t);
  const old = memo.get(n);
  if (old) return old;
  const u = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 480 270">${draw(timeOf(n))}</svg>`)}`;
  if (memo.size > 900) memo.clear();
  memo.set(n, u);
  return u;
}

/** ฉากหนึ่งฉาก · file ตัดเป็นไฟล์แล้ว ไม่มี แท็กเวลาไว้ในหนัง · other มาจากหนังเรื่องอื่น */
export type Scene = { id: number; name: string; a: number; b: number; tags: string[]; note: string; file?: string; other?: string; size: string };
const cutNear = (t: number) => CUTS.reduce((p, c) => (Math.abs(c - t) < Math.abs(p - t) ? c : p), 0);
const sc = (id: number, name: string, a: number, b: number, tags: string[], more: Partial<Scene> = {}): Scene => ({
  id,
  name,
  a: cutNear(a),
  b: cutNear(b),
  tags,
  note: "",
  size: "1920 × 1080",
  ...more,
});
export const SCENES: Scene[] = [
  sc(1, "เรือออกจากท่า", 252, 348, ["ทะเล"]),
  sc(2, "ดาวเหนือขึ้น", 1263, 1378, ["ทะเล", "ท้องฟ้าสวย"], { note: "เพลงขึ้นพอดีกับดาว" }),
  sc(3, "พายุกลางทะเล", 2850, 3062, ["ทะเล", "ตื่นเต้น"], { file: "ดาวเหนือ (2023) พายุกลางทะเล.mkv" }),
  sc(4, "", 4095, 4121, []),
  sc(5, "แสงแรก", 5042, 5170, ["ท้องฟ้าสวย"]),
];
/** ฉากจากหนังเรื่องอื่นที่ขนาดภาพไม่เท่ากัน ใช้ในกรอบที่ต่อตรง ๆ ไม่ได้ */
export const FOREIGN: Scene = sc(6, "ไฟท่าเรือ", 5010, 5048, ["ทะเล"], { other: "Harbor Lights (2021)", size: "3840 × 2160" });

export const clock = (t: number, digits = 1) => {
  const p = 10 ** digits;
  const v = Math.round(t * p) / p;
  const h = Math.floor(v / 3600);
  const m = Math.floor((v % 3600) / 60);
  const s = (v % 60).toFixed(digits).padStart(digits ? 3 + digits : 2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
};
