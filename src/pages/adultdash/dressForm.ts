/* หุ่นลองเสื้อของหน้าแดชบอร์ดนักแสดง (BUGS ข้อ 944.10 พี่กัน "ไปหาหุ่นลองเสื้อมาแทน" "ขอขากับมือด้วยสิ แต่ไม่ต้องมีหัว")
   ตัดจากรูปร่าง MakeHuman 1.3.0 (CC0) ด้วย scripts/make-dress-form.mjs มีสองแบบตาม dress-form.json
   แบบเต็มตัว ตัดหัวที่กลางคอ ฝาไม้ที่คอ ยืนบนแผ่นฐาน · แบบลำตัว สะโพกถึงคอ ฝาไม้ที่คอ ไหล่ ฐาน บนเสาขาสามขา
   นักแสดงแต่ละคนใช้ลำตัวเดียวกัน ยืดตามส่วนสูง แล้วยืดหดแนวนอนเป็นช่วงรอบอก เอว สะโพก ตามตัวเลขของคนนั้น */
import * as THREE from "three";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { DashActress } from "../../lib/actressStats";

const BASE = "/models/dress-form/";

/** สัดส่วนที่วัดได้จริงของลำตัวต้นแบบ กับระดับที่ตัด (dress-form.json) */
type Meta = {
  got: { height: number; bust: number; waist: number; hip: number };
  cut: { bottom: number; top: number; shoulderFrom: number; shoulderX: number };
  /** torso ลำตัวบนขาตั้ง · full หุ่นโชว์เต็มตัวไม่มีหัว */
  mode?: "torso" | "full";
};
type Src = { torso: THREE.BufferGeometry; meta: Meta };

/** ความสูงของแต่ละรอบเป็นสัดส่วนของส่วนสูง */
export const LEVELS = { bust: 0.715, waist: 0.62, hip: 0.515 };
/** ความกว้างของช่วงที่ยืดหดรอบแต่ละระดับ เป็นเซนติเมตร */
const SPREAD = { bust: 7, waist: 6, hip: 8 };

let loading: Promise<Src> | null = null;

/** โหลดลำตัวครั้งเดียว ใช้ซ้ำทุกหุ่น */
export function loadForm(): Promise<Src> {
  loading ??= (async () => {
    const meta = (await (await fetch(BASE + "dress-form.json")).json()) as Meta;
    const obj = await new OBJLoader().loadAsync(BASE + "dress-form.obj");
    let torso: THREE.BufferGeometry | null = null;
    obj.traverse((o) => {
      if (o instanceof THREE.Mesh && !torso) torso = o.geometry as THREE.BufferGeometry;
    });
    if (!torso) throw new Error("ไฟล์หุ่นลองเสื้อไม่มีลำตัว");
    // รวมจุดที่ซ้อนกัน ผิวคิดแสงแบบเนียน ไม่เป็นเหลี่ยมทีละหน้า
    const merged = mergeVertices((torso as THREE.BufferGeometry).deleteAttribute("normal"), 1e-3);
    return { torso: merged, meta };
  })();
  return loading;
}

const bell = (y: number, at: number, w: number) => Math.exp(-(((y - at) / w) ** 2));
/** ยืดหดเฉพาะลำตัว แขนที่ห้อยข้างตัวไม่ขยับ ค่อย ๆ หมดแรงจาก 13 ถึง 19 cm จากแกนกลาง */
const torsoOnly = (x: number) => {
  const t = Math.min(1, Math.max(0, (Math.abs(x) - 13) / 6));
  return 1 - t * t * (3 - 2 * t);
};

/** จุดกลางกับรัศมีของขอบเปิดที่ระดับหนึ่ง เลือกจุดด้วยเงื่อนไข */
function rim(pos: THREE.BufferAttribute, pick: (x: number, y: number, z: number) => boolean) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
    if (pick(v.x, v.y, v.z)) pts.push(v);
  }
  const c = pts.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(Math.max(pts.length, 1));
  let rx = 0;
  let ry = 0;
  let rz = 0;
  for (const p of pts) {
    rx = Math.max(rx, Math.abs(p.x - c.x));
    ry = Math.max(ry, Math.abs(p.y - c.y));
    rz = Math.max(rz, Math.abs(p.z - c.z));
  }
  return { c, rx, ry, rz };
}

