/* ผู้หญิงของหน้าแดชบอร์ดนักแสดง (BUGS ข้อ 944.10 ข้อ 1328)
   โมเดล Woman Dress 2 โดย Ali Şahan Yalçın สิทธิ์ CC BY 4.0 เตรียมไฟล์ด้วย scripts/blender/prepare_woman.py
   นักแสดงแต่ละคนใช้โมเดลเดียวกัน ยืดตามส่วนสูง แล้วยืดหดแนวนอนเป็นช่วงรอบอก เอว สะโพก ตามตัวเลขของคนนั้น */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { DashActress } from "../../lib/actressStats";

const BASE = "/models/woman/";
const GIRTHS = ["bust", "waist", "hip"] as const;
type Girths = Record<(typeof GIRTHS)[number], number>;

/** รอบที่วัดได้จริงของโมเดล กับความสูงของแต่ละรอบเป็นสัดส่วนของส่วนสูง (woman.json) */
export type Meta = { got: Girths & { height: number }; levels: Girths };
export type Src = { parts: THREE.Mesh[]; meta: Meta };

/** ความกว้างของช่วงที่ยืดหดรอบแต่ละระดับ เป็นเซนติเมตร */
const SPREAD: Girths = { bust: 9, waist: 7, hip: 10 };

let loading: Promise<Src> | null = null;

/** โหลดโมเดลครั้งเดียว ใช้ซ้ำทุกคน */
export function loadForm(): Promise<Src> {
  loading ??= (async () => {
    const [meta, gltf] = await Promise.all([
      fetch(BASE + "woman.json").then((r) => r.json() as Promise<Meta>),
      new GLTFLoader().loadAsync(BASE + "woman.glb"),
    ]);
    const parts: THREE.Mesh[] = [];
    gltf.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      // ไฟของฉากแรงกว่าที่โมเดลเผื่อไว้ ผิวกับผมหรี่ลงให้เห็นสีจริง
      if (/^(skin|hair)/.test(o.name)) (o.material as THREE.MeshStandardMaterial).color.multiplyScalar(0.62);
      parts.push(o);
    });
    return { parts, meta };
  })();
  return loading;
}

const bell = (y: number, at: number, w: number) => Math.exp(-(((y - at) / w) ** 2));
/** ยืดหดเฉพาะลำตัว แขนที่ห้อยข้างตัวไม่ขยับ ค่อย ๆ หมดแรงจาก 13 ถึง 21 cm จากแกนกลาง */
const torsoOnly = (x: number) => {
  const t = Math.min(1, Math.max(0, (Math.abs(x) - 13) / 8));
  return 1 - t * t * (3 - 2 * t);
};

/** สำเนาของชิ้นหนึ่งที่ยืดหดตามสัดส่วนของคนนั้น ทุกชิ้นใช้สูตรเดียวกัน รอยต่อจึงยังชนกันพอดี */
export function shaped(src: THREE.BufferGeometry, a: DashActress, { got, levels }: Meta): THREE.BufferGeometry {
  const geo = src.clone();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const k = (a.height || got.height) / got.height;
  const grow = GIRTHS.map((key) => ({
    by: a[key] ? a[key] / (got[key] * k) - 1 : 0,
    at: levels[key] * got.height,
    wide: SPREAD[key],
  }));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const s = 1 + grow.reduce((sum, g) => sum + g.by * bell(y, g.at, g.wide), 0) * torsoOnly(x);
    pos.setXYZ(i, x * s * k, y * k, pos.getZ(i) * s * k);
  }
  return geo;
}

/** หุ่นของนักแสดงหนึ่งคน fabric คือสีเสื้อ */
export function formFor(a: DashActress, { parts, meta }: Src, fabric: THREE.Color): THREE.Group {
  const k = (a.height || meta.got.height) / meta.got.height;
  const cloth = new THREE.MeshPhysicalMaterial({
    color: fabric,
    roughness: 0.85,
    sheen: 0.4,
    sheenRoughness: 0.7,
    side: THREE.DoubleSide,
  });
  const g = new THREE.Group();
  for (const part of parts) {
    const mesh = new THREE.Mesh(shaped(part.geometry, a, meta), part.name === "top" ? cloth : part.material);
    mesh.name = part.name;
    g.add(mesh);
  }
  const wood = new THREE.MeshStandardMaterial({ color: "#5b3a29", roughness: 0.45, metalness: 0.05 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(24 * k, 25 * k, 1.6, 64), wood);
  plate.position.y = -0.8;
  g.add(plate);
  return g;
}

/** ครึ่งกว้างกับครึ่งลึกของวงรีที่มีเส้นรอบวงเท่ารอบที่วัด กว้างต่อลึก 1.35 */
function ellipse(c: number): [number, number] {
  const ratio = 1.35;
  const a = c / (Math.PI * 2) / Math.sqrt((1 + 1 / (ratio * ratio)) / 2);
  return [a, a / ratio];
}

/** ขนาดวงวัดที่ระดับหนึ่ง ขนาดคิดจากรอบที่วัดจริง แต่ไม่เล็กกว่าผ้า วงจะได้ไม่จมในกระโปรง จุดกลางหน้าหลังวัดจากเสื้อหรือกระโปรง */
export function ringAt(fig: THREE.Group, y: number, cm: number): { rx: number; rz: number; cz: number } {
  let half = 0;
  let zMin = Infinity;
  let zMax = -Infinity;
  const torso = fig.getObjectByName(y > 90 ? "top" : "skirt");
  if (torso instanceof THREE.Mesh) {
    const pos = (torso.geometry as THREE.BufferGeometry).attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getY(i) - y) > 1.5) continue;
      half = Math.max(half, Math.abs(pos.getX(i)));
      zMin = Math.min(zMin, pos.getZ(i));
      zMax = Math.max(zMax, pos.getZ(i));
    }
  }
  const [rx, rz] = ellipse(cm);
  return {
    rx: Math.max(rx, half - 1.5),
    rz: Math.max(rz, (zMax - zMin) / 2 - 1.5),
    cz: Number.isFinite(zMin) ? (zMax + zMin) / 2 : 0,
  };
}
