/* ถามว่าเรื่องไหนในคลังภาพเป็นไฟล์ที่โปรแกรมทำเอง แล้วใส่ป้ายให้ภาพ (BUGS ข้อ 1150)
   รายการไฟล์ที่แปลงใช้ก้อนเดียวกับชั้นไฟล์ที่แปลง · ตารางเฟรมถามเฉพาะเรื่องที่มีภาพจากหลายไฟล์ เรื่องละครั้ง ไม่ถามรายภาพ */
import { useEffect, useMemo, useState } from "react";
import type { EncodedItem, Movie, SavedScene, VidTable } from "../../lib/api";
import { moreOf, useEncodedShelf } from "../../lib/encode/shelfStore";
import type { GalShot } from "./galleryCalc";
import { familiesOf, madeOf, pathKey, tablesFor, withMarks, type Family } from "./galleryOrigin";
import { tableOf } from "./galleryThumbs";

const NONE: never[] = [];

/** ถามเฉพาะชื่อที่ยังไม่รู้ ได้ครบชุดแล้วค่อยบอกหน้าจอ · ถามไม่สำเร็จจดเป็น null ไม่ถามวน · names บรรทัดละชื่อ */
function useAsked<T>(names: string, ask: (name: string) => Promise<T | null>): Map<string, T | null> {
  const [known, setKnown] = useState<Map<string, T | null>>(() => new Map()),
    want = names
      .split("\n")
      .filter((n) => n && !known.has(n))
      .join("\n");
  useEffect(() => {
    if (!want) return;
    let live = true;
    void Promise.all(want.split("\n").map(async (n) => [n, await ask(n).catch(() => null)] as const)).then(
      (got) => live && setKnown((was) => new Map([...was, ...got])),
    );
    return () => {
      live = false;
    };
  }, [want, ask]);
  return known;
}
const askTable = (path: string): Promise<VidTable | null> => tableOf(path);
const askCut = async (id: string) => (await moreOf(id)).cut?.[0] ?? null;

/** เลขรายการของไฟล์ที่แปลงมาแค่บางช่วงและมีภาพในคลัง */
function partsOf(encoded: EncodedItem[], have: Movie[]): string {
  const here = new Set(have.map((m) => pathKey(m.path))),
    parts = encoded.filter((e) => e.cut && here.has(pathKey(e.path)));
  return parts.map((e) => e.id).join("\n");
}

/** ไฟล์ที่ทำมาจากเรื่องเดียวกันอยู่ด้วยกัน */
function useFamilies(have: Movie[], mine: Movie[], scenes: SavedScene[] | null, adult: boolean): Family[] {
  const encoded = useEncodedShelf(adult).items,
    parts = useMemo(() => partsOf(encoded ?? NONE, have), [encoded, have]),
    cuts = useAsked(parts, askCut);
  return useMemo(() => {
    const made = madeOf(encoded ?? NONE, scenes ?? NONE, (id) => cuts.get(id) ?? null);
    return familiesOf(have, mine, made);
  }, [have, mine, encoded, scenes, cuts]);
}

/** have เรื่องที่มีภาพ mine ทุกเรื่องของคลังนี้ · คืนตัวรวมภาพของทุกเรื่องที่ใส่ป้ายแล้ว */
export function useOrigins(have: Movie[], mine: Movie[], scenes: SavedScene[] | null, adult: boolean) {
  const families = useFamilies(have, mine, scenes, adult),
    films = useMemo(() => tablesFor(families).join("\n"), [families]),
    tables = useAsked(films, askTable);
  return useMemo(
    () => (shotsOf: (m: Movie) => GalShot[]) => withMarks(have, shotsOf, families, tables),
    [have, families, tables],
  );
}
