/* รูปที่หมุน พลิก เอียงแล้ว สำหรับหน้าครอปละเอียด (BUGS ข้อ 682.4)
   ลำดับเดียวกับฝั่ง Rust (poster_image.rs render) หมุน พลิก แล้วเอียงโดยขยายให้เต็มกรอบเดิม กรอบครอปจึงนับบนรูปเดียวกัน */
import { tiltScale } from "../../components/crop/cropCalc";
import type { Geometry } from "../../lib/api";

export type Turn = Pick<Geometry, "rotate" | "flip" | "tilt">;
export type Pic = HTMLImageElement | HTMLCanvasElement;

/** ไม่ได้หมุนพลิกเอียง คืนรูปเดิม ไม่ต้องวาดใหม่ */
export function turned(im: HTMLImageElement, t?: Turn): { img: Pic; w: number; h: number } {
  const iw = im.naturalWidth,
    ih = im.naturalHeight;
  if (!t || (!t.rotate && !t.flip && !t.tilt)) return { img: im, w: iw, h: ih };
  const side = t.rotate % 180 !== 0,
    w = side ? ih : iw,
    h = side ? iw : ih;
  const cv = document.createElement("canvas"),
    ctx = cv.getContext("2d");
  if (!ctx) return { img: im, w: iw, h: ih };
  cv.width = w;
  cv.height = h;
  ctx.translate(w / 2, h / 2);
  if (t.tilt) {
    const k = tiltScale(w, h, t.tilt);
    ctx.rotate((t.tilt * Math.PI) / 180);
    ctx.scale(k, k);
  }
  if (t.flip) ctx.scale(-1, 1);
  ctx.rotate((t.rotate * Math.PI) / 180);
  ctx.drawImage(im, -iw / 2, -ih / 2);
  return { img: cv, w, h };
}
