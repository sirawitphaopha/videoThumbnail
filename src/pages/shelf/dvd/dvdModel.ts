/* โมเดลกล่องดีวีดีกับชั้นวาง โหลดครั้งเดียวใช้ซ้ำทุกที่ (BUGS ข้อ 1382 · แผนชั้นกล่องดีวีดีสามมิติ)
   ไฟล์ปั้นด้วย scripts/blender/make_dvd.py · หน่วยเซนติเมตร หน้าปกหันเข้าหากล้อง สันอยู่ซ้าย จุดศูนย์กลางกล่องอยู่ที่ 0 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** ขนาดกล่องกับชั้น เลขเดียวกับในสคริปต์ปั้น */
export const CASE = { w: 13.5, h: 19, d: 1.4 } as const;
export const SHELF = { module: 60, front: 9, back: -7.4, row: 24 } as const;

const BASE = "/models/dvd/";
const loader = new GLTFLoader();
const files = new Map<string, Promise<THREE.Group>>();

/** ฉากต้นแบบจากไฟล์ · โหลดไม่สำเร็จรอบหน้าลองใหม่ได้ */
export function loadModel(name: "case" | "shelf"): Promise<THREE.Group> {
  let p = files.get(name);
  if (!p) {
    p = loader.loadAsync(`${BASE}${name}.glb`).then((g) => g.scene);
    p.catch(() => files.delete(name));
    files.set(name, p);
  }
  return p;
}

/** ชิ้นส่วนตามชื่อ · ชื่อหายแปลว่าไฟล์โมเดลกับโค้ดคนละรุ่น */
export function part(root: THREE.Object3D, name: string): THREE.Mesh {
  const o = root.getObjectByName(name);
  if (!(o instanceof THREE.Mesh)) throw new Error(`โมเดลกล่องดีวีดีไม่มีชิ้น ${name}`);
  return o;
}

/** ช่วงของรูปปกกางที่ใช้กับแต่ละด้าน เป็นสัดส่วนของความกว้างรูป */
export type Jacket = { spine: { x: number; w: number } | null; front: { x: number; w: number } };
export type Side = "back" | "spine" | "front" | "disc";

/** ส่วนของรูปที่แปะแต่ละด้าน [x, y, กว้าง, สูง] นับจากซ้ายล่าง · ไม่มีส่วนนั้นในรูปคืน null
    แผ่นใช้วงกลมจากส่วนบนของปกหน้า ชื่อเรื่องมักอยู่ล่าง · ratio คือกว้างหารสูงของรูป */
export function crop(j: Jacket, side: Side, ratio: number): [number, number, number, number] | null {
  const { x, w } = j.front;
  if (side === "front") return [x, 0, w, 1];
  if (side === "disc") {
    const tall = w * ratio;
    return tall <= 1 ? [x, 1 - tall, w, tall] : [x + (w - 1 / ratio) / 2, 0, 1 / ratio, 1];
  }
  if (side === "spine") return j.spine && [j.spine.x, 0, j.spine.w, 1];
  // ด้านหลังคือทุกอย่างทางซ้ายของสัน แคบกว่าหนึ่งในห้าของรูปถือว่าไม่ใช่ปกกาง
  const end = j.spine ? j.spine.x : x;
  return end >= 0.2 ? [0, 0, end, 1] : null;
}

/** สำเนาของลายเดียวกันที่เห็นเฉพาะช่วงหนึ่ง ใช้รูปในการ์ดจอร่วมกัน · ลายในไฟล์ .glb นับจากขอบบน จึงกลับแกนตั้งที่นี่ที่เดียว */
export function viewOf(tex: THREE.Texture, [x, y, w, h]: readonly [number, number, number, number]): THREE.Texture {
  const t = tex.clone();
  t.offset.set(x, 1 - y - h);
  t.repeat.set(w, h);
  t.needsUpdate = true;
  return t;
}

/** รูปปกเป็นลาย ความคมตอนเอียงใช้ค่าสูงสุดที่การ์ดจอรับ */
export function jacketTexture(src: HTMLImageElement | HTMLCanvasElement | ImageBitmap, sharp: number) {
  const t = new THREE.Texture(src);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = sharp;
  t.needsUpdate = true;
  return t;
}
