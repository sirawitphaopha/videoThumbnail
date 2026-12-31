/* รหัสที่แกะจากชื่อไฟล์ ของเรื่องในคลังหนังผู้ใหญ่ที่ยังไม่มีข้อมูล (BUGS ข้อ 583.6)
   เดิมการ์ดบนชั้นของเรื่องที่ยังไม่ดึงข้อมูลขึ้นชื่อไฟล์ดิบยาว (FC2PPV 4820182 A Swollen, …) ตอนนี้ขึ้นรหัสที่แกะได้แบบหน้าต่างดึงข้อมูล
   แกะครั้งเดียวต่อชื่อไฟล์ จำผลไว้ทั้งรอบที่เปิดโปรแกรม ไม่ยิงคำสั่งซ้ำตอนเลื่อนชั้น */
import { useEffect, useMemo, useState } from "react";
import { javApi, type CodeConfidence, type JavMeta, type Movie, type ParsedCode } from "./api";
import { useOnChange } from "./useOnChange";

export type GuessedCode = { code: string; confidence: CodeConfidence };
const NONE: GuessedCode = { code: "", confidence: "none" };
const cache = new Map<string, GuessedCode>();
const waiting = new Map<string, Promise<GuessedCode>>();

const trust = (r: ParsedCode): GuessedCode =>
  r.confidence === "none" ? NONE : { code: r.code, confidence: r.confidence };

function guess(file: string): Promise<GuessedCode> {
  const hit = cache.get(file);
  if (hit !== undefined) return Promise.resolve(hit);
  let p = waiting.get(file);
  if (!p) {
    p = javApi
      .parseCode(file)
      .then(trust)
      .catch(() => NONE)
      .then((c) => {
        cache.set(file, c);
        waiting.delete(file);
        return c;
      });
    waiting.set(file, p);
  }
  return p;
}

/** รหัสพร้อมความมั่นใจ · ยังแกะไม่เสร็จหรือไม่ต้องแกะ คืน null */
export function useCodeGuess(file: string | null): GuessedCode | null {
  const [code, setCode] = useState(() => (file ? (cache.get(file) ?? null) : null));
  // เปลี่ยนเรื่องหรือเปลี่ยนชื่อไฟล์แล้ว ผลของชื่อเดิมต้องไม่ค้าง
  useOnChange([file], () => setCode(file ? (cache.get(file) ?? null) : null));
  useEffect(() => {
    if (!file) return;
    let live = true;
    void guess(file).then((c) => {
      if (live) setCode(c);
    });
    return () => {
      live = false;
    };
  }, [file]);
  return code;
}

/** ชื่อไฟล์พร้อมนามสกุล ส่ง null เมื่อไม่ต้องแกะ (มีข้อมูลแล้วหรือไม่ใช่คลังหนังผู้ใหญ่) · คืนรหัสหรือข้อความว่างถ้าแกะไม่ได้ */
export const useGuessedCode = (file: string | null) => useCodeGuess(file)?.code ?? "";

/** รหัสของทุกเรื่องในคลังหนังผู้ใหญ่ จากข้อมูลที่ดึงไว้ก่อน ไม่มีค่อยแกะจากชื่อไฟล์ · แกะทั้งคลังทีเดียว การ์ดบนชั้นใช้ผลเดียวกัน
    on เท็จไม่แกะ (BUGS ข้อ 1424.2) · คืน null จนกว่าจะแกะครั้งแรกเสร็จ (ข้อ 1441.6) */
export function useKnownCodes(
  movies: Movie[],
  jav: Record<string, JavMeta>,
  on: boolean,
): ((m: Movie) => string) | null {
  const [guessed, setGuessed] = useState<ReadonlyMap<string, string> | null>(null);
  useEffect(() => {
    if (!on) return;
    const files = movies.filter((m) => !jav[m.id]?.code).map((m) => `${m.name}.${m.ext}`),
      fresh = files.filter((f) => !cache.has(f));
    let live = true;
    void (fresh.length ? javApi.parseCodes(fresh) : Promise.resolve([])).then(
      (l) => {
        l.forEach((r, i) => cache.set(fresh[i]!, trust(r)));
        if (live) setGuessed(new Map(files.map((f) => [f, cache.get(f)?.code ?? ""])));
      },
      // แกะไม่ได้ ใช้เท่าที่มีจากข้อมูล ดีกว่ารอไม่จบ
      () => live && setGuessed((was) => was ?? new Map()),
    );
    return () => {
      live = false;
    };
  }, [movies, jav, on]);
  return useMemo(() => guessed && ((m) => codeIn(jav, m) || guessed.get(`${m.name}.${m.ext}`) || ""), [jav, guessed]);
}
const codeIn = (jav: Record<string, JavMeta>, m: Movie) => jav[m.id]?.code ?? "";

/** แบบไม่ต้องรอ ระหว่างแกะเรื่องที่ยังไม่มีข้อมูลได้ข้อความว่าง */
export function useShelfCodes(movies: Movie[], jav: Record<string, JavMeta>, on: boolean): (m: Movie) => string {
  const known = useKnownCodes(movies, jav, on);
  return useMemo(() => known ?? ((m) => codeIn(jav, m)), [known, jav]);
}
