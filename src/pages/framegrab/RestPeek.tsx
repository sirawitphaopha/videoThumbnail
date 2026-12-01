/* ภาพที่ค้างในที่ว่างของหน้าต่างเลือกช่วงตอนไม่ได้ชี้เส้นเวลา (BUGS ข้อ 175.15 พี่กันถาม "เเล้วทำไมเอาเมส์ออกเเล้วภาพมันไม่คงอยู่ล่่ะ")
   เดิมเมาส์ออกจากเส้นแล้วภาพหาย กลับเป็นกรอบคำแนะนำ · ตอนนี้ขึ้นภาพตรงเฟรมเริ่มของช่วงที่เลือกค้างไว้ วางเหนือจุดนั้นบนเส้นทั้งเรื่อง
   เลือกหรือลากช่วงใหม่แล้วภาพเปลี่ยนตาม · ภาพตรงเฟรมยังไม่มา ใช้ภาพตอนชี้ของคีย์เฟรมก่อนจุดนั้นหรือภาพที่ใกล้ที่สุดไปก่อน (peekCache.ts)
   กดภาพแล้วเปิดตัวดูรูปเต็มจอ เป็นภาพขนาดจริงของหนังตรงเฟรมเริ่มของช่วง (BUGS ข้อ 175.16 "ให้กดขยายได้") */
import { useEffect, useRef, useState } from "react";
import ImageViewer from "../../components/ImageViewer";
import { vidApi, type VidTable } from "../../lib/api";
import { seekOf, type Framerate } from "../../lib/vidFrames";
import { cachedPeek, framePeek, onPeekCached } from "../watch/peekCache";
import { sceneStep, scenesOf } from "../../lib/sceneJob";
import { clock } from "./grabCalc";
import RestSides, { COS, LAP, SIDE, TUCK } from "./RestSides";
import CtxMenu from "../../components/CtxMenu";
import { useToast } from "../../components/Toasts";
import { useLibrary } from "../../lib/library";
import { IbSave, IcCopy, IcExpand, IcFolder, IcLike, LIKE_PINK, IcPoster } from "../../components/icons";
import { api, grabApi, nextGrabJob, FRAME_IMG_DEFAULT, type FrameImg } from "../../lib/api";
import { useSettings } from "../../lib/settings";
import { colorOf, hdrKey } from "../../lib/hdrAsk";

/** ชนิดไฟล์ที่เลือกได้ในเมนูบันทึก เรียงแบบดรอปดาวน์ข้างปุ่มบันทึกของหน้าเฟรม (SaveFormat.tsx) */
const FORMATS: { value: FrameImg["format"]; label: string; note: string }[] = [
  { value: "png", label: "PNG", note: "ไม่เสียคุณภาพ" }, { value: "jpg", label: "JPG", note: "ไฟล์เล็ก" }, { value: "webp", label: "WebP", note: "ไม่เสียคุณภาพ" },
  { value: "heic", label: "HEIC", note: "เก็บ HDR ได้" }, { value: "tiff", label: "TIFF", note: "ไม่เสียคุณภาพ" },
];
import { copyFrame, itemOf, likeWhy, saveFrames, setLike } from "./grabActions";

/** ห้าระดับคุณภาพของ JPG ในเมนูบันทึก (BUGS ข้อ 179.11) */
const JPG_Q: [number, string][] = [[100, "ใกล้ต้นฉบับที่สุด"], [95, "ละเอียดมาก"], [90, "ละเอียด ไฟล์กลาง"], [80, "ไฟล์เล็ก"], [70, "ไฟล์เล็กที่สุด"]];
const PEEK_H = 108;
/** ภาพค้างสูงตามที่ว่าง ไม่ต่ำกว่าภาพตอนชี้ ไม่เกิน 720 จุด (ขอภาพจากหนังตามความสูงนี้ ภาพไม่แตก BUGS ข้อ 179) */
const REST_MAX = 720;

