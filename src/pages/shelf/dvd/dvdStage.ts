/* เวทีของกล่องหนึ่งใบ ลากหมุน ซูม เปิดฝา กดแผ่นแล้วเล่น (BUGS ข้อ 1382)
   ทุกท่าไล่เข้าหาค่าปลายทางแบบสปริง กดซ้ำระหว่างขยับเปลี่ยนใจได้ทันที ไม่ต้องรอท่าเดิมจบ */
import * as THREE from "three";
import { makeBox, SPREAD } from "./dvdBox";
import { addLights, makeView } from "./dvdLight";
import { CASE, type Jacket } from "./dvdModel";

export type Face = "front" | "spine" | "back";
export type Film = { img: HTMLImageElement | HTMLCanvasElement | ImageBitmap; jacket: Jacket; fill: string };
export type Stage = {
  show(f: Film): void;
  face(f: Face): void;
  /** เปลี่ยนสีพลาสติก รหัสใน caseColors.ts */
  tint(id: string): void;
  open(on: boolean): void;
  isOpen(): boolean;
  /** ค้างฝาไว้ที่ตำแหน่งนี้ 0 ปิด 1 กางสุด ใช้ค่อย ๆ เปิดดูกลไก */
  lidAt(t: number): void;
  /** แผ่นลอยขึ้นมาหมุน แล้วเรียก onPlay · ฝาปิดอยู่เปิดให้ก่อน */
  play(): void;
  zoom(by: number): void;
  /** กันที่ด้านขวากับด้านล่างของกรอบไว้ให้ของอย่างอื่น กล่องอยู่กลางส่วนที่เหลือ หน่วยเป็นจุด */
  room(right: number, bottom: number): void;
  /** กล่องลอยมาจากตรงนี้ของหน้าจอ · swap ใส่เมื่อสวนกับอีกใบ */
  enter(from: Spot, swap?: Swap): void;
  /** ปิดฝาแล้วลอยกลับไปตรงนั้น ถึงแล้วเรียก done */
  leave(to: Spot, done: () => void, swap?: Swap): void;
  /** ค่าที่ตัวตรวจอ่าน */
  peek(): { yaw: number; pitch: number; open: number; lift: number; zoom: number; fly: number; frames: number };
  dispose(): void;
};
/** กล่องอยู่ตรงไหนบนจอ กลางกล่องกับความสูงเป็นจุดของหน้าจอ yaw คือมุมที่หันอยู่ */
export type Spot = { x: number; y: number; h: number; yaw: number };
/** สองใบสวนกันบนเส้นเดียว แหวกออกคนละข้างแล้วค่อยสลับว่าใครอยู่หน้า ไม่งั้นเห็นเป็นกล่องทะลุกัน (BUGS ข้อ 1403.1)
    side ข้างที่หลบ · half เรียกครั้งเดียวตอนขาเข้าถึงกลางทาง สองใบห่างกันสุดตอนนั้น · go เรียกตอนขากลับเริ่มลอย ฝาปิดแล้ว */
export type Swap = { side: -1 | 1; half?: () => void; go?: () => void };
/** หลบข้างสุดกี่เซนติเมตร */
const ASIDE = CASE.w * 0.58;
type Opts = {
  onPlay?: () => void;
  onOpen?: (on: boolean) => void;
  /** กดที่ว่างรอบกล่อง */
  onBlank?: () => void;
  canPlay?: () => boolean;
  still?: boolean;
  color?: string;
};

const FACE: Record<Face, number> = { front: 0.42, spine: 1.32, back: Math.PI - 0.42 };
const ZOOM = [0.8, 2.6] as const;
/** ฝาแง้มได้แค่นี้ตอนเขี้ยวยังเกี่ยว กับเวลาที่ฝืนก่อนหลุดเป็นวินาที */
const LATCHED = 0.07;
const HOLD = 0.14;
const TURN = Math.PI * 2;
/** หมุนจากมุมเดิมไปมุมใหม่ทางที่สั้นที่สุด */
export const nearest = (from: number, to: number) => to + Math.round((from - to) / TURN) * TURN;

