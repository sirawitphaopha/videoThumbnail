/* ตัววาดกับแสงที่กล่องและชั้นใช้ร่วมกัน (BUGS ข้อ 1382)
   วาดเฉพาะตอนมีอะไรเปลี่ยน ของที่นิ่งอยู่ไม่กินการ์ดจอ ไม่แย่งกับหน้าดูหนังและคิว AI */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type View = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  /** วิธีวาดแทนการวาดทั้งฉาก ใช้ตอนของส่วนใหญ่นิ่ง (shelfStill.ts) */
  over: (() => void) | null;
  /** ขอวาดหนึ่งเฟรม · เรียกซ้ำก่อนถึงเฟรมถัดไปวาดครั้งเดียว */
  draw(): void;
  /** จำนวนเฟรมที่วาดไปแล้ว ให้ตัวตรวจดูว่านิ่งจริง */
  frames(): number;
  /** ให้ฟังก์ชันนี้ทำงานทุกเฟรมจนคืน false */
  run(step: (dt: number) => boolean): void;
  dispose(): void;
};

/** ตัวคุมเฟรม เรียก render เฉพาะตอนมีคนขอหรือมีท่าทางค้างอยู่ จองได้เฟรมละครั้ง */
export function frameLoop(render: () => void) {
  const steps = new Set<(dt: number) => boolean>();
  let raf = 0,
    last = 0;
  const draw = () => {
    raf ||= requestAnimationFrame(tick);
  };
  const tick = (now: number) => {
    // แท็บที่เพิ่งกลับมาอยู่บนจอ เวลาข้ามไปนาน ท่าทางไม่กระโดด
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    raf = 0;
    for (const s of steps) if (!s(dt)) steps.delete(s);
    render();
    last = steps.size ? now : 0;
    // ท่าทางที่เพิ่งทำอาจขอวาดเฟรมหน้าไว้แล้ว จองซ้ำแล้วเฟรมแตกเป็นสองเท่าไปเรื่อย ๆ จนจอค้าง (BUGS ข้อ 1385.2)
    if (steps.size) draw();
  };
  return {
    draw,
    run(step: (dt: number) => boolean) {
      steps.add(step);
      draw();
    },
    stop() {
      cancelAnimationFrame(raf);
      steps.clear();
    },
  };
}

/** ให้ของทุกชิ้นในฉากลืมตัววาดที่กำลังปิด · โมเดลกับลายที่ใช้ร่วมกันอยู่ยาวกว่าตัววาด
    ไม่บอกแล้วมันจำตัววาดเก่าไว้ทุกตัว หน่วยความจำโตทุกครั้งที่เปิดชั้น (BUGS ข้อ 1390.3) ตัววาดอื่นที่ยังใช้อยู่ส่งของเข้าการ์ดจอใหม่เอง */
export function forget(scene: THREE.Object3D) {
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    (o.geometry as THREE.BufferGeometry).dispose();
    for (const m of [o.material].flat() as THREE.Material[]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}

/** ผืนวาดเต็มกล่อง el · fit เรียกทุกครั้งที่กล่องเปลี่ยนขนาด
    still ภาพนิ่งสำหรับบันทึกเป็นไฟล์ คนเรียกตั้งขนาดผืนเอง ผืนไม่ตามขนาดกล่อง (shelfShot.ts) */
export function makeView(el: HTMLElement, fov: number, fit: (v: View) => void, still = false): View {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(fov, 1, 1, 2000);
  const pmrem = new THREE.PMREMGenerator(renderer),
    env = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  pmrem.dispose();
  scene.environment = env;
  let count = 0;
  const paint = () => {
      if (v.over) v.over();
      else renderer.render(scene, camera);
      count++;
    },
    loop = frameLoop(paint);
  const v: View = {
    scene,
    camera,
    renderer,
    over: null,
    draw: loop.draw,
    frames: () => count,
    run: loop.run,
    dispose: () => {
      loop.stop();
      ro.disconnect();
      forget(scene);
      env.dispose();
      renderer.dispose();
      // คืนช่องของการ์ดจอทันที เปิดปิดหลายรอบแล้วเบราว์เซอร์ไม่ตัดผืนเก่าทิ้งเอง
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
  const size = () => {
    const w = el.clientWidth,
      h = el.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    fit(v);
    camera.updateProjectionMatrix();
    // วาดเลย ไม่รอเฟรมหน้า ไม่งั้นผืนว่างแวบหนึ่งตอนลากขอบหน้าต่าง
    paint();
  };
  const ro = new ResizeObserver(size);
  if (!still) ro.observe(el);
  return v;
}

export type Lights = {
  /** ย้ายไฟไปส่องของที่อยู่รอบจุดนี้ · span คือครึ่งความกว้างของสิ่งที่ต้องมีเงา */
  over(x: number, y: number, span: number): void;
  /** ความแรงของไฟทุกดวง 1 คือปกติ */
  power(k: number): void;
};
/** ไฟหลักจากซ้ายบน มีเงา กับไฟเติมจากขวา
    ความแรงตั้งให้สีบนกล่องออกมาใกล้สีในรูปปก ไม่ซีดไม่มืด (วัดใน check-dvd-box.mjs)
    fine เงาละเอียดสุด ใช้ตอนบันทึกเป็นรูป กินแรมการ์ดจอสี่เท่า */
export function addLights(scene: THREE.Scene, span: number, strength = 1, fine = false): Lights {
  const key = new THREE.DirectionalLight(0xfff4ea);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(fine ? 4096 : 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.05;
  const fill = new THREE.DirectionalLight(0xe6ecff);
  const power = (k: number) => {
    scene.environmentIntensity = 0.42 * k;
    key.intensity = 1.9 * k;
    fill.intensity = 0.45 * k;
  };
  power(strength);
  fill.position.set(1, 0.2, 1);
  scene.add(key, key.target, fill);
  const over = (x: number, y: number, wide: number) => {
    key.position.set(x - wide * 0.7, y + wide * 1.1, wide * 1.7);
    key.target.position.set(x, y, 0);
    const c = key.shadow.camera;
    c.left = c.bottom = -wide;
    c.right = c.top = wide;
    c.near = 1;
    c.far = wide * 5;
    c.updateProjectionMatrix();
    // ทั้งชั้นใช้แผนที่เงาขนาดเดียวกับกล่องใบเดียว หนึ่งจุดจึงกว้างกว่า ต้องเผื่อผิวมากขึ้น ไม่งั้นเป็นลายตาข่ายบนสัน (BUGS ข้อ 1428.6)
    const far = wide > 60 && !fine;
    key.shadow.normalBias = far ? 0.12 : 0.05;
    key.shadow.radius = far ? 2.5 : 5;
  };
  over(0, 0, span);
  return { over, power };
}
