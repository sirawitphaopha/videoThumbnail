/* ชี้ที่สัน กล่องเลื่อนออกจากชั้นแล้วเอียงโชว์หน้าปก (BUGS ข้อ 1385)
   ดึงได้ทีละใบ ใบก่อนกำลังเลื่อนกลับได้พร้อมกัน จึงมีกล่องจริงไว้สลับกันสามใบ */
import * as THREE from "three";
import { makeBox, type DvdBox } from "./dvdBox";
import { CASE } from "./dvdModel";
import type { Shelf } from "./dvdShelf";
import { capOf, pullPose, TILT } from "./pullPose";
import { type Film, type Spot, Spring } from "./dvdStage";

export type Pull = {
  /** ดึงช่องนี้ออก · null เก็บใบที่ดึงอยู่เข้าที่ */
  show(slot: number | null, film?: Film): void;
  /** มือลากกล่องของช่องนี้ เยื้องจากที่ดึงค้างไปเท่านี้เซนติเมตร · null ปล่อยมือ กล่องกลับเข้าชั้น (BUGS ข้อ 1403) */
  drag(slot: number, film: Film, by: { x: number; y: number } | null): void;
  /** ใบนี้ถูกหยิบไปกลางจอ ช่องบนชั้นว่าง · false วางคืนตรงที่ดึงค้าง แล้วเลื่อนเข้าชั้น */
  hold(slot: number, film: Film, on: boolean): void;
  /** กล่องของช่องนี้อยู่ตรงไหน · out ตอนดึงออกมาสุด ไม่ใส่คือตอนนี้ */
  spot(slot: number, out?: boolean): Spot;
  /** กรอบที่กล่องกินบนจอตอนดึงออกมาสุด */
  frame(slot: number): { left: number; top: number; width: number; height: number };
  /** เปลี่ยนสีพลาสติก รหัสใน caseColors.ts */
  tint(id: string): void;
  /** วาดกล่องที่ซ่อนอยู่หนึ่งครั้งตอนเครื่องว่าง ใบแรกที่ชี้จะได้ไม่สะดุด */
  warm(): void;
  /** ชั้นจัดใหม่ เก็บทุกใบทันที รวมใบที่หยิบไปกลางจอ เลขช่องเดิมใช้ไม่ได้แล้ว */
  reset(): void;
  dispose(): void;
};

const HANDS = 3;

/** dx dy ที่มือลากเยื้องไป */
type Hand = { box: DvdBox; slot: number; t: Spring; dx: Spring; dy: Spring; held: boolean };

