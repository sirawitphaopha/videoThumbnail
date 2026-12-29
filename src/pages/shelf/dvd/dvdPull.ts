/* ชี้ที่สัน กล่องเลื่อนออกจากชั้นแล้วเอียงโชว์หน้าปก (BUGS ข้อ 1385)
   ดึงได้ทีละใบ ใบก่อนกำลังเลื่อนกลับได้พร้อมกัน จึงมีกล่องจริงไว้สลับกันสามใบ */
import * as THREE from "three";
import { makeBox, type DvdBox } from "./dvdBox";
import { CASE } from "./dvdModel";
import type { Shelf } from "./dvdShelf";
import { type Film, type Spot, Spring } from "./dvdStage";

export type Pull = {
  /** ดึงช่องนี้ออก · null เก็บใบที่ดึงอยู่เข้าที่ */
  show(slot: number | null, film?: Film): void;
  /** ใบนี้ถูกหยิบไปกลางจอ ช่องบนชั้นว่าง · false วางคืนตรงที่ดึงค้าง แล้วเลื่อนเข้าชั้น */
  hold(slot: number, film: Film, on: boolean): void;
  /** กล่องของช่องนี้อยู่ตรงไหน · out ตอนดึงออกมาสุด ไม่ใส่คือตอนนี้ */
  spot(slot: number, out?: boolean): Spot;
  /** กรอบที่กล่องกินบนจอตอนดึงออกมาสุด */
  frame(slot: number): { left: number; top: number; width: number; height: number };
  /** เปลี่ยนสีพลาสติก รหัสใน caseColors.ts */
  tint(id: string): void;
  /** ชั้นจัดใหม่ เก็บทุกใบทันที รวมใบที่หยิบไปกลางจอ เลขช่องเดิมใช้ไม่ได้แล้ว */
  reset(): void;
  dispose(): void;
};

const SIDE = Math.PI / 2;
/** หันโชว์หน้าปกเท่านี้ ยังเห็นสันอยู่ */
const TILT = 0.62;
/** เลื่อนออกมาเท่านี้ มุมหลังของกล่องพ้นกล่องข้าง ๆ พอดีตอนเอียง */
const OUT = 12.6;
const HANDS = 3;

type Hand = { box: DvdBox; slot: number; t: Spring; held: boolean };

