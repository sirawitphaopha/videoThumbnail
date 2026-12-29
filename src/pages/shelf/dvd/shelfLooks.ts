/* หน้าตาชั้นสามแบบให้เลือก กับสีป้ายและแผ่นคั่นของแต่ละแบบ (BUGS ข้อ 1390) ชั้นเรียบใช้สีของโทนที่เลือกในโปรแกรม */
import { Color } from "three";
import { TONES, type Tone } from "../../../lib/tones/list";
import type { ShelfLook } from "./dvdShelf";
import type { ShelfTone } from "./dvdSign";

export const LOOKS: readonly { id: ShelfLook; label: string }[] = [
  { id: "wood", label: "ไม้ร้านเช่า" },
  { id: "plain", label: "เรียบตามธีม" },
  { id: "steel", label: "เหล็กดำ" },
];
export const lookOf = (id: string | undefined): ShelfLook => LOOKS.find((l) => l.id === id)?.id ?? "wood";
export const toneOf = (id: string | undefined): Tone => TONES.find((t) => t.id === id) ?? TONES[0]!;

/** สีของชั้นแบบนี้ในโทนนี้ · ไม้กับเหล็กสีเดิมทุกโทน */
export function shelfTone(look: ShelfLook, { v }: Tone, font: string): ShelfTone {
  if (look === "wood") return { board: "#fff", divider: "#b5322f", paper: "#fbf3dc", ink: "#3a2318", font };
  if (look === "steel") return { board: "#fff", divider: "#d8dade", paper: "#16171a", ink: "#f1f1f3", font };
  const board = `#${new Color(v.panel).lerp(new Color(v.accent), 0.16).getHexString()}`;
  return { board, divider: v.accent, paper: v.surface, ink: v.txt, font };
}
