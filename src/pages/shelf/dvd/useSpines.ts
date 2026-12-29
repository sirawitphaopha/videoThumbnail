/* รูปสันของทั้งคลังลงรูปใหญ่ กับข้อมูลที่ใช้ทำกล่องของแต่ละเรื่อง (BUGS ข้อ 1385)
   อ่านแถวบนสุดของชั้นก่อน ที่เหลือตามมา · เรื่องที่รูปไม่เปลี่ยนไม่อ่านซ้ำ */
import { useEffect, useMemo, useRef, useState } from "react";
import { javApi, thumbUrl, type JavMeta, type Movie, type SpinePic } from "../../../lib/api";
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
  sheet: SpineSheet | null;
  /** รูปใหญ่เปลี่ยน ชั้นวาดใหม่ */
  onDraw: () => void;
};

/** อ่านรูปพร้อมกันเท่านี้ · ส่งเข้าการ์ดจอหลังได้ครบชุดแรก แล้วทุกช่วงเวลานี้ */
const LANES = 24,
  FIRST = 260,
  EVERY_MS = 500;

export function useSpines({ all, list, jav, nameMode, sheet, onDraw }: Args) {
  /** สีสันของเรื่องที่ไม่มีสีเด่นหรือไม่มีปก ตามโทนของโปรแกรม */
  const [base] = useState(() => getComputedStyle(document.documentElement).getPropertyValue("--accent-d").trim());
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
    javApi.spinePics(codes).then(
      (l) => live && setPics(new Map(l.map((p) => [p.code, p]))),
      // อ่านไม่ได้ทั้งชุด ชั้นยังขึ้นเป็นสันปลอมครบทุกเรื่อง
      () => live && setPics(new Map([["", { code: "", file: "", fill: "", cover: "", front: [0, 1], spine: null }]])),
    );
    return () => {
      live = false;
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

  /** รูปที่วาดลงช่องไปแล้ว ของรูปใหญ่แผ่นนี้ */
  const drawn = useRef<{ sheet: SpineSheet | null; by: Map<number, string> }>({ sheet: null, by: new Map() });
  useEffect(() => {
    if (!sheet || !pics.size) return;
    if (drawn.current.sheet !== sheet) drawn.current = { sheet, by: new Map() };
    const { by } = drawn.current,
      font = canvasFamily(),
      jobs: (() => Promise<void> | void)[] = [];
    let live = true;
    for (const m of new Set([...list, ...all])) {
      const cell = cells.get(m.id),
        i = infoOf(m),
        file = pics.get(jav[m.id]?.code ?? "")?.file ?? "",
        key = file || [i.code, i.title, i.studio, i.fill].join("\n");
      if (cell === undefined || by.get(cell) === key) continue;
      const fake = () => {
        sheet.put(cell, fakeSpine(i, i.fill, font));
        by.set(cell, key);
      };
      jobs.push(() => {
        const src = thumbUrl(file || null);
        if (!src) return fake();
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = src;
        return img.decode().then(() => {
          if (!live) return;
          sheet.put(cell, img);
          by.set(cell, key);
        }, fake);
      });
    }
    if (!jobs.length) return;
    let next = 0,
      done = 0,
      sent = 0;
    const lane = async () => {
      while (live && next < jobs.length) {
        await jobs[next++]?.();
        done++;
        const due = done === jobs.length || (done >= FIRST && performance.now() - sent > EVERY_MS);
        if (!live || !due) continue;
        sent = performance.now();
        sheet.send();
        onDraw();
      }
    };
    void Promise.all(Array.from({ length: LANES }, lane));
    return () => {
      live = false;
    };
  }, [sheet, pics, all, list, cells, infoOf, jav, onDraw]);

  return { cells, infoOf, ready: pics.size > 0 };
}
