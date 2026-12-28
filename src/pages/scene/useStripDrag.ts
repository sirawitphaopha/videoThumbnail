/* ลากบนเส้นซูม ปลายฉากหรือเส้นตำแหน่ง (BUGS ข้อ 1112) · ลากออกนอกเส้น เส้นเลื่อนตาม
   หน้าติดแท็กลากที่ว่างได้ช่วงใหม่ (onNew BUGS ข้อ 1230) หน้าฉากลากที่ว่างคือเลื่อนเส้นตำแหน่ง
   จบได้ทางเดียว ปล่อยเมาส์คือใช้ค่านี้ · Esc สลับหน้า หรือระบบแย่งเมาส์ไป คือกลับที่เดิม จึงไม่มีทางค้าง */
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { moveEdge, snapOf, type Edge, type Frames } from "../../lib/scene/strip";
import type { LinePg } from "./linePg";
import { targetsOf, type SnapKind } from "./sceneCalc";

/** fresh กำลังลากช่วงใหม่ ไม่ใช่ขยับช่วงที่เลือก */
export type EdgeMove = { edge: Edge; range: Frames; snap: SnapKind | null; fresh?: boolean };
/** ปลายนี้ไปได้ตั้งแต่เฟรมไหนถึงเฟรมไหน */
export type Walls = (edge: Edge) => readonly [number, number];
export const within = (at: number, walls?: readonly [number, number]) =>
  walls ? Math.min(Math.max(at, walls[0]), walls[1]) : at;
type More = {
  /** ลากที่ว่างได้ช่วงใหม่ กดเฉย ๆ ยังไปเฟรมนั้น เลื่อนเส้นตำแหน่งด้วยการลากแถบบนสุด · ไม่ส่งคือลากที่ว่างเลื่อนเส้นตำแหน่ง */
  onNew?: ((r: Frames) => void) | undefined;
  walls?: Walls | undefined;
};
type Held = {
  kind: Edge | "head" | "new";
  /** ช่วงใหม่ จุดที่กดบนแกนเฟรม ดูดแล้วตอนเริ่มลาก */
  root: number;
  /** ช่วงกับเฟรมบนจอก่อนลาก */
  from: Frames | null;
  frame: number;
  x0: number;
  x: number;
  /** กด Alt อยู่ ไม่ดูด */
  free: boolean;
  moved: boolean;
  /** ผลล่าสุด อ่านตอนปล่อยเมาส์ซึ่งมาก่อนรอบวาดได้ */
  range: Frames | null;
  at: number;
};

/** ขยับไม่ถึงเท่านี้คือกด ไม่ใช่ลาก */
const MOVE_PX = 3;
/** แถบบนสุดของเส้นที่หัวของเส้นตำแหน่งอยู่ เท่ากับ top ของ .sp-film */
const HEAD_BAND = 14;
/** เฟรมที่เห็นตอนปลายอยู่ตรงนี้ จบฉากเห็นเฟรมสุดท้ายของฉาก */
export const shownAt = (edge: Edge, r: Frames) => (edge === "in" ? r.a : r.b - 1);

function useTargets({ items, cur, cuts }: LinePg) {
  const mine = cur?.id;
  return useMemo(() => targetsOf(items, mine, cuts), [items, mine, cuts]);
}