/** หุ่นลองเสื้อของนักแสดงหนึ่งคน */
export function formFor(a: DashActress, src: Src, fabric: THREE.Color): THREE.Group {
  const { meta } = src;
  const base = meta.got;
  const k = (a.height || base.height) / base.height;
  const ratio = {
    bust: (a.bust || base.bust) / base.bust,
    waist: (a.waist || base.waist) / base.waist,
    hip: (a.hip || base.hip) / base.hip,
  };
  const geo = src.torso.clone();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    let s = 0;
    for (const key of ["bust", "waist", "hip"] as const) {
      s += (ratio[key] - 1) * bell(y, LEVELS[key] * base.height, SPREAD[key]);
    }
    s = 1 + s * torsoOnly(pos.getX(i));
    pos.setXYZ(i, pos.getX(i) * s * k, y * k, pos.getZ(i) * s * k);
  }
  const cut = {
    bottom: meta.cut.bottom * k,
    top: meta.cut.top * k,
    from: meta.cut.shoulderFrom * k,
    x: meta.cut.shoulderX * k,
  };
  const full = meta.mode === "full";
  // ขอบตัดเป็นรอยหยักตามหน้าของรูปร่าง กดจุดที่เลยแนวลงบนระนาบ ขอบคอ (กับขอบล่างและไหล่ของแบบลำตัว) เรียบตรงแบบหุ่นจริง
  const flat = { bottom: full ? -Infinity : cut.bottom + 2.5 * k, top: cut.top - 1 * k, x: cut.x - 0.6 * k };
  for (let i = 0; i < pos.count; i++) {
    const y = Math.min(Math.max(pos.getY(i), flat.bottom), flat.top);
    const x = pos.getX(i);
    pos.setXYZ(i, !full && y > cut.from ? Math.sign(x) * Math.min(Math.abs(x), flat.x) : x, y, pos.getZ(i));
  }
  geo.computeVertexNormals();
  cut.bottom = flat.bottom;
  cut.top = flat.top;
  cut.x = flat.x;
  const g = new THREE.Group();
  const linen = new THREE.MeshPhysicalMaterial({
    color: fabric,
    roughness: 0.92,
    sheen: 0.6,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color("#fff6ea"),
    side: THREE.DoubleSide,
  });
  const torso = new THREE.Mesh(geo, linen);
  torso.name = "torso";
  g.add(torso);
  const wood = new THREE.MeshStandardMaterial({ color: "#5b3a29", roughness: 0.45, metalness: 0.05 });
  const brass = new THREE.MeshStandardMaterial({ color: "#c8a36a", roughness: 0.3, metalness: 0.85 });
  // ฝาคอ
  const neck = rim(pos, (_x, y) => y > cut.top - 0.3);
  const neckCap = new THREE.Mesh(new THREE.CylinderGeometry(neck.rx * 0.98, neck.rx * 1.02, 1.6, 40), wood);
  neckCap.scale.z = neck.rz / Math.max(neck.rx, 0.1);
  neckCap.position.set(neck.c.x, cut.top + 0.7, neck.c.z);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(1.2, 24, 16), brass);
  knob.position.set(neck.c.x, cut.top + 2.2, neck.c.z);
  g.add(neckCap, knob);
  if (full) standFull(g, k, wood);
  else standTorso(g, pos, cut, k, wood, brass);
  return g;
}

type Cut = { bottom: number; top: number; from: number; x: number };

/** หุ่นโชว์เต็มตัว ยืนบนแผ่นฐานกลมไม้ */
function standFull(g: THREE.Group, k: number, wood: THREE.Material) {
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(24 * k, 25 * k, 1.6, 64), wood);
  plate.position.y = -0.8;
  g.add(plate);
}

/** ลำตัวบนขาตั้ง ฝาไม้ที่หัวไหล่และใต้สะโพก เสาไม้ ขาสามขา */
function standTorso(
  g: THREE.Group,
  pos: THREE.BufferAttribute,
  cut: Cut,
  k: number,
  wood: THREE.Material,
  brass: THREE.Material,
) {
  // ฝาหัวไหล่สองข้าง
  for (const s of [-1, 1]) {
    const sh = rim(pos, (x, y) => y > cut.from && s * x > cut.x - 0.3);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.6, 36), wood);
    cap.rotation.z = Math.PI / 2;
    // แกนทรงกระบอกหมุนไปทางข้าง ความหนาคือแกน y ของมันเอง รัศมีคือแกน x กับ z
    cap.scale.set(Math.max(sh.ry, 2) * 1.05, 1, Math.max(sh.rz, 2) * 1.05);
    cap.position.set(sh.c.x + s * 0.6, sh.c.y, sh.c.z);
    g.add(cap);
  }
  // ฐานใต้สะโพก เสา ขาสามขา
  const hip = rim(pos, (_x, y) => y < cut.bottom + 0.3);
  const bottom = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 2.4, 48), wood);
  bottom.scale.set(hip.rx * 1.04, 1, hip.rz * 1.04);
  bottom.position.set(hip.c.x, cut.bottom - 1, hip.c.z);
  g.add(bottom);
  const footY = 9 * k;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, cut.bottom - footY, 20), wood);
  pole.position.set(hip.c.x, (cut.bottom + footY) / 2, hip.c.z);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 3, 20), brass);
  collar.position.set(hip.c.x, footY + 14 * k, hip.c.z);
  g.add(pole, collar);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const end = new THREE.Vector3(hip.c.x + Math.cos(ang) * 24, 0.8, hip.c.z + Math.sin(ang) * 24);
    const start = new THREE.Vector3(hip.c.x, footY, hip.c.z);
    const len = start.distanceTo(end);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, len, 14), wood);
    leg.position.copy(start).add(end).multiplyScalar(0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
    g.add(leg);
  }
}

/** ครึ่งกว้างกับครึ่งลึกของวงรีที่มีเส้นรอบวงเท่ารอบที่วัด กว้างต่อลึก 1.35 */
function ellipse(c: number): [number, number] {
  const ratio = 1.35;
  const a = c / (Math.PI * 2) / Math.sqrt((1 + 1 / (ratio * ratio)) / 2);
  return [a, a / ratio];
}

/** ขนาดวงวัดที่ระดับหนึ่ง ขนาดคิดจากรอบที่วัดจริง จุดกลางหน้าหลังวัดจากผิวลำตัวช่วงกลาง */
export function ringAt(fig: THREE.Group, y: number, cm: number): { rx: number; rz: number; cz: number } {
  let zMin = Infinity;
  let zMax = -Infinity;
  const torso = fig.getObjectByName("torso");
  if (torso instanceof THREE.Mesh) {
    const pos = (torso.geometry as THREE.BufferGeometry).attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getY(i) - y) > 1.5 || Math.abs(pos.getX(i)) > 6) continue;
      zMin = Math.min(zMin, pos.getZ(i));
      zMax = Math.max(zMax, pos.getZ(i));
    }
  }
  const [rx, rz] = ellipse(cm);
  return { rx, rz, cz: Number.isFinite(zMin) ? (zMax + zMin) / 2 : 0 };
}
