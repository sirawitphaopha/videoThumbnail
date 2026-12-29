/* สีพลาสติกของกล่องดีวีดี (BUGS ข้อ 1387) สีที่มีขายจริง ดำของหนังทั่วไป ใส ฟ้าแบบบลูเรย์ และสีของเครื่องเกม
   สีโปร่งมองทะลุเห็นด้านในของกระดาษปก · เพิ่มสีใหม่ที่นี่ที่เดียว ปุ่มเลือกขึ้นเอง */
import * as THREE from "three";

export type CaseColor = { id: string; label: string; color: string; /** ทึบแค่ไหน 1 คือทึบสนิท */ solid: number };
export const CASES: readonly CaseColor[] = [
  { id: "black", label: "ดำ", color: "#37373a", solid: 1 },
  { id: "clear", label: "ใส", color: "#eef4f7", solid: 0.3 },
  { id: "blue", label: "ฟ้าใสแบบบลูเรย์", color: "#1c86e8", solid: 0.55 },
  { id: "smoke", label: "ควันใส", color: "#4d5258", solid: 0.6 },
  { id: "white", label: "ขาว", color: "#f1f1ee", solid: 1 },
  { id: "red", label: "แดงใส", color: "#d81f2a", solid: 0.62 },
  { id: "green", label: "เขียวใส", color: "#3fae2a", solid: 0.58 },
  { id: "pink", label: "ชมพู", color: "#ee8fb1", solid: 1 },
];
export const caseOf = (id: string | undefined): CaseColor => CASES.find((c) => c.id === id) ?? CASES[0]!;

/** ใส่สีให้พลาสติก · packed คือกล่องบนชั้นที่เรียงชิดกัน ต้องบังกันตามลำดับหน้าหลัง */
export function tintPlastic(m: THREE.MeshPhysicalMaterial, id: string, packed = false) {
  const c = caseOf(id),
    see = c.solid < 1;
  m.color.set(c.color);
  // สีดำของโมเดลเดิมมืดกว่ารหัสสีที่ใช้บนปุ่ม ปุ่มสว่างกว่านิดหนึ่งให้เห็นขอบ
  if (c.id === "black") m.color.setRGB(0.04, 0.04, 0.044);
  m.transparent = see;
  m.opacity = packed && see ? Math.min(1, c.solid + 0.25) : c.solid;
  m.depthWrite = packed || !see;
  m.roughness = see ? 0.16 : 0.34;
  m.clearcoat = see ? 0.8 : 0.3;
  m.needsUpdate = true;
}
export const plastic = (id: string, packed = false) => {
  const m = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide });
  tintPlastic(m, id, packed);
  return m;
};