export async function makePull(shelf: Shelf, width: () => number, still: boolean): Promise<Pull> {
  const boxes = await Promise.all(Array.from({ length: HANDS }, () => makeBox(16)));
  const hands: Hand[] = boxes.map((box) => {
    box.root.visible = false;
    shelf.world.add(box.root);
    return { box, slot: -1, t: new Spring(0, 0, 10), held: false };
  });
  // แต่งปกเปล่าให้การ์ดจอเตรียมวิธีระบายสีไว้ก่อน ไม่งั้นใบแรกที่ชี้ช้ากว่าใบอื่นร้อยกว่ามิลลิวินาที (BUGS ข้อ 1390.3)
  const blank = document.createElement("canvas");
  [blank.width, blank.height] = [30, 20];
  boxes.forEach((b) => b.dress(blank, { front: { x: 0.53, w: 0.47 }, spine: { x: 0.47, w: 0.06 } }, "#888"));
  shelf.view.renderer.compile(shelf.view.scene, shelf.view.camera);
  const at = new THREE.Vector3(),
    end = new THREE.Vector3();
  const ease = THREE.MathUtils.smoothstep;

  /** ท่าของกล่องที่ดึงออกมา t ส่วน · เลื่อนตรงออกมาก่อนแล้วค่อยเอียง สันอยู่ที่เดิมใต้เมาส์ */
  function pose(o: THREE.Object3D, slot: number, t: number) {
    const yaw = SIDE - (SIDE - TILT) * ease(t, 0.38, 1);
    shelf.spot(slot, o.position);
    // กล่องท้ายแถวเอียงแล้วเลยขอบชั้น ขยับเข้ามาให้เห็นปกครบ
    const over = Math.max(0, o.position.x + CASE.w * Math.cos(TILT) - width() - 1);
    o.position.x += (CASE.w / 2) * Math.cos(yaw) - over * ease(t, 0.38, 1);
    o.position.z += OUT * ease(t, 0, 0.75);
    o.rotation.y = yaw;
  }
  const tell = () => shelf.take(new Set(hands.filter((h) => h.slot >= 0).map((h) => h.slot)));
  function step(dt: number) {
    let busy = false;
    for (const h of hands) {
      if (h.slot < 0 || h.held) continue;
      const moving = h.t.step(dt);
      busy ||= moving;
      if (!moving && h.t.x === 0) {
        h.slot = -1;
        h.box.root.visible = false;
        tell();
      } else pose(h.box.root, h.slot, h.t.x);
    }
    shelf.shade();
    return busy;
  }
  function go() {
    if (still) hands.forEach((h) => h.t.jump());
    shelf.view.run(step);
  }
  /** กล่องจริงของช่องนี้ ใบที่กำลังเลื่อนกลับใช้ต่อได้ ไม่มีก็เอาใบว่างหรือใบที่ใกล้ถึงที่สุด */
  function take(slot: number, film: Film): Hand {
    const same = hands.find((h) => h.slot === slot);
    if (same) return same;
    const h = hands.filter((x) => !x.held).sort((a, b) => a.t.x - b.t.x)[0]!;
    h.slot = slot;
    h.t.to = 0;
    h.t.jump();
    h.box.dress(film.img, film.jacket, film.fill);
    pose(h.box.root, slot, 0);
    h.box.root.visible = true;
    tell();
    return h;
  }
  /** จุดในชั้นไปเป็นจุดบนหน้าจอ */
  function onScreen(v: THREE.Vector3) {
    const r = shelf.view.renderer.domElement.getBoundingClientRect();
    v.project(shelf.view.camera);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }
  const ghost = new THREE.Object3D();
  const find = (slot: number) => hands.find((h) => h.slot === slot);

  return {
    show(slot, film) {
      for (const h of hands) if (h.slot !== slot) h.t.to = 0;
      if (slot !== null && film) take(slot, film).t.to = 1;
      go();
    },
    hold(slot, film, on) {
      const h = take(slot, film);
      h.held = on;
      h.t.x = 1;
      h.t.to = on ? 1 : 0;
      h.box.root.visible = !on;
      if (!on) pose(h.box.root, slot, 1);
      go();
    },
    spot(slot, out) {
      const t = out ? 1 : (find(slot)?.t.x ?? 0);
      pose(ghost, slot, t);
      at.copy(ghost.position).y += CASE.h / 2;
      end.copy(ghost.position).y -= CASE.h / 2;
      const [a, b] = [onScreen(at), onScreen(end)];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, h: b.y - a.y, yaw: ghost.rotation.y };
    },
    frame(slot) {
      pose(ghost, slot, 1);
      ghost.updateMatrixWorld(true);
      const pts = [-1, 1].flatMap((x) =>
        [-1, 1].flatMap((y) =>
          [-1, 1].map((z) =>
            onScreen(at.set((x * CASE.w) / 2, (y * CASE.h) / 2, (z * CASE.d) / 2).applyMatrix4(ghost.matrixWorld)),
          ),
        ),
      );
      const [xs, ys] = [pts.map((p) => p.x), pts.map((p) => p.y)],
        [left, top] = [Math.min(...xs), Math.min(...ys)];
      return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
    },
    tint: (id) => boxes.forEach((b) => b.tint(id)),
    reset() {
      for (const h of hands) {
        h.held = false;
        h.slot = -1;
        h.t.to = 0;
        h.t.jump();
        h.box.root.visible = false;
      }
      tell();
    },
    dispose: () => boxes.forEach((b) => b.dispose()),
  };
}
