/* ลากบนเส้นซูม ปลายฉากหรือเส้นตำแหน่ง (BUGS ข้อ 1112) · ลากออกนอกเส้น เส้นเลื่อนตาม
   จบได้ทางเดียว ปล่อยเมาส์คือใช้ค่านี้ · Esc สลับหน้า หรือระบบแย่งเมาส์ไป คือกลับที่เดิม จึงไม่มีทางค้าง */
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { moveEdge, snapOf, type Edge, type Frames } from "../../lib/scene/strip";
import type { ScenePg } from "./useScenePage";

/** ดูดเข้าอะไรอยู่ จุดเปลี่ยนฉาก เส้นตำแหน่ง ปลายฉากข้างเคียง */
export type SnapKind = "cut" | "head" | "scene";
export type EdgeMove = { edge: Edge; range: Frames; snap: SnapKind | null };
type Held = {
  kind: Edge | "head";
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
/** เฟรมที่เห็นตอนปลายอยู่ตรงนี้ จบฉากเห็นเฟรมสุดท้ายของฉาก */
export const shownAt = (edge: Edge, r: Frames) => (edge === "in" ? r.a : r.b - 1);

/** ของที่ดูดได้ทุกจุด เรียงแล้ว กับชนิดของแต่ละจุด · จุดเดียวกันหลายชนิด บอกจุดเปลี่ยนฉากก่อน */
function useTargets({ items, cur, cuts }: ScenePg) {
  const mine = cur?.id;
  return useMemo(() => {
    const kinds = new Map<number, SnapKind>();
    for (const s of items) if (s.id !== mine) kinds.set(s.frames[0], "scene").set(s.frames[1] + 1, "scene");
    for (const c of cuts) kinds.set(c, "cut");
    return { kinds, list: [...kinds.keys()].sort((a, b) => a - b) };
  }, [items, mine, cuts]);
}

export function useStripDrag(pg: ScenePg, box: RefObject<HTMLElement | null>) {
  const { stage, view, range, count, active } = pg,
    targets = useTargets(pg),
    [drag, setDrag] = useState<EdgeMove | null>(null),
    [holding, setHolding] = useState(false),
    held = useRef<Held | null>(null);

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
    if (!h.from) return;
    const near = h.free ? [] : [snapOf(pos, targets.list, per), snapOf(pos, [h.frame], per)],
      at = near.filter((n) => n !== null).sort((x, y) => Math.abs(x - pos) - Math.abs(y - pos))[0],
      next = moveEdge(h.from, h.kind, at ?? pos, count),
      snap = at !== undefined && at === (h.kind === "in" ? next.a : next.b) ? (targets.kinds.get(at) ?? "head") : null;
    h.range = next;
    h.at = shownAt(h.kind, next);
    setDrag({ edge: h.kind, range: next, snap });
    stage.show(h.at);
  };

  const finish = (use: boolean) => {
    const h = held.current;
    if (!h) return;
    held.current = null;
    setHolding(false);
    setDrag(null);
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

  const start = (kind: Edge | "head") => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || held.current || !pg.ready) return;
    e.stopPropagation();
    // จับเมาส์ไว้ที่เส้น ปล่อยนอกหน้าต่างก็ยังรู้ · จับแล้วปุ่มไม่ได้โฟกัสเอง ลูกศรขยับปลายต้องใช้
    if (kind !== "head") e.currentTarget.focus({ preventScroll: true });
    box.current!.setPointerCapture(e.pointerId);
    const h: Held = {
      kind,
      from: range,
      frame: stage.frame,
      x0: e.clientX,
      x: e.clientX,
      free: e.altKey,
      moved: false,
      range: null,
      at: stage.frame,
    };
    held.current = h;
    setHolding(true);
    if (kind === "head") follow(h);
  };
  return {
    drag,
    holding,
    start,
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
