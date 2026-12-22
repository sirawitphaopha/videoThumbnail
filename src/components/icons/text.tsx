/* ไอคอนจัดข้อความ ทิศ และระยะตัวอักษร ใช้ในช่องลองพิมพ์ของหน้าโชว์ฟอนต์ (BUGS ข้อ 1036.2)
   สลับตามชุดไอคอนที่เลือกแบบเดียวกับไอคอนกลางใน icons.tsx */
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  FoldHorizontal,
  MoveHorizontal,
  MoveVertical,
  UnfoldHorizontal,
  type LucideIcon,
} from "lucide-react";
import { Swap } from "../icons";
import { svg, type P } from "./svg";

/** เส้นของชุดเดิม กับตัวของ Lucide */
export const make =
  (d: string, L: LucideIcon) =>
  ({ size = 15, stroke = "currentColor" }: P) => <Swap L={L} c={svg(size, 2.2, stroke, <path d={d} />)} />;

export const IbAlignLeft = make("M4 6h16M4 12h10M4 18h13", AlignLeft);
export const IbAlignCenter = make("M4 6h16M7 12h10M5.5 18h13", AlignCenter);
export const IbAlignRight = make("M4 6h16M10 12h10M7 18h13", AlignRight);
export const IbTextAcross = make("M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4", MoveHorizontal);
export const IbTextDown = make("M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4", MoveVertical);
export const IbSpaceFull = make("M12 3v18M7 8l-4 4 4 4M17 8l4 4-4 4", UnfoldHorizontal);
export const IbSpaceTight = make("M12 3v18M4 8l4 4-4 4M20 8l-4 4 4 4", FoldHorizontal);
