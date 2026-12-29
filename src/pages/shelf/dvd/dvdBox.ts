/* กล่องดีวีดีหนึ่งใบ ใส่ปก เปิดฝา หมุนแผ่น (BUGS ข้อ 1382)
   ตัวคิดท่าทางอยู่ที่นี่ ใครวาดและใครกดอยู่ dvdStage.ts · ด้านที่รูปไม่มีให้ใช้สีเดียวกับสัน */
import * as THREE from "three";
import { plastic, tintPlastic } from "./caseColors";
import { CASE, crop, jacketTexture, loadModel, part, viewOf, type Jacket, type Side } from "./dvdModel";

/** สันกับฝาพับคนละรอย รอยละเกือบ 90 องศา กางสุดแล้วสันแบนอยู่ตรงกลางแบบกล่องจริง */
const FOLD = -1.54;
/** ช่วง a ถึง b ของ t ไล่เป็น 0 ถึง 1 หัวท้ายนุ่ม */
const ease = (t: number, a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b);
/** กล่องกางสุดกว้างเท่าฝาสองใบกับสัน กลางของทั้งผืนอยู่ห่างจากกลางฝาหลังเท่านี้ */
export const SPREAD = (CASE.w + CASE.d) / 2;
/** แผ่นลอยพ้นที่ยึดก่อนหมุน */
const LIFT = 2.6;

export type DvdBox = {
  root: THREE.Group;
  /** ใส่รูปปกกาง · fill คือสีของด้านที่ไม่มีรูป */
  dress(img: HTMLImageElement | HTMLCanvasElement | ImageBitmap, j: Jacket, fill: string): void;
  /** เปลี่ยนสีพลาสติก รหัสใน caseColors.ts */
  tint(id: string): void;
  /** 0 ปิดสนิท 1 กางสุด */
  setOpen(t: number): void;
  /** lift 0 อยู่ในกล่อง 1 ลอยออกมา · turn มุมที่หมุนไปแล้วเป็นเรเดียน */
  setDisc(lift: number, turn: number): void;
  /** กดโดนอะไร · แผ่นกดได้เฉพาะตอนฝาเปิดแล้ว */
  hit(ray: THREE.Raycaster): "disc" | "case" | null;
  dispose(): void;
};

const SIDES: [Side, string][] = [
  ["front", "art-front"],
  ["back", "art-back"],
  ["spine", "art-spine"],
  ["disc", "disc-label"],
];

/** ชิ้นที่เป็นพลาสติกของกล่อง */
const PLASTIC = ["case-lid", "case-spine", "case-tray", "case-lip", "case-teeth", "case-hub"];

/** กระดาษปกใต้ซองใส มันวาวบาง ๆ · เห็นสองหน้า กล่องใสเปิดแล้วเห็นหลังกระดาษเป็นสีขาว ไม่ใช่รูปกลับด้าน */
const paper = () => {
  const m = new THREE.MeshPhysicalMaterial({
    roughness: 0.42,
    specularIntensity: 0.5,
    clearcoat: 0.22,
    clearcoatRoughness: 0.12,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <map_fragment>",
      "#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.82);",
    );
  };
  return m;
};

export async function makeBox(sharp = 8, color = "black"): Promise<DvdBox> {
  const root = (await loadModel("case")).clone(true) as THREE.Group;
  const own: THREE.Material[] = [];
  let sheets: THREE.Texture[] = [];
  const mat = new Map<Side, THREE.MeshPhysicalMaterial>();
  for (const [side, name] of SIDES) {
    const m = paper();
    if (side === "disc") Object.assign(m, { roughness: 0.3, clearcoat: 0.8 });
    part(root, name).material = m;
    mat.set(side, m);
    own.push(m);
  }
  const body = plastic(color);
  own.push(body);
  for (const name of PLASTIC) part(root, name).material = body;
  // ผิวเงินของแผ่นเหลือบรุ้งตามมุมที่มอง
  const silver = new THREE.MeshPhysicalMaterial({
    color: 0xdfe3ea,
    metalness: 1,
    roughness: 0.14,
    iridescence: 1,
    iridescenceIOR: 1.9,
    iridescenceThicknessMinimum: 260,
    iridescenceThicknessMaximum: 620,
  });
  part(root, "disc-body").material = silver;
  own.push(silver);
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  const lid = part(root, "case-lid"),
    spine = part(root, "case-spine"),
    teeth = part(root, "case-teeth"),
    disc = root.getObjectByName("disc");
  if (!disc) throw new Error("โมเดลกล่องดีวีดีไม่มีแผ่น");
  const rest = disc.position.z;
  let open = 0;

  const undress = () => {
    sheets.forEach((t) => t.dispose());
    sheets = [];
  };
  return {
    root,
    dress(img, j, fill) {
      undress();
      const sheet = jacketTexture(img, sharp);
      sheets.push(sheet);
      for (const [side, m] of mat) {
        const c = crop(j, side, img.width / img.height);
        m.map = c && viewOf(sheet, c);
        if (m.map) sheets.push(m.map);
        m.color.set(m.map ? "#fff" : fill);
        m.needsUpdate = true;
      }
    },
    tint: (id) => tintPlastic(body, id),
    setOpen(t) {
      open = t;
      // ฝานำ สันตาม ตอนปิดกลับกัน
      lid.rotation.y = FOLD * ease(t, 0, 0.82);
      spine.rotation.y = FOLD * ease(t, 0.16, 1);
    },
    setDisc(lift, turn) {
      disc.position.z = rest + LIFT * lift;
      disc.rotation.z = -turn;
      // ซี่ที่หนีบรูแผ่นหุบตอนแผ่นกำลังหลุด แล้วเด้งกลับ
      const squeeze = 1 - 0.13 * Math.sin(Math.PI * Math.min(1, lift * 4));
      teeth.scale.set(squeeze, squeeze, 1);
    },
    hit(ray) {
      const first = ray.intersectObject(root, true)[0];
      if (!first) return null;
      return open > 0.6 && first.object.name.startsWith("disc") ? "disc" : "case";
    },
    dispose() {
      undress();
      own.forEach((m) => m.dispose());
      root.removeFromParent();
    },
  };
}
