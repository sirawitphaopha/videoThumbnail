/* ซับของภาพขยายในหน้าเฟรม (BUGS ข้อ 170 ขั้น 5 · ROADMAP 28.16 28.28.6)
   ภาพเล็กกับภาพขยายไม่มีซับ · ภาพขยายกดเปิดซับได้ เลือกแทร็กในหนังหรือไฟล์ซับที่จับคู่ไว้
   ซับตัวหนังสือ เปิดเป็นเอกสารแล้ววาดด้วยตัววาดของหน้าแก้ซับ (sub_overlay ภาพซับพื้นโปร่งใส) · ซับภาพ (PGS VobSub) ดึงภาพซับของเวลานั้น
   ตอนบันทึกหรือคัดลอกส่งเอกสารหรือภาพซับไปด้วย ฝั่ง Rust วางลงภาพเต็ม */
import { useEffect, useState } from "react";
import {
  mergeApi,
  subApi,
  subDocApi,
  vidApi,
  type Movie,
  type OvGeo,
  type SubDoc,
  type SubImg,
  type SubImgTime,
  type SubMark,
  type VidTable,
} from "../../lib/api";

/** แทร็กซับ · lang ภาษาของแทร็กในหนัง (ไฟล์ที่จับคู่ว่าง ฝั่ง Rust หาจากชื่อไฟล์) ใช้ตั้งชื่อไฟล์ภาพ sub tha */
export type SubOpt = {
  id: string;
  label: string;
  image: boolean;
  path: string;
  inMovie: boolean;
  tid: number;
  ff: number;
  lang: string;
};
const IMAGE_CODEC = /pgs|hdmv|dvd_sub|vobsub|dvb_sub|S_HDMV|S_VOBSUB/i;
const IMAGE_EXT = /\.(sup|idx|sub)$/i;

const docs = new Map<string, Promise<SubDoc>>();
const imgTimes = new Map<string, Promise<SubImgTime[]>>();

const NONE: SubOpt[] = [];

