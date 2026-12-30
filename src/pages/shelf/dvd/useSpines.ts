/* รูปสันของแถวใกล้จอลงรูปใหญ่ กับข้อมูลที่ใช้ทำกล่องของแต่ละเรื่อง (BUGS ข้อ 1385)
   เลื่อนไปถึงแถวไหนอ่านแถวนั้น แบบชั้นปก (ข้อ 1434.1) · เรื่องที่รูปไม่เปลี่ยนไม่อ่านซ้ำ */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { javApi, type JavMeta, type Movie, type SpinePic } from "../../../lib/api";
import { canvasFamily } from "../../../lib/jaFont";
import { useShelfCodes } from "../../../lib/javGuess";
import { actressLabel } from "../../../lib/javMeta";
import { studioName } from "../../../lib/studioNames";
import { useLatestRef } from "../../../lib/useLatestRef";
import type { FilmInfo } from "./dvdFilm";
import { CELL, type SpineSheet } from "./dvdSheet";
import { fakeSpine } from "./fakeSpine";

type Args = {
  /** ทั้งคลัง · near เรื่องในแถวใกล้จอ แถวบนจอมาก่อน */
  all: Movie[];
  near: Movie[];
  jav: Record<string, JavMeta>;
  nameMode: "romaji" | "kanji" | "both";
  /** สีสันของเรื่องที่ไม่มีสีเด่นหรือไม่มีปก ตามโทนของโปรแกรม */
  base: string;
  sheet: SpineSheet | null;
  /** มีสันใหม่ลงรูปใหญ่ ส่งเข้าการ์ดจอแล้ววาดชั้นใหม่ */
  onDraw: () => void;
};

/** สันหนึ่งอันที่ต้องวาดลงช่อง · file ว่างคือไม่มีรูปสัน ใช้สันปลอม */
export type SpineJob = { cell: number; info: FilmInfo; file: string };
/** ขอรูปครั้งละเท่านี้ ขอพร้อมกันกี่ชุด · บนจอขอทีละชุดเล็ก สันจะได้มาตามลำดับ */
const PACK = 96,
  LANES = 3,
  NEAR_PACK = 64;
/** เนื้อของสัน เหมือนเดิมไม่ต้องวาดใหม่ */
const keyOf = ({ info: i, file }: SpineJob) => file || [i.code, i.title, i.studio, i.fill].join("\n");

/** วาดสันทุกงานลงรูปใหญ่ ไล่ตามลำดับที่ให้มา · รูปอ่านไม่ได้ใช้สันปลอมแทน แล้วคืนงานนั้นกลับมา
    live คืนเท็จแล้วหยุด · onPack เรียกทุกครั้งที่วาดครบหนึ่งชุด */
