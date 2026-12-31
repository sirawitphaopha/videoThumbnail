/* ของที่การเรียงตามงานที่ยังต้องทำต้องรออ่าน และการจำที่ของการ์ดไว้จนกว่าจะเรียงใหม่ (BUGS ข้อ 1441.6)
   ใส่ปกให้เรื่องที่ไม่มีปกแล้วการ์ดอยู่ที่เดิม เห็นทันทีว่าปกถูกไหม (พี่กัน "ให้มันแสดงตรงนั้นแหละ มันจะหายตอนเรียงใหม่") */
import { useEffect, useMemo, useState } from "react";
import { useActressProfiles } from "../../lib/actressProfiles";
import { javApi, type CoverRec, type JavMeta, type Movie } from "../../lib/api";
import { useKnownCodes } from "../../lib/javGuess";
import { useFilmWords } from "../../lib/poses/filmWords";
import {
  isTodo,
  marksOf,
  needOf,
  sortTodo,
  TODO_SORTS,
  type Mark,
  type Need,
  type TodoFacts,
  type TodoKey,
} from "./todoSort";

/** คลังนิ่งเท่านี้แล้วค่อยอ่านทะเบียนปกใหม่ · ระหว่างอ่านโฟลเดอร์คลังเปลี่ยนวินาทีละหลายครั้ง ทะเบียนหลายเมกะไบต์ (BUGS ข้อ 1447) */
const CALM_MS = 1200;
/** ทะเบียนปก อ่านเมื่อต้องใช้ และอ่านใหม่เมื่อคลังเปลี่ยน · อ่านไม่ได้ถือว่าไม่มีเรื่องที่รอ */
function useCovers(on: boolean, movies: readonly Movie[]) {
  const [covers, setCovers] = useState<CoverRec[] | null>(null);
  const first = covers === null;
  useEffect(() => {
    if (!on) return;
    let live = true;
    const read = () =>
      void javApi.coverList().then(
        (l) => live && setCovers(l),
        () => live && setCovers([]),
      );
    const t = window.setTimeout(read, first ? 0 : CALM_MS);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [on, movies]); // eslint-disable-line react-hooks/exhaustive-deps
  return covers;
}

type Jav = Record<string, JavMeta>;
/** on แบบเรียงที่ต้องใช้ของตอนนี้ แบบที่ไม่ใช้ไม่อ่าน */
function useFacts(movies: Movie[], jav: Jav, on: (k: TodoKey) => boolean, anyOn: boolean): TodoFacts {
  const profiles = useActressProfiles(),
    covers = useCovers(on("todo-pair"), movies),
    { words, failed } = useFilmWords(on("todo-scene")),
    codeOf = useKnownCodes(movies, jav, anyOn);
  // อ่านแท็กไม่ได้ นับว่ายังไม่มีเรื่องไหนติด ดีกว่าค้างรอไม่จบ
  const known = words ?? (failed ? NO_WORDS : null);
  return useMemo(() => ({ jav, profiles, covers, words: known, codeOf }), [jav, profiles, covers, known, codeOf]);
}
const NO_WORDS = { id: new Map(), path: new Map() };

/** จำนวนเรื่องของแต่ละแบบในกลุ่มที่ยังต้องทำ ขึ้นท้ายชื่อในเมนู · null คือยังนับไม่เสร็จ */
export function useTodoCounts(movies: Movie[], jav: Jav): Record<TodoKey, number | null> {
  const facts = useFacts(movies, jav, () => true, true);
  return useMemo(
    () =>
      Object.fromEntries(
        TODO_SORTS.map(({ value }) => [value, countIf(movies, needOf(value, movies, facts))]),
      ) as Record<TodoKey, number | null>,
    [movies, facts],
  );
}
const countIf = (movies: Movie[], need: Need | null) => need && movies.reduce((n, m) => n + +need(m), 0);

/** ตัวเรียงของแบบที่เลือกอยู่ · turn เลขเปลี่ยนคือกดเรียงใหม่หรือกลับเข้าหน้านี้ · คืน null เมื่อไม่ใช่แบบนี้หรือยังอ่านไม่เสร็จ */
export function useTodoSort(sort: string, turn: number, movies: Movie[], jav: Jav) {
  const key = isTodo(sort) ? sort : null,
    facts = useFacts(movies, jav, (k) => k === key, key !== null),
    now = useMemo(() => key && needOf(key, movies, facts), [key, movies, facts]);
  const [kept, setKept] = useState<{ at: string; marks: Map<string, Mark> } | null>(null);
  const at = `${key} ${turn}`;
  // จำที่ของทุกเรื่องครั้งเดียวต่อการเรียงหนึ่งครั้ง · เรื่องที่เข้าคลังทีหลังดูสภาพจริง
  if (now && movies.length && kept?.at !== at) setKept({ at, marks: marksOf(movies, now, facts.codeOf) });
  return useMemo(() => {
    if (!key || !now || kept?.at !== at) return null;
    const late = movies.filter((m) => !kept.marks.has(m.id)),
      marks = late.length ? new Map([...kept.marks, ...marksOf(late, now, facts.codeOf)]) : kept.marks;
    return (list: readonly Movie[]) => sortTodo(list, key, marks);
  }, [key, now, kept, at, movies, facts.codeOf]);
}
