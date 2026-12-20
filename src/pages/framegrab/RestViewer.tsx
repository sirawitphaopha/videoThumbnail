/* ภาพขยายของภาพค้างในส่วนเลือกช่วง เดินทีละเฟรมหรือกระโดดฉากได้ (BUGS ข้อ 175.21) · แยกจาก RestPeek.tsx */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import FullView from "../../components/FullView";
import { vidApi, type VidTable } from "../../lib/api";
import { L } from "../../lib/ctxLabels";
import { sceneStep, scenesOf } from "../../lib/sceneJob";
import { seekOf, type Framerate } from "../../lib/vidFrames";
import { clock } from "./grabCalc";

/** เมนูคลิกขวา n เฟรมของภาพที่คลิก ภาพค้างหรือภาพในตัวดูรูปเต็มจอ · view คลิกขวาในตัวดูรูป (BUGS ข้อ 179.18) */
export type RestMenu = { x: number; y: number; n: number; view?: boolean };
type Big = { n: number; src: string; thumb: string; rect: DOMRect };

export function useRestView(movie: string, table: VidTable, onMenu: (m: RestMenu) => void) {
  const [big, setBig] = useState<Big | null>(null);
  const [opening, setOpening] = useState(false);
  /** กรอบภาพค้าง ภาพขยายลอยออกจากตรงนี้ */
  const box = useRef<HTMLDivElement>(null);
  /** ภาพขนาดเต็มที่ถอดไว้ ตามเลขเฟรม ขอทีละ 8 เฟรมในทิศที่เดิน กดลูกศรต่อกันแล้วขึ้นทันที เก็บไม่เกิน 64 เฟรม */
  const fullCache = useRef(new Map<number, string>());
  /** ภาพที่ดูอยู่ล่าสุด ตัวดูรูปจำคำสั่งลูกศรไว้ตั้งแต่ตอนเปิด คำสั่งจึงต้องอ่านเฟรมปัจจุบันจากตรงนี้ ไม่ใช่จากค่าตอนสร้างคำสั่ง */
  const bigRef = useRef(big);
  useLayoutEffect(() => {
    bigRef.current = big;
  });
  // คลิกขวาในตัวดูรูปเต็มจอขึ้นเมนูเดียวกันกับเฟรมที่กำลังดู (BUGS ข้อ 179.18 "กดดูแบบเต็ม ก็ขอคลิกขวาได้ด้วย") · ดักจากข้างนอก ตัวดูรูปเป็นของกลางที่ยกจากต้นฉบับ ไม่แก้ข้างใน
  const viewing = !!big;
  useEffect(() => {
    if (!viewing) return;
    const on = (e: MouseEvent) => {
      const cur = bigRef.current;
      if (!cur || (e.target as HTMLElement).closest?.(".mm")) return;
      e.preventDefault();
      onMenu({ x: e.clientX, y: e.clientY, n: cur.n, view: true });
    };
    window.addEventListener("contextmenu", on, true);
    return () => window.removeEventListener("contextmenu", on, true);
  }, [viewing, onMenu]);

  const fullOf = async (n: number, dir: 1 | -1) => {
    const kept = fullCache.current;
    const hit = kept.get(n);
    if (hit) return hit;
    const start = dir > 0 ? n : Math.max(0, n - 7);
    const v = await vidApi.frames(movie, seekOf(table, start), 8, Math.min(2160, Math.max(90, table.h)));
    v.forEach((u, i) => kept.set(start + i, u));
    for (const old of kept.keys()) {
      if (kept.size <= 64) break;
      kept.delete(old);
    }
    return kept.get(n) ?? v[0] ?? null;
  };
  const open = (n: number, thumb: string | null | undefined) => {
    const el = box.current;
    if (opening || !thumb || !el) return;
    const rect = el.querySelector("img")?.getBoundingClientRect() ?? el.getBoundingClientRect();
    setOpening(true);
    fullOf(n, 1)
      .then(
        (u) => {
          if (u) setBig({ n, src: u, thumb, rect });
        },
        () => {},
      )
      .finally(() => setOpening(false));
  };
  /** ไปเฟรมอื่นในภาพขยาย ภาพเดิมเป็นภาพย่อระหว่างรอ · เลขเฟรมคิดจากเฟรมที่ดูอยู่ตอนกด */
  const go = (to: (now: number) => number | null, dir: 1 | -1) => {
    const cur = bigRef.current;
    const n = cur && to(cur.n);
    if (!cur || n == null) return;
    const m = Math.max(0, Math.min(table.times.length - 1, n));
    if (m === cur.n) return;
    const prev = cur.src;
    setBig((b) => (b ? { ...b, n: m } : b));
    fullOf(m, dir).then(
      (u) => {
        if (u) setBig((b) => (b && b.n === m ? { ...b, src: u, thumb: prev } : b));
      },
      () => {},
    );
  };
  return { big, box, opening, open, go, close: () => setBig(null) };
}

export default function RestViewer(p: {
  view: ReturnType<typeof useRestView>;
  movie: string;
  table: VidTable;
  fr: Framerate;
  /** เฟรมเริ่มของช่วงที่เลือก */
  n: number;
}) {
  const { big, go, close } = p.view;
  if (!big) return null;
  const file = p.movie.split(/[\\/]/).pop() ?? "";
  const scenes = scenesOf(p.table).list;
  return (
    <FullView
      src={big.src}
      thumb={big.thumb}
      originRect={big.rect}
      onClose={close}
      info={{
        name: `${file.replace(/\.[^.]+$/, "")} ${clock(p.fr.timeAt(big.n))} เฟรม ${big.n.toLocaleString("en-US")}`,
        origDimText: `${p.table.w} × ${p.table.h}`,
      }}
      hasPrev={big.n > 0}
      hasNext={big.n < p.table.times.length - 1}
      onPrev={() => go((now) => now - 1, -1)}
      onNext={() => go((now) => now + 1, 1)}
      menuActions={[
        { label: L("scenePrev"), onClick: () => go((now) => sceneStep(scenes, now, -1), -1) },
        { label: L("sceneNext"), onClick: () => go((now) => sceneStep(scenes, now, 1), 1) },
        { label: L("backToPick"), onClick: () => go(() => p.n, 1) },
      ]}
    />
  );
}