/** แทร็กซับของหนังกับไฟล์ซับที่จับคู่ไว้ */
export function useSubOpts(movie: string | null, rec: Movie | null) {
  const [got, setGot] = useState<{ movie: string; opts: SubOpt[] } | null>(null);
  useEffect(() => {
    if (!movie) return;
    let live = true;
    mergeApi.inspect(movie).then(
      (mm) => {
        if (!live) return;
        const inner: SubOpt[] = mm.tracks
          .filter((t) => t.kind === "subtitle" && t.ff != null)
          .map((t, i) => ({
            id: `f:${t.ff}`,
            label: [t.name || `ซับแทร็ก ${i + 1}`, t.lang && t.lang !== "und" ? t.lang.toUpperCase() : ""]
              .filter(Boolean)
              .join(" "),
            image: IMAGE_CODEC.test(t.codec),
            path: movie,
            inMovie: true,
            tid: t.tid,
            ff: t.ff!,
            lang: t.lang ?? "",
          }));
        const pairs: SubOpt[] = (rec?.pairs ?? [])
          .filter((p) => p.kind === "subtitle")
          .map((p) => ({
            id: `p:${p.path}`,
            label: `${p.name} (ไฟล์ที่จับคู่)`,
            image: IMAGE_EXT.test(p.path),
            path: p.path,
            inMovie: false,
            tid: 0,
            ff: 0,
            lang: "",
          }));
        setGot({ movie, opts: [...inner, ...pairs] });
      },
      () => {
        if (live) setGot({ movie, opts: NONE });
      },
    );
    return () => {
      live = false;
    };
  }, [movie, rec?.pairs?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return got && got.movie === movie ? got.opts : NONE;
}

const docOf = (o: SubOpt) => {
  let p = docs.get(o.id + o.path);
  if (!p) {
    p = subDocApi.open(o.path, o.inMovie, o.tid, o.ff);
    docs.set(o.id + o.path, p);
    p.catch(() => docs.delete(o.id + o.path));
  }
  return p;
};
const timesOf = (o: SubOpt) => {
  let p = imgTimes.get(o.id + o.path);
  if (!p) {
    p = subApi.imageTimes(o.path, o.ff);
    imgTimes.set(o.id + o.path, p);
    p.catch(() => imgTimes.delete(o.id + o.path));
  }
  return p;
};

/** เวลาของซับตัวหนังสือ (มิลลิวินาที) ของเฟรม n · ซับในหนังนับจากต้นไฟล์ ซับที่จับคู่บวกดีเลย์ที่ตั้งไว้ */
export const subTime = (t: VidTable, n: number, delay = 0) => (t.times[n] ?? 0) + t.base - t.start * 1000 - delay;
/** เวลาของซับภาพ (วินาที) ของเฟรม n · ตัวถอดซับภาพใช้ -copyts เวลาเป็นเวลาจริงในไฟล์ (subs/picture.rs) จึงไม่ลบ start_time
    ไฟล์ซับภาพที่จับคู่นับจากศูนย์ ลบ start_time ของหนังแล้วลบดีเลย์ (ผู้ช่วยตรวจทาน ข้อ 1 · เดิมเทียบมิลลิวินาทีกับวินาที ไม่เจอซับสักภาพ) */
export const subImgSec = (t: VidTable, n: number, inMovie: boolean, delay = 0) =>
  inMovie ? ((t.times[n] ?? 0) + t.base) / 1000 : ((t.times[n] ?? 0) + t.base) / 1000 - t.start - delay / 1000;

type Overlay = { url: string; img?: SubImg };

/** ซับของเฟรมที่ขยาย · overlay ภาพซับที่วางทับ · forSave ของที่ส่งไปตอนบันทึก (เอกสาร หรือภาพซับกับตำแหน่ง) */
export function useSubLayer(
  opt: SubOpt | null,
  movie: string | null,
  t: VidTable | null,
  n: number | null,
  w: number,
  h: number,
  delay: number,
) {
  // ผลติดป้ายว่าเป็นของเฟรมไหน เปลี่ยนเฟรมแล้วของเก่าหายทันที ไม่ต้องล้างเอง
  const of = [opt?.id, movie, t?.key, n, w, h, delay].join("|");
  const [got, setGot] = useState<{ of: string; overlay: Overlay | null; err: string } | null>(null);
  useEffect(() => {
    if (!opt || !t || n == null || !movie || w < 16 || h < 16) return;
    let live = true;
    const tm = subTime(t, n, opt.inMovie ? 0 : delay),
      sec = subImgSec(t, n, opt.inMovie, delay);
    (async () => {
      try {
        if (opt.image) {
          const list = await timesOf(opt);
          const i = list.findIndex((x) => x.start <= sec && x.end != null && sec < x.end);
          if (i < 0) return;
          const page = await subApi.images(opt.path, opt.ff, i, 1);
          const img = page.items[0];
          if (live && img?.png) setGot({ of, overlay: { url: img.png, img }, err: "" });
        } else {
          const doc = await docOf(opt);
          const url = await vidApi.subOverlay(doc, tm, w, h, t.w, t.h, movie);
          if (live && url) setGot({ of, overlay: { url }, err: "" });
        }
      } catch (e) {
        if (live) setGot({ of, overlay: null, err: String(e) });
      }
    })();
    return () => {
      live = false;
    };
  }, [opt?.id, movie, t, n, w, h, delay]); // eslint-disable-line react-hooks/exhaustive-deps
  return got?.of === of ? { overlay: got.overlay, err: got.err } : { overlay: null, err: "" };
}

/** ของที่ส่งไปตอนบันทึกหรือคัดลอกพร้อมซับ · items เฟรมเรียงตามที่จะบันทึก */
export async function subForSave(
  opt: SubOpt | null,
  t: VidTable,
  ns: number[],
  delay: number,
): Promise<{ doc: SubDoc | null; bg: (string | null)[] | null; ov: (OvGeo | null)[]; mark: SubMark | null }> {
  if (!opt) return { doc: null, bg: null, ov: ns.map(() => null), mark: null };
  const mark = markOf(opt);
  if (!opt.image) return { doc: await docOf(opt), bg: null, ov: ns.map(() => null), mark };
  const list = await timesOf(opt);
  const bg: (string | null)[] = [],
    ov: (OvGeo | null)[] = [];
  for (const n of ns) {
    const sec = subImgSec(t, n, opt.inMovie, delay);
    const i = list.findIndex((x) => x.start <= sec && x.end != null && sec < x.end);
    if (i < 0) {
      bg.push(null);
      ov.push(null);
      continue;
    }
    const img = (await subApi.images(opt.path, opt.ff, i, 1)).items[0];
    bg.push(img?.png ?? null);
    ov.push(img ? { x: img.at[0], y: img.at[1], cw: img.canvas[0], ch: img.canvas[1] } : null);
  }
  return { doc: null, bg, ov, mark };
}

/** แทร็กกับภาษาที่ส่งไปตั้งชื่อไฟล์ภาพพร้อมซับ (BUGS ข้อ 170.5 ②) */
export const markOf = (o: SubOpt): SubMark => ({ key: o.id, lang: o.lang, path: o.inMovie ? "" : o.path });

// ทางลัดให้ตัวตรวจ check-framegrab เฉพาะรุ่นทดสอบ
if (import.meta.env.DEV)
  Object.assign(window as unknown as Record<string, unknown>, { __grabSubs: { subTime, subImgSec } });
