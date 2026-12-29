/* ปกเต็มของกล่องที่ดึงออกจากชั้น (BUGS ข้อ 1385) ปกกางที่มีสันใช้รูปเดิมทั้งใบ
   รูปที่ขาดด้านไหน ประกอบเป็นปกกางใหม่ในหน่วยความจำ ไม่แตะไฟล์ปก · ด้านหลังที่ไม่มีรูปเขียนค่าย รหัส ชื่อเรื่อง และนักแสดง */
import { thumbUrl } from "../../../lib/api";
import { CASE } from "./dvdModel";
import type { Film } from "./dvdStage";
import { fakeSpine, fitText, inkOn } from "./fakeSpine";

export type FilmInfo = {
  id: string;
  code: string;
  title: string;
  studio: string;
  /** นักแสดงคั่นด้วยจุลภาค */
  who: string;
  /** สีประจำเรื่อง */
  fill: string;
  /** ปกเต็มกับกรอบในรูปนั้น จุดเริ่มกับความกว้าง เป็นสัดส่วนของความกว้างรูป */
  cover: string;
  front: [number, number];
  spine: [number, number] | null;
  /** รูปที่ขึ้นบนชั้นแบบภาพปก ใช้เมื่อไม่มีปกเต็ม */
  thumb: string | null;
};

const H = 1200,
  FACE = Math.round((H * CASE.w) / CASE.h),
  SPINE = Math.round((H * CASE.d) / CASE.h),
  WIDE = FACE * 2 + SPINE;
/** ปกหน้าเริ่มเลยส่วนนี้ของรูป แปลว่าทางซ้ายเป็นปกหลัง */
const HAS_BACK = 0.4;

async function open(path: string | null): Promise<HTMLImageElement | null> {
  const src = thumbUrl(path);
  if (!src) return null;
  const img = new Image();
  // การ์ดจอใช้รูปข้ามที่มาเป็นลายไม่ได้ ถ้าไม่ขอแบบนี้
  img.crossOrigin = "anonymous";
  img.src = src;
  return img.decode().then(
    () => img,
    () => null,
  );
}

/** ข้อความหลายบรรทัด ตัดตรงเว้นวรรคถ้ามีในครึ่งหลังของบรรทัด · เกินจำนวนบรรทัดตัดท้าย */
export function wrapText(text: string, room: number, wide: (t: string) => number, max: number): string[] {
  const lines: string[] = [];
  let rest = text.trim();
  while (rest && lines.length < max) {
    let line = fitText(rest, room, wide);
    if (!line) break;
    const gap = line.lastIndexOf(" ");
    if (line.length < rest.length && gap > line.length / 2) line = line.slice(0, gap);
    lines.push(line);
    rest = rest.slice(line.length).trim();
  }
  return lines;
}

/** วางรูปเต็มใบในช่อง ไม่บีบ ไม่ตัด */
function contain(c: CanvasRenderingContext2D, img: HTMLImageElement, sx: number, sw: number, left: number) {
  const w = img.naturalWidth * sw,
    h = img.naturalHeight,
    // ต่างจากช่องไม่ถึงร้อยละสี่ ยืดให้เต็มแทนการเหลือขอบเส้นบาง ๆ
    near = Math.abs(w / h / (FACE / H) - 1) < 0.04,
    k = Math.min(FACE / w, H / h),
    [dw, dh] = near ? [FACE, H] : [w * k, h * k];
  c.drawImage(img, img.naturalWidth * sx, 0, w, h, left + (FACE - dw) / 2, (H - dh) / 2, dw, dh);
}

/** หน้าที่ไม่มีรูป ค่าย รหัส ชื่อเรื่อง นักแสดง ไล่จากบนลงล่าง */
function words(c: CanvasRenderingContext2D, i: FilmInfo, left: number, font: string) {
  const pad = FACE * 0.1,
    room = FACE - pad * 2;
  let y = H * 0.12;
  const write = (text: string, size: number, weight: number, max: number) => {
    c.font = `${weight} ${size}px ${font}`;
    for (const line of wrapText(text, room, (t) => c.measureText(t).width, max)) {
      c.fillText(line, left + pad, y);
      y += size * 1.45;
    }
    y += size * 0.6;
  };
  c.fillStyle = inkOn(i.fill);
  c.textAlign = "left";
  c.textBaseline = "top";
  write(i.studio, 34, 600, 1);
  write(i.code, 84, 700, 1);
  write(i.title, 44, 600, 7);
  write(i.who, 34, 400, 4);
}

function compose(i: FilmInfo, cover: HTMLImageElement | null, thumb: HTMLImageElement | null, font: string): Film {
  const img = document.createElement("canvas"),
    c = img.getContext("2d"),
    [x, w] = i.front;
  if (!c) throw new Error("เปิดผืนวาดปกไม่ได้");
  img.width = WIDE;
  img.height = H;
  c.imageSmoothingQuality = "high";
  c.fillStyle = i.fill;
  c.fillRect(0, 0, WIDE, H);
  if (cover && x >= HAS_BACK) contain(c, cover, 0, x, 0);
  else words(c, i, 0, font);
  c.drawImage(fakeSpine(i, i.fill, font), FACE, 0, SPINE, H);
  const right = FACE + SPINE;
  if (cover) contain(c, cover, x, w, right);
  else if (thumb) contain(c, thumb, 0, 1, right);
  else words(c, i, right, font);
  return {
    img,
    jacket: { spine: { x: FACE / WIDE, w: SPINE / WIDE }, front: { x: right / WIDE, w: FACE / WIDE } },
    fill: i.fill,
  };
}

/** อ่านปกของเรื่องนี้ · ไม่มีปกหรืออ่านไม่ได้ก็ได้กล่องที่มีชื่อเรื่อง */
export async function loadFilm(i: FilmInfo, font: string): Promise<Film> {
  const cover = await open(i.cover || null);
  if (cover && i.spine) {
    const [[x, w], [sx, sw]] = [i.front, i.spine];
    return { img: cover, jacket: { spine: { x: sx, w: sw }, front: { x, w } }, fill: i.fill };
  }
  return compose(i, cover, cover ? null : await open(i.thumb), font);
}
