/* ภาพสรุปทั้งเรื่อง (contact sheet) แบบ MPC-HC File > Save Thumbnails (AUDIT-2026-12-12 ข้อ 85 · BUGS ข้อ 482.10)
   ตัวคิดตำแหน่งกับตัววาดลงผืนวาด (canvas) ใช้ในหน้าต่างปรับแต่ง ContactSheetDialog.tsx · ปรับแล้ววาดใหม่ทันที ไม่ต้องถอดภาพใหม่
   หัวภาพบอกชื่อไฟล์ ขนาด ความยาว ภาพ เสียง แบบหัวของ MPC-HC · เวลาของแต่ละภาพมุมขวาล่าง · ฟอนต์ของโปรแกรม ภาษาไทยขึ้นถูก */

export type SheetOpts = {
  cols: number;
  rows: number;
  width: number;
  gap: number;
  header: boolean;
  times: boolean;
  dark: boolean;
};
export type Rect = { x: number; y: number; w: number; h: number };

/** ความสูงของหัวภาพ (สามบรรทัด) ตามความกว้างแผ่น */
export const headerH = (width: number) => Math.round(Math.max(72, width * 0.05));

/** ความกว้างของภาพเล็กหนึ่งช่อง จำนวนเต็มคู่ ถอดภาพมาเท่านี้พอดี ไม่ต้องย่ออีกรอบ */
export const tileW = (o: Pick<SheetOpts, "cols" | "width" | "gap">) =>
  Math.max(80, Math.floor((o.width - o.gap * (o.cols + 1)) / o.cols / 2) * 2);

/** ตำแหน่งทุกช่อง เรียงซ้ายไปขวา บนลงล่าง กับขนาดทั้งแผ่น · ar = กว้างหารสูงของภาพในหนัง */
export function layout(o: SheetOpts, ar: number): { w: number; h: number; top: number; tiles: Rect[] } {
  const tw = tileW(o),
    th = Math.round(tw / (ar > 0 ? ar : 16 / 9));
  const top = o.header ? headerH(o.width) : 0;
  const tiles: Rect[] = [];
  for (let r = 0; r < o.rows; r++)
    for (let c = 0; c < o.cols; c++)
      tiles.push({ x: o.gap + c * (tw + o.gap), y: top + o.gap + r * (th + o.gap), w: tw, h: th });
  return { w: o.width, h: top + o.gap + o.rows * (th + o.gap), top, tiles };
}

/** เวลาแบบ ชั่วโมง:นาที:วินาที */
export const clock = (t: number) => {
  const s = Math.max(0, Math.floor(t));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`;
};

/** ขนาดไฟล์แบบ GB หรือ MB */
export const sizeText = (b: number) =>
  b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(2)} GB` : `${(b / 1024 ** 2).toFixed(1)} MB`;

/** วาดทั้งแผ่น · lines หัวภาพสามบรรทัด · imgs ภาพเล็กตามลำดับช่อง · times เวลาของแต่ละภาพ */
export function draw(
  cv: HTMLCanvasElement,
  o: SheetOpts,
  ar: number,
  lines: string[],
  imgs: (HTMLImageElement | null)[],
  times: number[],
  font: string,
) {
  const L = layout(o, ar);
  cv.width = L.w;
  cv.height = L.h;
  const g = cv.getContext("2d");
  if (!g) return L;
  g.fillStyle = o.dark ? "#141214" : "#f7f4f5";
  g.fillRect(0, 0, L.w, L.h);
  if (o.header) {
    const fs = Math.round(L.top / 4.6);
    g.textBaseline = "top";
    lines.slice(0, 3).forEach((t, i) => {
      g.font = `${i === 0 ? 700 : 400} ${i === 0 ? Math.round(fs * 1.15) : fs}px ${font}`;
      g.fillStyle = o.dark ? (i === 0 ? "#ffffff" : "#d9d2d6") : i === 0 ? "#201a1d" : "#4d4448";
      g.fillText(t, o.gap + 4, Math.round(L.top * 0.12 + i * fs * 1.45), L.w - o.gap * 2 - 8);
    });
  }
  L.tiles.forEach((r, i) => {
    const im = imgs[i];
    if (im) g.drawImage(im, r.x, r.y, r.w, r.h);
    else {
      g.fillStyle = o.dark ? "#2a2528" : "#e6dfe2";
      g.fillRect(r.x, r.y, r.w, r.h);
    }
    if (o.times && times[i] != null) {
      const fs = Math.max(11, Math.round(r.w / 14)),
        t = clock(times[i]);
      g.font = `600 ${fs}px ${font}`;
      g.textBaseline = "alphabetic";
      const tw = g.measureText(t).width,
        pad = Math.round(fs * 0.35);
      g.fillStyle = "rgba(0,0,0,0.6)";
      g.fillRect(r.x + r.w - tw - pad * 3, r.y + r.h - fs - pad * 2, tw + pad * 2, fs + pad * 1.4);
      g.fillStyle = "#ffffff";
      g.fillText(t, r.x + r.w - tw - pad * 2, r.y + r.h - pad * 1.6);
    }
  });
  return L;
}