export function useStripDrag(pg: LinePg, box: RefObject<HTMLElement | null>, { onNew, walls }: More = {}) {
  const { stage, view, range, count, active } = pg,
    targets = useTargets(pg),
    [drag, setDrag] = useState<EdgeMove | null>(null),
    [holding, setHolding] = useState(false),
    held = useRef<Held | null>(null);

  /** จุดที่ดูดเข้า ใกล้สุดก่อน · ไม่มีคืน undefined */
  const pull = (h: Held, pos: number, per: number) =>
    (h.free ? [] : [snapOf(pos, targets.list, per), snapOf(pos, [h.frame], per)])
      .filter((n) => n !== null)
      .sort((x, y) => Math.abs(x - pos) - Math.abs(y - pos))[0];
  const kindOf = (at: number | undefined, edge: number) =>
    at !== undefined && at === edge ? (targets.kinds.get(at) ?? "head") : null;

  const put = (h: Held, edge: Edge, range: Frames, at: number | undefined) => {
    h.range = range;
    h.at = shownAt(edge, range);
    setDrag({ edge, range, fresh: h.kind === "new", snap: kindOf(at, edge === "in" ? range.a : range.b) });
    stage.show(h.at);
  };
  /** ช่วงใหม่ตั้งแต่จุดที่กดถึงเมาส์ ลากย้อนก็ได้ */
  const grow = (h: Held, pos: number, per: number) => {
    const at = pull(h, pos, per),
      end = Math.min(Math.max(Math.round(at ?? pos), 0), count),
      edge = end < h.root ? "in" : "out",
      a = Math.min(end, h.root, count - 1);
    put(h, edge, { a, b: Math.max(end, h.root, a + 1) }, at);
  };

  const follow = (h: Held) => {
    const r = box.current!.getBoundingClientRect(),
      { a, b } = view.now(),
      per = r.width / (b - a),
      pos = a + (h.x - r.left) / per;
    if (h.kind === "head") {
      // ช่องหนึ่งช่องคือหนึ่งเฟรม ชี้ตรงไหนของช่องก็ได้เฟรมนั้น
      h.at = Math.min(Math.max(Math.floor(pos), 0), count - 1);
      return stage.show(h.at);
    }
    if (h.kind === "new") {
      // จุดที่กดดูดเข้าของใกล้ ๆ ครั้งเดียวตอนเริ่มลาก แล้วอยู่กับที่
      if (!h.range) h.root = Math.min(Math.max(Math.round(pull(h, h.root, per) ?? h.root), 0), count);
      return grow(h, pos, per);
    }
    if (!h.from) return;
    const at = pull(h, pos, per);
    put(h, h.kind, moveEdge(h.from, h.kind, within(at ?? pos, walls?.(h.kind)), count), at);
  };

  const finish = (use: boolean) => {
    const h = held.current;
    if (!h) return;
    held.current = null;
    setHolding(false);
    setDrag(null);
    if (h.kind === "new") {
      if (!h.moved && use) stage.show(h.at);
      void stage.land(use ? h.at : h.frame);
      if (use && h.moved && h.range) onNew?.(h.range);
      return;
    }
    if (!h.moved && h.kind !== "head") return;
    void stage.land(use ? h.at : h.frame);
    if (use && h.kind !== "head" && h.range) pg.setRange(h.range, h.kind === "in" ? "เลื่อนจุดเริ่มฉาก" : "เลื่อนจุดจบฉาก");
  };

  // ตัวดักระดับหน้าต่างกับตัวเลื่อนเส้นเรียกของรอบวาดล่าสุด
  const live = useRef({ follow, finish, pan: view.pan });
  // oxlint-disable-next-line react/refs -- อ่านในตัวดักเหตุการณ์เท่านั้น
  live.current = { follow, finish, pan: view.pan };

  useEffect(() => {
    if (!holding) return;
    const key = (e: KeyboardEvent) => {
      const h = held.current;
      if (!h || (e.key !== "Escape" && e.key !== "Alt")) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") return live.current.finish(false);
      // กดหรือปล่อย Alt ตอนเมาส์นิ่งก็มีผลทันที
      h.free = e.type === "keydown";
      if (h.moved) live.current.follow(h);
    };
    const leave = () => live.current.finish(false);
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
    window.addEventListener("blur", leave);
    // ลากค้างนอกเส้น เลื่อนเส้นไปเรื่อย ๆ ยิ่งไกลยิ่งเร็ว
    let id = requestAnimationFrame(function step() {
      const h = held.current,
        r = box.current?.getBoundingClientRect();
      if (h?.moved && r) {
        const out = h.x < r.left ? h.x - r.left : Math.max(0, h.x - r.right);
        if (out) {
          live.current.pan(out / r.width / 8);
          live.current.follow(h);
        }
      }
      id = requestAnimationFrame(step);
    });
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("keyup", key, true);
      window.removeEventListener("blur", leave);
      cancelAnimationFrame(id);
    };
  }, [holding, box]);
  // สลับหน้าระหว่างลาก
  useEffect(() => {
    if (!active) live.current.finish(false);
  }, [active]);

  const start = (kind: Held["kind"]) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || held.current || !pg.ready) return;
    e.stopPropagation();
    const r = box.current!.getBoundingClientRect(),
      { a, b } = view.now(),
      root = Math.min(Math.max(a + ((e.clientX - r.left) / r.width) * (b - a), 0), count);
    // จับเมาส์ไว้ที่เส้น ปล่อยนอกหน้าต่างก็ยังรู้ · จับแล้วปุ่มไม่ได้โฟกัสเอง ลูกศรขยับปลายต้องใช้
    if (kind === "in" || kind === "out") e.currentTarget.focus({ preventScroll: true });
    box.current!.setPointerCapture(e.pointerId);
    const h: Held = {
      kind,
      root,
      from: range,
      frame: stage.frame,
      x0: e.clientX,
      x: e.clientX,
      free: e.altKey,
      moved: false,
      range: null,
      at: kind === "new" ? Math.min(Math.floor(root), count - 1) : stage.frame,
    };
    held.current = h;
    setHolding(true);
    if (kind === "head") follow(h);
  };
  return {
    drag,
    holding,
    start,
    /** กดที่ว่างบนเส้น */
    press: (e: React.PointerEvent<HTMLElement>) => {
      const band = e.clientY - box.current!.getBoundingClientRect().top < HEAD_BAND;
      start(onNew && !band ? "new" : "head")(e);
    },
    /** ใส่ที่ตัวเส้น */
    hold: {
      onPointerMove: (e: React.PointerEvent) => {
        const h = held.current;
        if (!h) return;
        // ปล่อยเมาส์ไปแล้วโดยไม่ได้รับเหตุการณ์
        if (!e.buttons) return finish(true);
        h.x = e.clientX;
        h.free = e.altKey;
        if (!h.moved) {
          if (Math.abs(h.x - h.x0) < MOVE_PX) return;
          h.moved = true;
          // ลูกศรที่เพิ่งกดก่อนจับเมาส์บันทึกไปแล้วระหว่างนี้ เริ่มจากช่วงล่าสุด
          h.from = range;
        }
        follow(h);
      },
      onPointerUp: () => finish(true),
      onPointerCancel: () => finish(false),
      onLostPointerCapture: () => finish(false),
    },
  };
}