export default function RestPeek(p: { movie: string; table: VidTable; fr: Framerate; n: number; durMs: number; aspect: number; band: HTMLDivElement | null; hidden?: boolean; onStep?: (d: number) => void; onCover?: (image: string) => void }) {
  const [, setVer] = useState(0);
  const [bw, setBw] = useState(0);
  const [bh, setBh] = useState(0);
  const [shot, setShot] = useState<{ a: number; url: string } | null>(null);
  /** ภาพขยาย n เฟรมที่ดูอยู่ (เดินทีละเฟรมได้ BUGS ข้อ 175.21) */
  const [big, setBig] = useState<{ n: number; src: string; thumb: string; rect: DOMRect } | null>(null);
  /** ภาพขนาดเต็มที่ถอดไว้ ตามเลขเฟรม ขอทีละ 8 เฟรมในทิศที่เดิน กดลูกศรต่อกันแล้วขึ้นทันที เก็บไม่เกิน 64 เฟรม */
  const fullCache = useRef(new Map<number, string>());
  /** ภาพขยายที่ดูอยู่ล่าสุด ตัวดูรูปจำคำสั่งลูกศรไว้ตั้งแต่ตอนเปิด คำสั่งจึงต้องอ่านเฟรมปัจจุบันจากตรงนี้ ไม่ใช่จากค่าตอนสร้างคำสั่ง */
  const bigRef = useRef(big);
  bigRef.current = big;
  const [opening, setOpening] = useState(false);
  /** เมนูคลิกขวาที่ภาพ (BUGS ข้อ 179.3 พี่กันตอบ "ใส่เมนู" เดิมขึ้นเมนูของเบราว์เซอร์ในโหมดพัฒนา ตัวจริงไม่มีอะไรขึ้น) */
  // ขนาดจริงของภาพท้ายข้อเมนู ชิดขวา (BUGS ข้อ 179.5 "เขียนขนาดด้วย")
  /** n เฟรมของภาพที่คลิกขวา ภาพค้างหรือภาพในตัวดูรูปเต็มจอ · view คลิกขวาในตัวดูรูป (BUGS ข้อ 179.18) */
  const [menu, setMenu] = useState<{ x: number; y: number; n: number; view?: boolean } | null>(null);
  const restRef = useRef<HTMLDivElement>(null);
  /** ไฟล์ที่เพิ่งบันทึกจากเมนูนี้ เปิดโฟลเดอร์แล้วเลือกไฟล์นั้นให้ */
  const lastSaved = useRef<string | null>(null);
  /** ส่งไปเป็นปก ถอดภาพเต็ม PNG ของเฟรมนั้นลงแคชของรอบนี้ด้วยคำสั่งเดียวกับภาพขยายในหน้าเฟรม (grab_full) แล้วส่งไฟล์ให้หน้าใส่โปสเตอร์ (BUGS ข้อ 179.31 "หน้าเลือกช่วง ขอกดไปทำเป็นปกได้ เหมือนในคลังรูป") */
  const coverRun = useRef(`rp${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`);
  const [coverBusy, setCoverBusy] = useState(false);
  const toCover = (n: number) => {
    if (!p.onCover || coverBusy) return;
    setCoverBusy(true);
    let file: string | null = null;
    void grabApi.full(p.movie, coverRun.current, nextGrabJob(), seekOf(p.table, n), n, 1, (m) => { if (m.dir && m.done) file = `${m.dir}${m.dir.includes("/") ? "/" : "\\"}${n}.png`; })
      .then(() => { if (file) p.onCover?.(file); else toast({ kind: "bad", title: "เตรียมภาพเต็มไม่สำเร็จ", detail: "ลองอีกครั้ง" }); })
      .catch((e) => toast({ kind: "bad", title: "เตรียมภาพเต็มไม่สำเร็จ", detail: String(e) }))
      .finally(() => setCoverBusy(false));
  };
  const toast = useToast();
  const { movies } = useLibrary();
  const { settings, update } = useSettings();
  /** หนัง HDR หรือ 10 บิต อ่านจากข้อมูลสีของหนังที่จำไว้ (lib/hdrAsk.ts) */
  const [rich, setRich] = useState(false);
  useEffect(() => { let live = true; void colorOf(p.movie).then((c) => { if (live) setRich(!!(c?.hdr || c?.deep)); }); return () => { live = false; }; }, [p.movie]);
  /** ภาพที่ขึ้นล่าสุดกับเวลาของภาพนั้น เลือกจุดใหม่แล้วภาพเดิมค้างจนภาพใหม่มา สลับทีเดียว ไม่ขึ้นตัวหมุนคั่น (BUGS ข้อ 175.104 "เอาออกจากตอนเลือกเเตกเฟรมด้วย") */
  const last = useRef<{ movie: string; img: string; ms: number } | null>(null);
  useEffect(() => onPeekCached(() => setVer((v) => v + 1)), []);
  // คลิกขวาในตัวดูรูปเต็มจอขึ้นเมนูเดียวกันกับเฟรมที่กำลังดู (BUGS ข้อ 179.18 "กดดูแบบเต็ม ก็ขอคลิกขวาได้ด้วย") · ดักจากข้างนอก ตัวดูรูปเป็นของกลางที่ยกจากต้นฉบับ ไม่แก้ข้างใน
  const viewing = !!big;
  useEffect(() => {
    if (!viewing) return;
    const on = (e: MouseEvent) => { const cur = bigRef.current; if (!cur || (e.target as HTMLElement).closest?.(".mm")) return; e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, n: cur.n, view: true }); };
    window.addEventListener("contextmenu", on, true);
    return () => window.removeEventListener("contextmenu", on, true);
  }, [viewing]);
  useEffect(() => {
    const el = p.band;
    if (!el) return;
    const take = () => { setBw(el.clientWidth); setBh(el.clientHeight); };
    const ro = new ResizeObserver(take);
    ro.observe(el);
    take();
    return () => ro.disconnect();
  }, [p.band]);
  // ความสูงของภาพค้างตามที่ว่าง หักบรรทัดเวลาใต้ภาพ ภาพกว้างไม่เกินที่ว่าง (BUGS ข้อ 179)
  const ar = p.aspect > 0.2 && p.aspect < 5 ? p.aspect : 16 / 9;
  // มีแถบเฟรมข้างเคียง (179.19 179.23) ภาพกลางกว้างไม่เกินครึ่งหนึ่งของที่ว่าง เหลือที่ซ้ายขวาให้เฟรมข้างเคียงใหญ่ขึ้น
  const restH = Math.max(PEEK_H, Math.min(REST_MAX, p.table.h || REST_MAX, bh - 40, Math.floor(((p.onStep ? bw * 0.52 : bw - 24)) / ar)));
  // เฟรมข้างเคียงสอดหลังขอบภาพกลาง TUCK ซ้อนกันเอง LAP เอียงแล้วกว้าง COS เท่า ช่องลูกศร 50 จุด (179.27 ลูกศรชิดขอบ) สูงไม่เกิน 80% ของภาพกลาง (RestSides.tsx)
  // ("ภาพตัวอย่าง เราบอกว่าใหญ่กว่านี้" 179.23)
  // เผื่อขอบใกล้ที่ขยายตามมุมมองอีก 10% (วัดที่จอ 1920 เดิมล้นใต้ลูกศร)
  const vwMax = (bw / 2 - 56 - (restH * ar) / 2) / ((0.5 - TUCK) + (1 - LAP) * (SIDE - 1) + 0.5);
  const sideH = Math.max(40, Math.floor(Math.min(restH * 0.8, vwMax / (COS * 1.18) / ar)));
  // ขอภาพเป็นขั้นละ 120 จุด ย่อขยายหน้าต่างทีละนิดไม่ขอภาพใหม่ทุกจุด
  const reqH = Math.min(p.table.h || REST_MAX, Math.ceil(restH / 120) * 120);
  // ภาพตอนชี้เส้นเวลาสูงเท่าภาพค้าง ภาพแตกได้ (BUGS ข้อ 179.4 พี่กันสั่ง "เอาภาพนี้ขยายให้เต็มเลย เเตกไม่เป็นไร") · ตั้งตัวแปร --peek-h บนที่ว่าง สไตล์ใน framegrab.css
  useEffect(() => { if (p.band && bh) { p.band.style.setProperty("--peek-h", `${restH}px`); p.band.style.setProperty("--lab-gap", `${Math.max(0, Math.round((bh - restH) / 2))}px`); } }, [p.band, restH, bh]);
  // ภาพตรงเฟรมเริ่มของช่วง ขอหลังช่วงนิ่ง 120 ms (พิมพ์เวลาทีละตัวไม่ขอทุกตัว) คำตอบของช่วงเก่าที่มาทีหลังไม่ใช้
  useEffect(() => {
    if (!bh) return;
    let live = true;
    const a = p.n;
    const tm = setTimeout(() => { vidApi.frames(p.movie, seekOf(p.table, a), 1, reqH).then((v) => { if (live && v[0]) setShot({ a, url: v[0] }); }, () => {}); }, 120);
    return () => { live = false; clearTimeout(tm); };
  }, [p.movie, p.n, reqH, bh > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!bw) return null;
  const keys = p.table.keys;
  let key = 0;
  for (let lo = 0, hi = keys.length - 1; lo <= hi;) { const m = (lo + hi) >> 1; if (keys[m] <= p.n) { key = keys[m]; lo = m + 1; } else hi = m - 1; }
  // ภาพตรงเฟรมจากที่ถอดไว้ของเส้นใกล้ช่วงที่เลือกขึ้นทันที ไม่ต้องรอขอภาพแยก (BUGS ข้อ 175.22)
  const exact = (shot?.a === p.n ? shot.url : null) ?? framePeek(p.movie, p.n);
  // ใช้ภาพคีย์เฟรมได้เฉพาะเมื่อจุดเริ่มอยู่ตรงคีย์เฟรมนั้นพอดี ไม่เอาภาพของจุดอื่นมาแทน อาจเป็นคนละฉาก (BUGS ข้อ 175.43)
  const img = exact ?? (key === p.n ? cachedPeek(p.movie, key) : null);
  const peekW = Math.round(restH * ar);
  if (img) last.current = { movie: p.movie, img, ms: p.fr.timeAt(p.n) };
  const shown = img ? last.current : last.current?.movie === p.movie ? last.current : null;
  const ms = shown?.ms ?? p.fr.timeAt(p.n);
  // อยู่กลางที่ว่างเสมอ (BUGS ข้อ 175.23 พี่กันบอก "รูปมันไปอยู่ฝั่งซ้ายทำไม ต้องกลางนี่" เดิมวางเหนือจุดเริ่มของช่วงบนเส้นทั้งเรื่อง)
  const x = bw / 2;
  const name = p.movie.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, "") ?? "";
  // กดภาพ ขอภาพขนาดจริงตรงเฟรมเริ่มของช่วงแล้วเปิดตัวดูรูปเต็มจอ ระหว่างขอขึ้นตัวหมุนบนภาพ
  const fullH = Math.min(2160, Math.max(90, p.table.h)), count = p.table.times.length;
  const fullOf = async (n: number, dir: 1 | -1) => {
    const hit = fullCache.current.get(n);
    if (hit) return hit;
    const start = dir > 0 ? n : Math.max(0, n - 7);
    const v = await vidApi.frames(p.movie, seekOf(p.table, start), 8, fullH);
    v.forEach((u, i) => fullCache.current.set(start + i, u));
    while (fullCache.current.size > 64) fullCache.current.delete(fullCache.current.keys().next().value as number);
    return fullCache.current.get(n) ?? v[0] ?? null;
  };
  const open = () => {
    const el = restRef.current;
    if (opening || !img || !el) return;
    const rect = el.querySelector("img")?.getBoundingClientRect() ?? el.getBoundingClientRect();
    setOpening(true);
    fullOf(p.n, 1).then((u) => { if (u) setBig({ n: p.n, src: u, thumb: img, rect }); }, () => {}).finally(() => setOpening(false));
  };
  // เดินทีละเฟรมหรือกระโดดฉากในภาพขยาย (ลูกศรซ้ายขวาของตัวดูรูป กับเมนูฉาก) ภาพเดิมเป็นภาพย่อระหว่างรอ (BUGS ข้อ 175.21)
  const go = (n: number, dir: 1 | -1) => {
    const cur = bigRef.current;
    if (!cur) return;
    const m = Math.max(0, Math.min(count - 1, n));
    if (m === cur.n) return;
    const prev = cur.src;
    setBig((b) => (b ? { ...b, n: m } : b));
    fullOf(m, dir).then((u) => { if (u) setBig((b) => (b && b.n === m ? { ...b, src: u, thumb: prev } : b)); }, () => {});
  };
  const scenes = scenesOf(p.table).list;
  // บันทึกกับคัดลอกใช้คำสั่งเดียวกับภาพในหน้าเฟรม ได้ภาพขนาดจริงของเฟรมนั้น ชื่อไฟล์แบบเดียวกัน
  // ชนิดไฟล์ที่จะได้ ตามค่าตั้ง หรือคำตอบ HEIC ที่จำไว้ของเรื่องนี้ (BUGS ข้อ 179.9 "ใส่นามสกุลด้วยไหม เเละมีให้เลือกนามสกุลตรงนี้ลเลย")
  const fi: FrameImg = { ...FRAME_IMG_DEFAULT, ...(settings?.frameImg ?? {}) };
  const rec = movies.find((m) => m.path.toLowerCase() === p.movie.toLowerCase()) ?? null;
  const gm = { movie: p.movie, id: rec?.id ?? null, table: p.table };
  /** กดหัวใจภาพนี้ ตัวเดียวกับหน้าเฟรม จดในคลังของเรื่อง (BUGS ข้อ 188 "เพิ่มการใส่หัวใจให้รูปที่หน้านี้ด้วย") */
  const liked = (n: number) => !!rec?.likes?.some((l) => l.n === n);
  const size = `${p.table.w} × ${p.table.h}`;
  // บันทึกเป็นชนิดที่เลือก จำชนิดไฟล์กับคุณภาพเป็นค่าตั้งก่อน ตัวบันทึกฝั่งโปรแกรมอ่านคุณภาพจากค่าตั้ง
  // เลือกจากเมนูแล้วเปลี่ยนคำตอบ HDR ที่จำไว้ของเรื่องนี้ด้วย HEIC เก็บสีเต็ม ชนิดอื่นแปลงเป็น 8 บิต ป้ายนามสกุลกับปุ่มบันทึกอื่นตามที่เลือก (BUGS ข้อ 179.15)
  const mn = menu?.n ?? p.n;
  const saveAs = (format: FrameImg["format"], q?: number) => {
    const key = hdrKey(p.movie, gm.id), pick: "heic" | "sdr" = format === "heic" ? "heic" : "sdr";
    const want = { ...fi, format, ...(q ? { quality: q } : {}), hdrPick: { ...(fi.hdrPick ?? {}), [key]: pick } };
    const ready = want.format !== fi.format || want.quality !== fi.quality || fi.hdrPick?.[key] !== pick ? update({ frameImg: want }) : Promise.resolve(true);
    void ready.then(() => saveFrames(gm, [itemOf(p.table, mn)], toast, undefined, format)).then((o) => { const x = o.find((y) => y.path); if (x?.path) lastSaved.current = x.path; });
  };
  // ชนิดไฟล์ในเมนูย่อย JPG ข้อเดียวมีลูกศร ชี้แล้วกางห้าระดับการบีบอัดอีกชั้น (BUGS ข้อ 179.11 179.14 "เราหมายถึงให้มี > เลื่อกการบีบอัด")
  const fmtItems = (list: typeof FORMATS) => list.map((f) => f.value === "jpg"
    ? { id: "save:jpg", label: "บันทึกเป็น JPG", hint: f.note, sub: JPG_Q.map(([q, note]) => ({ id: `save:jpg:${q}`, label: `คุณภาพ ${q}%`, hint: note, on: fi.format === "jpg" && fi.quality === q, run: () => saveAs("jpg", q) })) }
    : { id: `save:${f.value}`, label: `บันทึกเป็น ${f.label}`, hint: f.note, on: fi.format === f.value, run: () => saveAs(f.value) });
  // หนัง HDR หรือ 10 บิตมีสองข้อ บันทึกเป็น HEIC เก็บสีเต็มกดทีเดียว กับบันทึกเป็นชนิดอื่นที่แปลงเป็น 8 บิต (BUGS ข้อ 179.17 พี่กันเสนอ "อันนึงขึ้น HEIC เเละอีกอันเป็นตัวเลือกอื่นๆ" แล้วเลือกสองข้อในเมนูคลิกขวา)
  // ชื่อข้อ บันทึกภาพ 10 บิต กับ บันทึกภาพ ไม่ซ้ำคำกับป้าย HEIC และไม่ยาวจนตัวอักษรวิ่ง (BUGS ข้อ 179.20)
  // หนังธรรมดาข้อเดียว ป้ายบอกชนิดที่ตั้งไว้ ชี้แล้วกางทุกชนิด
  const other = fi.format === "heic" ? "png" : fi.format;
  const saveItems = rich
    ? [{ id: "saveHeic", label: "บันทึกภาพ 10 บิต", tag: "HEIC", hint: size, icon: <IbSave size={15} />, run: () => saveAs("heic") },
      { id: "save", label: "บันทึกภาพ", tag: other.toUpperCase(), hint: size, icon: <IbSave size={15} />, sub: fmtItems(FORMATS.filter((f) => f.value !== "heic")) }]
    : [{ id: "save", label: "บันทึกภาพ", tag: fi.format.toUpperCase(), hint: size, icon: <IbSave size={15} />, sub: fmtItems(FORMATS) }];
  return (
    <>
      <div ref={restRef} className="wtl-peek rest" onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); if (shown) setMenu({ x: e.clientX, y: e.clientY, n: p.n }); }} style={{ left: x, visibility: p.hidden ? "hidden" : undefined, ["--lab-gap" as string]: `${Math.max(0, Math.round((bh - restH) / 2))}px` }} aria-hidden={p.hidden || undefined} role="button" tabIndex={0} aria-label="ดูภาพขนาดเต็มของจุดเริ่มของช่วงที่เลือก"
        onClick={open} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } }} data-wtlrest>
        {shown ? <span className="wtl-peekimg"><img src={shown.img} alt="" style={{ width: peekW, height: restH, opacity: p.onStep ? 0 : undefined }} data-wtlexact={img ? "1" : "0"} />{opening && <span className="spinner" role="status" aria-label="กำลังโหลดภาพขนาดเต็ม" />}</span>
          : <span className="wtl-peekwait" style={{ width: peekW }} role="status" aria-label="กำลังโหลดภาพ" data-wtlwait><span className="spinner" /></span>}
        {/* เวลาละเอียดถึงมิลลิวินาทีกับเลขเฟรม เลื่อนทีละเฟรมแล้วเห็นว่าเปลี่ยน (BUGS ข้อ 179.24 "เรากดลูกษรมันไม่ไปเลย") */}
        <b data-rest-label>{p.onStep ? `${clock(p.fr.timeAt(p.n))} เฟรม ${p.n.toLocaleString("en-US")} จุดที่เลือก` : `${clock(ms, false)} จุดที่เลือก`}</b>
      </div>
      {p.onStep && <RestSides movie={p.movie} table={p.table} n={p.n} count={count} mainW={Math.round(restH * ar)} mainH={restH} mainImg={img ?? null} imgH={reqH} sideH={sideH} aspect={ar} hidden={p.hidden} onStep={p.onStep} />}
      {menu && <CtxMenu menu="rangePeek" title={`ภาพที่ ${clock(p.fr.timeAt(mn))}`} x={menu.x} y={menu.y} onClose={() => setMenu(null)} attrs={{ "data-rangepeekmenu": "1", ...(menu.view ? { "data-onviewer": "1" } : {}) }} groups={[
        // ในตัวดูรูปเต็มจอไม่มีข้อดูภาพขนาดเต็ม เปิดอยู่แล้ว
        ...(menu.view ? [] : [[{ id: "open", label: "ดูภาพขนาดเต็ม", hint: `${p.table.w} × ${p.table.h}`, icon: <IcExpand size={15} />, why: img ? null : "ภาพยังโหลดไม่เสร็จ", run: open }]]),
        [...saveItems,          { id: "copy", label: "คัดลอกภาพ", hint: `${p.table.w} × ${p.table.h}`, icon: <IcCopy size={15} />, run: () => { void copyFrame(gm, itemOf(p.table, mn), toast); } }],
        [{ id: "like", label: liked(mn) ? "เลิกหัวใจ" : "กดหัวใจ", icon: <IcLike size={15} fill={liked(mn)} stroke={liked(mn) ? LIKE_PINK : undefined} />, why: likeWhy(gm.id), run: () => { void setLike(gm.id, [{ n: mn, ms: p.table.times[mn] ?? 0 }], !liked(mn), toast); } }],
        ...(p.onCover ? [[{ id: "cover", label: "ส่งไปเป็นปก", hint: size, icon: <IcPoster size={15} />, why: coverBusy ? "กำลังเตรียมภาพเต็ม" : null, run: () => toCover(mn) }]] : []),
        // เปิดโฟลเดอร์ที่เก็บภาพ บันทึกไปแล้วเลือกไฟล์นั้นให้ (BUGS ข้อ 182)
        [{ id: "reveal", label: "เปิดโฟลเดอร์ที่เก็บภาพ", icon: <IcFolder size={15} />, run: () => { void (lastSaved.current ? api.revealMovie(lastSaved.current) : grabApi.dir(p.movie).then((d) => api.revealMovie(d))).catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) })); } }],
      ]} />}
      {big && <ImageViewer src={big.src} thumb={big.thumb} originRect={big.rect} onClose={() => setBig(null)}
        info={{ name: `${name} ${clock(p.fr.timeAt(big.n))} เฟรม ${big.n.toLocaleString("en-US")}`, origDimText: `${p.table.w} × ${p.table.h}` }}
        hasPrev={big.n > 0} hasNext={big.n < count - 1} onPrev={() => go((bigRef.current?.n ?? p.n) - 1, -1)} onNext={() => go((bigRef.current?.n ?? p.n) + 1, 1)}
        menuActions={[
          { label: "ไปฉากก่อนหน้า", onClick: () => { const s0 = sceneStep(scenes, bigRef.current?.n ?? p.n, -1); if (s0 != null) go(s0, -1); } },
          { label: "ไปฉากถัดไป", onClick: () => { const s1 = sceneStep(scenes, bigRef.current?.n ?? p.n, 1); if (s1 != null) go(s1, 1); } },
          { label: "กลับไปจุดที่เลือก", onClick: () => go(p.n, 1) },
        ]} />}
    </>
  );
}
