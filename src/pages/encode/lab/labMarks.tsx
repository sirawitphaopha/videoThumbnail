/* ไอคอนกับชื่อของฉากและแบบวัดคะแนน ที่เดียว ใช้ทั้งห้องลองค่า หน้าเทียบเฟรม และชั้นไฟล์ที่แปลง (แผน encode ชั้น 4.2 · BUGS ข้อ 1073)
   ฉากมืดกับฉากเร็วใช้ตัวเดียวกับหน้าเทียบ ไล่สีใช้ตัวเดียวกับสีเป็นขั้นของหน้าต่างปรับภาพ */
import { Clapperboard, Cookie, FlaskConical, ScanEye, Sigma } from "lucide-react";
import { IcBands, IcDark, IcScene } from "../../../components/icons/encode";
import { make } from "../../../components/icons/text";
import type { LabScene, ScoreKind } from "../../../lib/api/lab";
import { IcFast } from "../../compare/compareIcons";

type Mark = (p: { size?: number }) => React.ReactElement;

export const IcLab = make(
  "M9 3h6M10 3v6L4.6 18.8A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.4-2.2L14 9V3M7.5 15h9",
  FlaskConical,
);

export const SCENES: Record<LabScene["why"], { name: string; Mark: Mark }> = {
  dark: { name: "ฉากมืด", Mark: IcDark },
  fast: { name: "ฉากเร็ว", Mark: IcFast },
  flat: { name: "ฉากไล่สี", Mark: IcBands },
  saved: { name: "ฉากที่จำไว้", Mark: IcScene },
};
/** Butteraugli ตั้งชื่อตามขนมปังเนยของสวิส */
const KINDS: Record<ScoreKind, Mark> = {
  ssimulacra2: make("M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M7 12s2-3 5-3 5 3 5 3-2 3-5 3-5-3-5-3z", ScanEye),
  vmaf: make("M4 10h16v10H4zM4 10l15-5M8 8.5L6 5M13 7l-2-3.5", Clapperboard),
  xpsnr: make("M18 6V4H6l6 8-6 8h12v-2", Sigma),
  butteraugli: make("M12 3a9 9 0 1 0 9 9 4 4 0 0 1-5-4 4 4 0 0 1-4-5zM8.5 10h.01M9 15h.01M14 14h.01", Cookie),
};
export const kindMark = (kind: ScoreKind, size = 14) => {
  const M = KINDS[kind];
  return <M size={size} />;
};
