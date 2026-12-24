/* ไอคอนกับชื่อของแท็บ กลุ่ม และตัวเลือกในหน้าต่างตั้งค่าละเอียด ที่เดียว (BUGS ข้อ 1075 1073)
   เรื่องที่หน้า encode มีไอคอนอยู่แล้วใช้ตัวเดียวกัน เช่น คุณภาพ สี เกรน เฟรม · กลุ่มใหม่ที่ยังไม่รู้จักได้ไอคอนกลาง ไม่ว่าง */
import {
  IbFilm,
  IbLoop,
  IbMore,
  IbProps,
  IbResample,
  IbSplit,
  IbSwap,
  IbTable,
  IbTick,
  IbTools,
  IbWand,
  IcBitrate,
  IcCheck,
  IcClock,
  IcCompare,
  IcFrames,
  IcGraph,
  IcLayers,
  IcPalette,
  IcShow,
} from "../../../components/icons";
import {
  IcBands,
  IcBox,
  IcDevice,
  IcDisc,
  IcFlicker,
  IcFound,
  IcGauge,
  IcGrain,
  IcInterlace,
  IcNothing,
  IcParallel,
  IcSharp,
  IcSmooth,
  IcSparkle,
  IcUpscale,
} from "../../../components/icons/encode";
import { IcCodec, IcTag } from "../../../components/icons/guide";
import type { AdvField } from "../../../lib/encode/advFields";
import type { FieldTab } from "../../../lib/encode/fields";

type Mark = (p: { size?: number }) => React.ReactElement;
const S = 14;

/** ชื่อแท็บคงภาษาอังกฤษตาม MeGUI ย้ายตัวเข้ารหัสแล้วยังหาของที่เดิมเจอ (รายงานข้อ 15.1.1) */
export const TAB: Record<FieldTab, { name: string; Mark: Mark }> = {
  main: { name: "Main", Mark: IbProps },
  frame: { name: "Frame-Type", Mark: IcFrames },
  rate: { name: "Rate Control", Mark: IcBitrate },
  analysis: { name: "Analysis", Mark: IcFound },
  misc: { name: "Misc", Mark: IbMore },
};

const GROUP: Record<string, Mark> = {
  ชุดค่าและมาตรฐาน: IbTools,
  คุณภาพ: IcGauge,
  เกรนสังเคราะห์: IcGrain,
  เครื่องเล่นปลายทาง: IcDevice,
  เฟรมหลัก: IbFilm,
  โครงเฟรมและมองล่วงหน้า: IcFrames,
  "เฟรม B และเฟรมอ้างอิง": IcFrames,
  มองล่วงหน้า: IcShow,
  กรองข้ามเฟรม: IcSmooth,
  เฟรมสลับสตรีม: IbSwap,
  กรองหลังเข้ารหัส: IcSmooth,
  กรองขอบบล็อก: IcSmooth,
  กรองขอบบล็อกและแบ่งภาพ: IcSmooth,
  วิธีคุมบิตเรต: IcBitrate,
  เพดานบิตเรตและบัฟเฟอร์: IcBitrate,
  กระจายบิต: IcGraph,
  QP: IcGauge,
  QPแยกชั้นและแยกสี: IcLayers,
  "ตาราง quant": IbTable,
  "ตารางแปลง QP ของสี": IbTable,
  หลายรอบ: IbLoop,
  "หลายรอบและไฟล์ QP": IbLoop,
  แยกช่วงเวลา: IcClock,
  วิเคราะห์ภาพล่วงหน้า: IcFound,
  ความคมและรายละเอียด: IcSharp,
  ขนาดบล็อก: IbTable,
  ขนาดบล็อกและการแปลง: IbTable,
  บล็อก: IbTable,
  การแปลงและปัดค่า: IbSwap,
  ตัดสินใจและปัดค่า: IbSwap,
  ทำนายในเฟรม: IbWand,
  ทำนายข้ามเฟรม: IbWand,
  ค้นหาการเคลื่อนไหว: IcFlicker,
  ค้นหาการเคลื่อนไหวและตัดสินใจ: IcFlicker,
  ลัดให้เร็วขึ้น: IcFlicker,
  เปลี่ยนขนาดระหว่างทาง: IbResample,
  "เครื่องมือของ AV1": IcSparkle,
  ค่าของตัวที่เพิ่มเอง: IcCodec,
  ลดนอยส์ในตัวเข้ารหัส: IcGrain,
  ใช้ผลวิเคราะห์ซ้ำ: IbLoop,
  "ป้ายสีและ HDR": IcPalette,
  ป้ายข้อมูลภาพ: IcTag,
  มาตรฐานและโครงสตรีม: IcBox,
  มาตรฐานแผ่นและกล้อง: IcDisc,
  โครงสตรีม: IcBox,
  การเข้ารหัสบิต: IcCodec,
  ภาพสลับเส้น: IcInterlace,
  ภาพสลับเส้นและเฟรมซ้ำ: IcInterlace,
  แบ่งภาพเป็นท่อน: IbSplit,
  เธรด: IcParallel,
  เธรดและการแบ่งภาพ: IcParallel,
  การ์ดจอช่วยคิด: IcCodec,
  การ์ดและความเร็ว: IcUpscale,
  การถอดและการอัปเดตตาราง: IcBands,
  วัดผลและไฟล์ช่วย: IcCompare,
  โปรแกรมจัดการให้: IcCheck,
};
/** กลุ่ม QP แยกชั้น กับ ต้องใช้ NVEncC ฯลฯ ชื่อมีอังกฤษปน จึงหาแบบไม่สนเว้นวรรค */
const byGroup = new Map(Object.entries(GROUP).map(([k, v]) => [k.replaceAll(" ", ""), v]));
export const groupMark = (group: string, size = 15) => {
  const M = byGroup.get(group.replaceAll(" ", "")) ?? (group.startsWith("ต้องใช้") ? IcNothing : IcLayers);
  return <M size={size} />;
};

/** ช่องที่ความหมายชัดกว่ากลุ่ม ความเร็ว ชนิดภาพ และสี */
const own = (f: AdvField): Mark | undefined =>
  /^(preset|speed|cpu-used|quality)$/.test(f.name)
    ? IcFlicker
    : f.name.startsWith("tune")
      ? IcSparkle
      : /^(profile|level|tier)/i.test(f.name)
        ? IcDisc
        : /^(bits|chroma|color)/.test(f.bind ?? "")
          ? IcPalette
          : undefined;
/** ไอคอนของช่องที่เป็นตัวเลือก ใช้ทั้งบนปุ่มและในรายการ */
export const fieldMark = (f: AdvField) => {
  const M = own(f);
  return M ? <M size={S} /> : groupMark(f.group, S);
};
export const UNSET_MARK = <IcNothing size={S} />;
/** คำพิเศษของช่องเลข */
export const wordMark = (label: string) =>
  /อัตโนมัติ|ตาม|ราว/.test(label) ? (
    <IbWand size={12} />
  ) : /ปิด|ไม่/.test(label) ? (
    <IcNothing size={12} />
  ) : (
    <IbTick size={12} />
  );
