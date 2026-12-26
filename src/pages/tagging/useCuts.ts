/* งานของเส้นแบ่งซีน แบ่ง เอาออก และลาก (BUGS ข้อ 1231) · แก้ครั้งแรกเก็บทั้งชุดที่เห็นอยู่ เลิกทำแล้วกลับไปเป็นที่โปรแกรมแบ่งให้ */
import { useMemo } from "react";
import type { FilmTags, MapCut } from "../../lib/api";
import { addCut, cutsOf, dropCut, moveCut } from "../../lib/tagging/cuts";
import { stamp } from "../../lib/tagging/mapCalc";
import { useSame } from "../scene/useSame";
import type { Saves } from "./useSaves";

type CutsIn = {
  tags: FilmTags | null;
  /** เส้นที่โปรแกรมแบ่งให้ */
  made: readonly MapCut[];
  length: number;
  saves: Saves;
  locked: string | null;
};
export function useCuts({ tags, made, length, saves, locked }: CutsIn) {
  const own = tags?.cuts ?? null,
    now = useMemo(() => cutsOf(own, made), [own, made]);
  const change = (label: string, next: readonly number[]) => {
    if (!locked && next !== now.list) void saves.change(label, (b) => ({ ...b, cuts: [...next] }));
  };
  const add = useSame((t: number) => change(`แบ่งซีนที่ ${stamp(t)}`, addCut(now.list, t, length))),
    drop = useSame((t: number) => change(`เอาเส้นแบ่งซีนที่ ${stamp(t)} ออก`, dropCut(now.list, t))),
    move = useSame((from: number, to: number) => change("เลื่อนเส้นแบ่งซีน", moveCut(now.list, from, to, length)));
  return useMemo(() => ({ ...now, add, drop, move, why: locked }), [now, add, drop, move, locked]);
}
export type Cuts = ReturnType<typeof useCuts>;
