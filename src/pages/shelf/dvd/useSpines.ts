/* รูปสันของทั้งคลังลงรูปใหญ่ กับข้อมูลที่ใช้ทำกล่องของแต่ละเรื่อง (BUGS ข้อ 1385)
   อ่านแถวบนสุดของชั้นก่อน ที่เหลือตามมา · เรื่องที่รูปไม่เปลี่ยนไม่อ่านซ้ำ */
import { useEffect, useMemo, useRef, useState } from "react";
import { javApi, type JavMeta, type Movie, type SpinePic } from "../../../lib/api";
import { canvasFamily } from "../../../lib/jaFont";
import { actressLabel } from "../../../lib/javMeta";
import { studioName } from "../../../lib/studioNames";
import type { FilmInfo } from "./dvdFilm";
import type { SpineSheet } from "./dvdSheet";
import { fakeSpine } from "./fakeSpine";

type Args = {
  /** ทั้งคลัง · list เฉพาะที่อยู่บนชั้นตอนนี้ตามลำดับ */
  all: Movie[];
  list: Movie[];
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
/** ขอรูปครั้งละเท่านี้ ขอพร้อมกันกี่ชุด */
const PACK = 96,
  LANES = 3;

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
    lost: SpineJob[] = [];
  // ย่อนอกเธรดของหน้าจอ เลื่อนชั้นระหว่างโหลดไม่สะดุด
  const small = (from: Blob | HTMLCanvasElement) =>
    createImageBitmap(from, { resizeWidth, resizeHeight, resizeQuality: "high" });
  const one = async (j: SpineJob, pic: Blob | null) => {
    const fake = () => small(fakeSpine(j.info, j.info.fill, font)),
      real = pic && (await small(pic).catch(() => null));
    if (j.file && !real) lost.push(j);
    const img = real ?? (await fake());
    if (live()) sheet.put(j.cell, img);
    else img.close();
  };
  let next = 0;
  const lane = async () => {
    while (live() && next < jobs.length) {
      const part = jobs.slice(next, (next += PACK)),
        files = part.map((j) => j.file).filter(Boolean),
        got = files.length ? await javApi.spinePack(files).catch(() => []) : [];
      let k = 0;
      await Promise.all(part.map((j) => one(j, j.file ? (got[k++] ?? null) : null)));
      if (live()) onPack?.(part);
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  return lost;
}

export function useSpines({ all, list, jav, nameMode, base, sheet, onDraw }: Args) {
  const [pics, setPics] = useState<Map<string, SpinePic>>(() => new Map());
  // ช่องประจำของแต่ละเรื่อง เรื่องใหม่ได้ช่องถัดไป ของเดิมไม่ย้าย
  const [given] = useState(() => new Map<string, number>());
  const cells = useMemo(() => {
    for (const m of all) if (!given.has(m.id)) given.set(m.id, given.size);
    return new Map(given);
  }, [all, given]);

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

  const infoOf = useMemo(
    () =>
      (m: Movie): FilmInfo => {
        const x = jav[m.id],
          p = pics.get(x?.code ?? "");
        return {
          id: m.id,
          code: x?.code || m.name,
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
    [jav, pics, nameMode, base],
  );

  /** ไฟล์รูปสันของเรื่องนี้ ไม่มีคืนข้อความว่าง */
  const fileOf = useMemo(() => (m: Movie) => pics.get(jav[m.id]?.code ?? "")?.file ?? "", [pics, jav]);

  /** รูปที่วาดลงช่องไปแล้ว ของรูปใหญ่แผ่นนี้ */
  const drawn = useRef<{ sheet: SpineSheet | null; by: Map<number, string> }>({ sheet: null, by: new Map() });
  useEffect(() => {
    if (!sheet || !pics.size) return;
    if (drawn.current.sheet !== sheet) drawn.current = { sheet, by: new Map() };
    const { by } = drawn.current,
      jobs: SpineJob[] = [],
      seen = new Set<string>();
    const keyOf = ({ info: i, file }: SpineJob) => file || [i.code, i.title, i.studio, i.fill].join("\n");
    let live = true;
    // ที่อยู่บนชั้นก่อน · เรื่องเดียวกันในสองรายการเป็นคนละก้อนข้อมูล เทียบด้วยรหัส ไม่งั้นอ่านรูปซ้ำทุกเรื่อง (BUGS ข้อ 1401)
    for (const m of [...list, ...all]) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      const cell = cells.get(m.id);
      if (cell === undefined) continue;
      const job = { cell, info: infoOf(m), file: fileOf(m) };
      if (by.get(cell) !== keyOf(job)) jobs.push(job);
    }
    if (!jobs.length) return;
    void putSpines(
      sheet,
      jobs,
      canvasFamily(),
      () => live,
      (done) => {
        for (const j of done) by.set(j.cell, keyOf(j));
        onDraw();
      },
    );
    return () => {
      live = false;
    };
  }, [sheet, pics, all, list, cells, infoOf, fileOf, onDraw]);

  return { cells, infoOf, fileOf, ready: pics.size > 0 };
}
