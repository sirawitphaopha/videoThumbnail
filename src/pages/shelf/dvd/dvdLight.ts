/* ตัววาดกับแสงที่กล่องและชั้นใช้ร่วมกัน (BUGS ข้อ 1382)
   วาดเฉพาะตอนมีอะไรเปลี่ยน ของที่นิ่งอยู่ไม่กินการ์ดจอ ไม่แย่งกับหน้าดูหนังและคิว AI */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type View = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  /** ขอวาดหนึ่งเฟรม · เรียกซ้ำก่อนถึงเฟรมถัดไปวาดครั้งเดียว */
  draw(): void;
  /** จำนวนเฟรมที่วาดไปแล้ว ให้ตัวตรวจดูว่านิ่งจริง */
  frames(): number;
  /** ให้ฟังก์ชันนี้ทำงานทุกเฟรมจนคืน false */
  run(step: (dt: number) => boolean): void;
  dispose(): void;
};

/** ผืนวาดเต็มกล่อง el · fit เรียกทุกครั้งที่กล่องเปลี่ยนขนาด */
export function makeView(el: HTMLElement, fov: number, fit: (v: View) => void): View {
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
  const steps = new Set<(dt: number) => boolean>();
  let raf = 0,
    count = 0,
    last = 0;
  const tick = (now: number) => {
    // แท็บที่เพิ่งกลับมาอยู่บนจอ เวลาข้ามไปนาน ท่าทางไม่กระโดด
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    raf = 0;
    for (const s of steps) if (!s(dt)) steps.delete(s);
    renderer.render(scene, camera);
    count++;
    last = steps.size ? now : 0;
    if (steps.size) raf = requestAnimationFrame(tick);
  };
  const v: View = {
    scene,
    camera,
    renderer,
    draw: () => {
      raf ||= requestAnimationFrame(tick);
    },
    frames: () => count,
    run: (step) => {
      steps.add(step);
      v.draw();
    },
    dispose: () => {
      cancelAnimationFrame(raf);
      steps.clear();
      ro.disconnect();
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
    renderer.render(scene, camera);
    count++;
  };
  const ro = new ResizeObserver(size);
  ro.observe(el);
  return v;
}

/** ไฟหลักจากซ้ายบน มีเงา กับไฟเติมจากขวา · span คือครึ่งความกว้างของสิ่งที่ต้องมีเงา
    ความแรงตั้งให้สีบนกล่องออกมาใกล้สีในรูปปก ไม่ซีดไม่มืด (วัดใน check-dvd-box.mjs) */
export function addLights(scene: THREE.Scene, span: number, strength = 1) {
  scene.environmentIntensity = 0.42 * strength;
  const key = new THREE.DirectionalLight(0xfff4ea, 1.9 * strength);
  key.position.set(-span * 0.7, span * 1.1, span * 1.7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.05;
  const c = key.shadow.camera;
  c.left = c.bottom = -span;
  c.right = c.top = span;
  c.near = 1;
  c.far = span * 5;
  const fill = new THREE.DirectionalLight(0xe6ecff, 0.45 * strength);
  fill.position.set(span, span * 0.2, span);
  scene.add(key, key.target, fill);
  return key;
}