/** ค่าหนึ่งตัวที่วิ่งเข้าหาปลายทาง · speed สูงถึงเร็ว */
export class Spring {
  v = 0;
  constructor(
    public x: number,
    public to = x,
    public speed = 9,
  ) {}
  step(dt: number) {
    // สปริงหน่วงพอดี ไม่เด้งเลยปลายทาง
    const k = this.speed,
      d = this.x - this.to,
      e = Math.exp(-k * dt),
      t = (this.v + k * d) * dt;
    this.v = (this.v - k * t) * e;
    this.x = this.to + (d + t) * e;
    if (Math.abs(this.x - this.to) + Math.abs(this.v) > 0.0006) return true;
    this.x = this.to;
    this.v = 0;
    return false;
  }
  jump() {
    this.x = this.to;
    this.v = 0;
  }
}

export async function makeStage(el: HTMLElement, opts: Opts = {}): Promise<Stage> {
  const box = await makeBox(16, opts.color);
  const still = opts.still ?? matchMedia("(prefers-reduced-motion: reduce)").matches;
  const yaw = new Spring(FACE.front, FACE.front, 8),
    pitch = new Spring(0.1, 0.1, 8),
    lid = new Spring(0, 0, 6),
    lift = new Spring(0, 0, 7),
    zoom = new Spring(1, 1, 10),
    fly = new Spring(1, 1, 7.5),
    padX = new Spring(0, 0, 9),
    padY = new Spring(0, 0, 9),
    all = [yaw, pitch, lid, lift, zoom, fly, padX, padY];
  /** ที่ที่กล่องลอยมาจากหรือกำลังกลับไป · home มีเฉพาะตอนกำลังกลับ */
  let spot: Spot | null = null,
    home: (() => void) | null = null,
    swap: Swap | null = null;
  let turn = 0,
    spin = 0,
    playing = 0,
    strain = 0,
    opened = false,
    held = false;
  // ผืนวาดสร้างหลังค่าท่าทางครบ ตัววัดขนาดกล่องเรียก aim ทันทีที่กล่องขึ้นจอ
  const view = makeView(el, 26, () => aim());
  const { scene, camera, renderer } = view;
  // ตัวหมุนอยู่นอก ตัวเลื่อนอยู่ใน เปิดฝาแล้วกล่องเลื่อนขวาให้สองฝั่งอยู่กลางจอ
  const pivot = new THREE.Group();
  pivot.add(box.root);
  scene.add(pivot);
  addLights(scene, 34);
  // เงาบนพื้นใต้กล่อง
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.ShadowMaterial({ opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -CASE.h / 2 - 1.2;
  floor.receiveShadow = true;
  scene.add(floor);

  function aim() {
    const t = lid.x,
      tall = CASE.h * 1.3,
      wide = CASE.w * (1.5 + t * 0.95),
      half = Math.tan((camera.fov * Math.PI) / 360),
      w = el.clientWidth || 1,
      h = el.clientHeight || 1,
      far = Math.max(tall / 2 / half / (1 - padY.x / h), wide / 2 / half / camera.aspect / (1 - padX.x / w)) / zoom.x;
    camera.position.set(0, far * 0.1, far);
    camera.lookAt(0, -0.5, 0);
    // เลื่อนภาพทั้งผืนแทนการย้ายกล่อง กล่องหมุนรอบตัวเองเหมือนเดิม
    camera.setViewOffset(w, h, padX.x / 2, padY.x / 2, w, h);
  }
  const start = new THREE.Vector3(),
    level = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  /** ระหว่างลอย กล่องอยู่ระหว่างจุดบนชั้นกับกลางจอ ขนาดเท่าที่เห็นบนชั้นไล่ไปเป็นขนาดเต็ม */
  function float() {
    const e = fly.x;
    floor.material.opacity = 0.2 * Math.max(0, e);
    if (!spot || e === 1) {
      pivot.position.set(0, 0, 0);
      pivot.scale.setScalar(1);
      return;
    }
    camera.updateMatrixWorld();
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(at.set(((spot.x - r.left) / r.width) * 2 - 1, 1 - ((spot.y - r.top) / r.height) * 2), camera);
    ray.ray.intersectPlane(level, start);
    const deep = camera.position.distanceTo(start),
      size = (spot.h * 2 * deep * Math.tan((camera.fov * Math.PI) / 360)) / r.height / CASE.h;
    pivot.position.copy(start).multiplyScalar(1 - e);
    if (swap) pivot.position.x += swap.side * ASIDE * Math.sin(Math.PI * Math.min(1, Math.max(0, e)));
    pivot.scale.setScalar(size + (1 - size) * e);
  }
  function pose() {
    pivot.rotation.set(pitch.x * Math.min(1, fly.x), yaw.x, 0);
    box.root.position.x = SPREAD * lid.x;
    box.setOpen(lid.x);
    box.setDisc(lift.x, turn);
    aim();
    float();
  }
  function step(dt: number) {
    let busy = held;
    // เขี้ยวล็อกยังเกี่ยวอยู่ ฝาแง้มได้นิดเดียว พอหลุดแล้วดีดออก
    if (strain > 0) {
      strain -= dt;
      lid.to = LATCHED;
      if (strain <= 0) {
        lid.to = 1;
        lid.v = 2.6;
        pitch.v -= 0.5;
      }
      busy = true;
    }
    // ฝาเกือบปิดแล้วค่อยลอยกลับ กล่องที่อ้าอยู่จะไม่ชนชั้น
    if (home && spot && lid.x < 0.3) {
      yaw.to = nearest(yaw.x, spot.yaw);
      fly.to = 0;
      tell("go");
    }
    for (const s of all) busy = s.step(dt) || busy;
    if (!home && fly.x >= 0.5) tell("half");
    if (home && fly.x < 0.012) {
      arrive();
      return false;
    }
    // แผ่นหมุนเร็วขึ้นเรื่อย ๆ ตอนกำลังจะเล่น แล้วผ่อนลงตอนกลับเข้ากล่อง
    spin += ((playing ? 26 : 0) - spin) * Math.min(1, dt * 3.2);
    turn += spin * dt;
    if (playing) {
      busy = true;
      // ฝายังไม่พ้นทาง แผ่นรอก่อน ไม่งั้นทะลุฝา
      if (lid.x > 0.6) lift.to = 1;
      playing -= dt;
      if (playing <= 0) finish();
    } else if (spin > 0.05) busy = true;
    pose();
    return busy;
  }
  function tell(k: "go" | "half") {
    const f = swap?.[k];
    if (swap) swap[k] = undefined;
    f?.();
  }
  function arrive() {
    const done = home;
    home = null;
    done?.();
  }
  function go() {
    if (still) {
      tell(home ? "go" : "half");
      if (home) {
        fly.to = 0;
        arrive();
      }
      all.forEach((s) => s.jump());
      pose();
      view.draw();
    } else view.run(step);
  }
  function finish() {
    playing = 0;
    lift.to = 0;
    opts.onPlay?.();
  }

  const stage: Stage = {
    show(f) {
      box.dress(f.img, f.jacket, f.fill);
      view.draw();
    },
    tint(id) {
      box.tint(id);
      view.draw();
    },
    face(f) {
      if (opened) stage.open(false);
      yaw.to = nearest(yaw.x, FACE[f]);
      pitch.to = 0.1;
      go();
    },
    open(on) {
      // เปิดจากที่ปิดสนิทต้องงัดเขี้ยวก่อน · เปลี่ยนใจกลางทางไม่ต้อง
      strain = on && !still && lid.x < 0.02 ? HOLD : 0;
      lid.to = on ? 1 : 0;
      yaw.to = nearest(yaw.x, on ? 0 : FACE.front);
      pitch.to = on ? 0.16 : 0.1;
      opened = on;
      if (!on) playing = lift.to = 0;
      opts.onOpen?.(on);
      go();
    },
    isOpen: () => opened,
    lidAt(t) {
      strain = 0;
      opened = t > 0.5;
      lid.to = t;
      yaw.to = nearest(yaw.x, FACE.front * (1 - t));
      pitch.to = 0.1 + 0.06 * t;
      go();
    },
    play() {
      if (!(opts.canPlay?.() ?? true)) return;
      // กดซ้ำระหว่างแผ่นหมุน ไม่ต้องรอดูจนจบ
      if (still || playing) return finish();
      const wait = lid.x > 0.6 ? 0 : 0.7;
      if (!opened) stage.open(true);
      playing = 1.25 + wait;
      go();
    },
    zoom(by) {
      zoom.to = Math.min(ZOOM[1], Math.max(ZOOM[0], zoom.to * by));
      go();
    },
    room(right, bottom) {
      if (padX.to === right && padY.to === bottom) return;
      [padX.to, padY.to] = [right, bottom];
      // กล่องยังไม่ขึ้นจอ ไม่ต้องไล่จากที่เดิม
      if (!spot) {
        padX.jump();
        padY.jump();
      }
      go();
    },
    enter(from, by) {
      swap = by ? { ...by } : null;
      fly.speed = 7.5;
      spot = from;
      home = null;
      opened = false;
      strain = playing = spin = turn = 0;
      for (const [s, x, to] of [
        [lid, 0, 0],
        [lift, 0, 0],
        [zoom, 1, 1],
        [pitch, 0.1, 0.1],
        [yaw, from.yaw, FACE.front],
        [fly, 0, 1],
      ] as const) {
        s.x = x;
        s.to = to;
        s.v = 0;
      }
      opts.onOpen?.(false);
      // ภาพแรกต้องขึ้นเฟรมเดียวกับที่ช่องบนชั้นว่าง
      pose();
      go();
    },
    leave(to, done, by) {
      swap = by ? { ...by } : null;
      // เปลี่ยนเรื่อง ใบเก่ากลับเร็วกว่า ไม่ค้างอยู่ข้างใบใหม่
      fly.speed = by ? 11 : 7.5;
      if (opened) stage.open(false);
      spot = to;
      home = done;
      strain = playing = lift.to = 0;
      zoom.to = 1;
      go();
    },
    peek: () => ({
      yaw: yaw.x,
      pitch: pitch.x,
      open: lid.x,
      lift: lift.x,
      zoom: zoom.x,
      fly: fly.x,
      frames: view.frames(),
    }),
    dispose() {
      off.abort();
      // ปิดผืนวาดก่อน ของทุกชิ้นยังอยู่ในฉากให้บอกลืมตัววาดได้ครบ
      view.dispose();
      box.dispose();
    },
  };

  /* ---------- เมาส์ ---------- */
  const cv = renderer.domElement,
    off = new AbortController(),
    on = { signal: off.signal };
  const ray = new THREE.Raycaster(),
    at = new THREE.Vector2();
  const under = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    ray.setFromCamera(
      at.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
      camera,
    );
    return box.hit(ray);
  };
  let moved = 0,
    px = 0,
    py = 0;
  cv.style.touchAction = "none";
  cv.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button || home) return;
      cv.setPointerCapture(e.pointerId);
      held = true;
      moved = 0;
      px = e.clientX;
      py = e.clientY;
    },
    on,
  );
  cv.addEventListener(
    "pointermove",
    (e) => {
      if (!held) {
        const h = under(e);
        cv.style.cursor = h === "disc" ? "pointer" : h ? "grab" : "";
        return;
      }
      const dx = e.clientX - px,
        dy = e.clientY - py;
      px = e.clientX;
      py = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved < 5) return;
      cv.style.cursor = "grabbing";
      yaw.to += dx * 0.0095;
      pitch.to = Math.min(1.2, Math.max(-1.2, pitch.to + dy * 0.0075));
      go();
    },
    on,
  );
  const release = (e: PointerEvent) => {
    if (!held) return;
    held = false;
    cv.style.cursor = "";
    if (moved >= 5 || e.type === "pointercancel" || home) return;
    // กดระหว่างกล่องกำลังลอยมา ไปถึงกลางจอเลย
    if (fly.x < 0.96) {
      for (const s of [fly, yaw]) s.jump();
      return go();
    }
    const h = under(e);
    if (h === "disc") stage.play();
    else if (h) stage.open(!opened);
    else opts.onBlank?.();
  };
  cv.addEventListener("pointerup", release, on);
  cv.addEventListener("pointercancel", release, on);
  cv.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      stage.zoom(Math.exp(-e.deltaY * 0.0012));
    },
    { ...on, passive: false },
  );
  pose();
  view.draw();
  return stage;
}