export async function makePull(shelf: Shelf, width: () => number, still: boolean): Promise<Pull> {
  const boxes = await Promise.all(Array.from({ length: HANDS }, () => makeBox(16)));
  const hands: Hand[] = boxes.map((box) => {
    box.root.visible = false;
    shelf.world.add(box.root);
    return { box, slot: -1, t: new Spring(0, 0, 10), dx: new Spring(0, 0, 26), dy: new Spring(0, 0, 26), held: false };
  });
  // แต่งปกเปล่าให้การ์ดจอเตรียมวิธีระบายสีไว้ก่อน ไม่งั้นใบแรกที่ชี้ช้ากว่าใบอื่นร้อยกว่ามิลลิวินาที (BUGS ข้อ 1390.3)
  const blank = document.createElement("canvas");
  [blank.width, blank.height] = [30, 20];
  boxes.forEach((b) => b.dress(blank, { front: { x: 0.53, w: 0.47 }, spine: { x: 0.47, w: 0.06 } }, "#888"));
  shelf.view.renderer.compile(shelf.view.scene, shelf.view.camera);
  const here = new THREE.Vector3(),
    there = new THREE.Vector3();
  const at = new THREE.Vector3(),
    end = new THREE.Vector3();
  const ease = THREE.MathUtils.smoothstep;

  /** ท่าของกล่องที่ดึงออกมา t ส่วน · เลื่อนตรงออกมาก่อนแล้วค่อยเอียง สันอยู่ที่เดิมใต้เมาส์ */
  function pose(o: THREE.Object3D, slot: number, t: number, h?: Hand) {
    const p = pullPose(t);
    shelf.spot(slot, o.position);
    // กล่องท้ายแถวเอียงแล้วเลยขอบชั้น ขยับเข้ามาให้เห็นปกครบ
    const over = Math.max(0, o.position.x + CASE.w * Math.cos(TILT) - width() - 1);
    o.position.x += p.x - over * ease(t, 0.55, 1);
    o.position.z += p.z;
    o.rotation.y = p.yaw;
    if (!h) return;
    // ยังไม่พ้นกล่องข้าง ๆ ขยับตามมือไม่ได้ พ้นแล้วค่อยตามเต็มที่
    const free = ease(t, 0.85, 1);
    o.position.x += h.dx.x * free;
    o.position.y += h.dy.x * free;
  }
  const tell = () => shelf.take(new Set(hands.filter((h) => h.slot >= 0).map((h) => h.slot)));
  /** ใบนี้ออกไปได้ถึงไหนโดยไม่ทะลุใบที่กำลังกลับ */
  function room(h: Hand): number {
    shelf.spot(h.slot, here);
    return Math.min(
      1,
      ...hands
        .filter((o) => o !== h && o.slot >= 0 && !o.held && !o.t.to)
        .map((o) => {
          shelf.spot(o.slot, there);
          return Math.abs(there.y - here.y) > CASE.h ? 1 : capOf(there.x - here.x, o.t.x);
        }),
    );
  }
  function step(dt: number) {
    let busy = false;
    for (const h of hands) {
      if (h.slot < 0 || h.held) continue;
      const was = h.t.x,
        cap = h.t.to ? room(h) : 1;
      // มีใบรออยู่ ใบที่กลับเร็วขึ้นเท่าตัว ชี้ใบถัดไปแล้วไม่ต้องรอนาน
      const pace = !h.t.to && hands.some((o) => o !== h && o.t.to && !o.held) ? 2 : 1;
      let moving = [h.t, h.dx, h.dy].map((s) => s.step(dt * pace)).includes(true);
      if (h.t.x > cap) {
        h.t.x = Math.max(was, cap);
        h.t.v = 0;
        moving = true;
      }
      busy ||= moving;
      if (!moving && h.t.x === 0) {
        h.slot = -1;
        h.box.root.visible = false;
        tell();
      } else pose(h.box.root, h.slot, h.t.x, h);
    }
    shelf.glide(busy);
    return busy;
  }
  function go() {
    if (still) hands.forEach((h) => [h.t, h.dx, h.dy].forEach((s) => s.jump()));
    shelf.view.run(step);
  }
  /** กล่องจริงของช่องนี้ ใบที่กำลังเลื่อนกลับใช้ต่อได้ ไม่มีก็เอาใบว่างหรือใบที่ใกล้ถึงที่สุด */
  function take(slot: number, film: Film): Hand {
    const same = hands.find((h) => h.slot === slot);
    if (same) return same;
    const h = hands.filter((x) => !x.held).sort((a, b) => a.t.x - b.t.x)[0]!;
    h.slot = slot;
    for (const s of [h.t, h.dx, h.dy]) {
      s.to = 0;
      s.jump();
    }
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
      for (const h of hands) if (h.slot !== slot) h.t.to = h.dx.to = h.dy.to = 0;
      if (slot !== null && film) take(slot, film).t.to = 1;
      go();
    },
    drag(slot, film, by) {
      const h = take(slot, film);
      for (const o of hands) if (o !== h && !o.held) o.t.to = 0;
      h.t.to = by ? 1 : 0;
      h.dx.to = by?.x ?? 0;
      h.dy.to = by?.y ?? 0;
      go();
    },
    hold(slot, film, on) {
      const h = take(slot, film);
      for (const s of [h.dx, h.dy]) {
        s.to = 0;
        s.jump();
      }
      h.held = on;
      h.t.x = 1;
      h.t.to = on ? 1 : 0;
      h.box.root.visible = !on;
      if (!on) pose(h.box.root, slot, 1);
      go();
    },
    spot(slot, out) {
      const h = find(slot);
      pose(ghost, slot, out ? 1 : (h?.t.x ?? 0), out ? undefined : h);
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
    warm() {
      if (hands.some((h) => h.slot >= 0)) return;
      boxes.forEach((b) => (b.root.visible = true));
      shelf.glide(true);
      shelf.view.over?.();
      boxes.forEach((b) => (b.root.visible = false));
      shelf.glide(false);
    },
    reset() {
      for (const h of hands) {
        h.held = false;
        h.slot = -1;
        for (const s of [h.t, h.dx, h.dy]) {
          s.to = 0;
          s.jump();
        }
        h.box.root.visible = false;
      }
      tell();
    },
    dispose: () => boxes.forEach((b) => b.dispose()),
  };
}