export async function putSpines(
  sheet: SpineSheet,
  jobs: SpineJob[],
  font: string,
  live = () => true,
  onPack?: (done: SpineJob[]) => void,
): Promise<SpineJob[]> {
  const { w: resizeWidth, h: resizeHeight } = sheet.room,
    // ชั้นบนจอใช้ใบย่อที่เก็บไว้คู่กัน บันทึกเป็นรูปใหญ่ใช้ใบเต็ม (BUGS ข้อ 1428.2)
    less = resizeHeight * 2 <= CELL.h,
    lost: SpineJob[] = [];
  // ย่อนอกเธรดของหน้าจอ เลื่อนชั้นระหว่างโหลดไม่สะดุด
  // สันทึบทั้งรูป ไม่ต้องคูณความโปร่ง · คูณแล้วการ์ดจอต้องแปลงกลับทีละอัน สันปลอมเก้าร้อยอันค้าง 27 วินาที (BUGS ข้อ 1427)
  const small = (from: Blob) =>
    createImageBitmap(from, { resizeWidth, resizeHeight, resizeQuality: "high", premultiplyAlpha: "none" });
  const one = async (j: SpineJob, pic: Blob | null) => {
    const fake = () =>
        createImageBitmap(fakeSpine(j.info, j.info.fill, font, sheet.room), { premultiplyAlpha: "none" }),
      real = pic && (await small(pic).catch(() => null));
    if (j.file && !real) lost.push(j);
    const img = real ?? (await fake());
    // ระหว่างอ่านเลื่อนไปไกลแล้ว ช่องเป็นของเรื่องอื่น
    if (live() && sheet.cellOf(j.info.id) === j.cell) sheet.put(j.cell, img);
    else img.close();
  };
  let next = 0;
  const lane = async () => {
    while (live() && next < jobs.length) {
      const part = jobs.slice(next, (next += PACK)),
        files = part.map((j) => j.file).filter(Boolean),
        got = files.length ? await javApi.spinePack(files, less).catch(() => []) : [];
      // สันปลอมวาดบนเธรดของหน้าจอ ชุดที่ไม่มีรูปให้รอเลย เว้นให้จอตอบก่อน
      if (!files.length) await new Promise((r) => setTimeout(r));
      let k = 0;
      await Promise.all(part.map((j) => one(j, j.file ? (got[k++] ?? null) : null)));
      if (live()) onPack?.(part);
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  return lost;
}

export function useSpines({ all, near, jav, nameMode, base, sheet, onDraw }: Args) {
  const [pics, setPics] = useState<Map<string, SpinePic>>(() => new Map());
  // ปกเปลี่ยนแล้วรูปบนชั้นเปลี่ยนตาม ใช้เป็นตัวบอกว่าต้องถามรูปสันใหม่
  const ask = useMemo(() => all.map((m) => `${jav[m.id]?.code ?? ""}\t${m.thumb ?? ""}`).join("\n"), [all, jav]);
  useEffect(() => {
    let live = true;
    const codes = [...new Set(ask.split("\n").map((l) => l.split("\t")[0] ?? ""))].filter(Boolean);
    // ไม่มีรูปสันเลย ชั้นยังขึ้นเป็นสันปลอมครบทุกเรื่อง
    const bare = () =>
      live && setPics(new Map([["", { code: "", file: "", fill: "", cover: "", front: [0, 1], spine: null }]]));
    // ยังไม่มีรหัสสักเรื่อง อาจแค่ข้อมูลยังมาไม่ถึง รอก่อน
    const late = codes.length ? 0 : window.setTimeout(bare, 1500);
    if (codes.length)
      javApi
        .spinePics(codes)
        .then((l) => (l.length ? live && setPics(new Map(l.map((p) => [p.code, p]))) : bare()), bare);
    return () => {
      live = false;
      clearTimeout(late);
    };
  }, [ask]);

  // เรื่องที่ยังไม่มีข้อมูล สันปลอมขึ้นรหัสที่อ่านได้จากชื่อไฟล์ ไม่ใช่ชื่อไฟล์ทั้งชื่อบีบจนอ่านไม่ออก (BUGS ข้อ 1432)
  const codeOf = useShelfCodes(all, jav, true);
  const infoOf = useMemo(
    () =>
      (m: Movie): FilmInfo => {
        const x = jav[m.id],
          p = pics.get(x?.code ?? "");
        return {
          id: m.id,
          code: codeOf(m) || m.name,
          title: x?.titleOrig || x?.titleEn || m.name,
          studio: studioName(x?.studio ?? ""),
          who: (x?.actresses ?? []).map((a) => actressLabel(a, nameMode)).join(", "),
          fill: p?.fill || base,
          cover: p?.cover ?? "",
          front: p?.front ?? [0, 1],
          spine: p?.spine ?? null,
          thumb: m.thumb,
        };
      },
    [jav, pics, nameMode, base, codeOf],
  );

  /** ไฟล์รูปสันของเรื่องนี้ ไม่มีคืนข้อความว่าง */
  const fileOf = useMemo(() => (m: Movie) => pics.get(jav[m.id]?.code ?? "")?.file ?? "", [pics, jav]);

  /** สันที่รออ่าน · by เนื้อที่วาดหรือกำลังวาดลงช่องไหน ของรูปใหญ่แผ่นนี้ */
  const work = useRef({
    sheet: null as SpineSheet | null,
    by: new Map<number, string>(),
    queue: [] as SpineJob[],
    busy: false,
  });
  const drawRef = useLatestRef(onDraw);
  /** อ่านทีละชุดจนหมดคิว · เลื่อนไประหว่างอ่าน คิวเปลี่ยนเป็นแถวใหม่ ชุดที่อ่านค้างอยู่ทำต่อจนจบ */
  const pump = useCallback(async () => {
    const w = work.current;
    if (w.busy) return;
    w.busy = true;
    while (w.sheet && w.queue.length) {
      const { sheet: into, by } = w,
        part = w.queue.splice(0, NEAR_PACK);
      for (const j of part) by.set(j.cell, keyOf(j));
      const live = () => w.sheet === into;
      await putSpines(into, part, canvasFamily(), live);
      if (live()) drawRef.current();
    }
    w.busy = false;
  }, [drawRef]);
  useEffect(() => {
    const w = work.current;
    if (w.sheet !== sheet) [w.sheet, w.by] = [sheet, new Map()];
    w.queue = [];
    if (!sheet || !pics.size) return;
    for (const c of sheet.claim(near.map((m) => m.id))) w.by.delete(c);
    w.queue = near
      .map((m) => ({ cell: sheet.cellOf(m.id), info: infoOf(m), file: fileOf(m) }))
      .filter((j) => j.cell >= 0 && w.by.get(j.cell) !== keyOf(j));
    void pump();
  }, [sheet, pics, near, infoOf, fileOf, pump]);
  useEffect(() => {
    const w = work.current;
    return () => {
      w.sheet = null;
    };
  }, []);

  return { infoOf, fileOf, ready: pics.size > 0 };
}
