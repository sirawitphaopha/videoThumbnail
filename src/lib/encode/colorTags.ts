/* ป้ายสีที่เลือกได้ในหน้าตั้งค่าละเอียด (BUGS ข้อ 1075) · ชื่อแบบ ffmpeg เพราะโปรแกรมส่งทาง -color_primaries ไม่ใช่ทางตัวเข้ารหัส
   ข้อมูลของแต่ละตัวเข้ารหัสเขียนคนละแบบ เช่น SVT-AV1 เป็นเลข VVenC เป็น limited กับ full จึงใช้รายการนี้ที่เดียวทุกตัว */
import type { ColorTag } from "../api";
import type { FieldChoice } from "./fields";

const plain = (names: string): FieldChoice[] => names.split(" ").map((value) => ({ value, label: value }));

export const COLOR_CHOICES: Record<keyof ColorTag, FieldChoice[]> = {
  primaries: [
    { value: "bt709", label: "bt709 HD ทั่วไป" },
    { value: "bt2020", label: "bt2020 UHD และ HDR" },
    { value: "smpte432", label: "smpte432 Display P3" },
    { value: "smpte431", label: "smpte431 DCI-P3" },
    { value: "smpte170m", label: "smpte170m SD แบบ NTSC" },
    { value: "bt470bg", label: "bt470bg SD แบบ PAL" },
    ...plain("bt470m smpte240m film smpte428"),
  ],
  transfer: [
    { value: "bt709", label: "bt709 HD ทั่วไป" },
    { value: "smpte2084", label: "smpte2084 HDR10 แบบ PQ" },
    { value: "arib-std-b67", label: "arib-std-b67 HLG" },
    ...plain("bt2020-10 bt2020-12"),
    { value: "smpte170m", label: "smpte170m SD" },
    { value: "iec61966-2-1", label: "iec61966-2-1 sRGB" },
    { value: "linear", label: "linear" },
    { value: "bt470m", label: "bt470m gamma 2.2" },
    { value: "bt470bg", label: "bt470bg gamma 2.8" },
    ...plain("smpte240m log100 log316 iec61966-2-4 bt1361e smpte428"),
  ],
  matrix: [
    { value: "bt709", label: "bt709 HD ทั่วไป" },
    { value: "bt2020nc", label: "bt2020nc UHD และ HDR" },
    { value: "smpte170m", label: "smpte170m SD แบบ NTSC" },
    { value: "bt470bg", label: "bt470bg SD แบบ PAL" },
    ...plain("bt2020c smpte240m fcc ycgco smpte2085 chroma-derived-nc chroma-derived-c ictcp"),
  ],
  range: [
    { value: "tv", label: "tv ช่วงจำกัด วิดีโอทั่วไป" },
    { value: "pc", label: "pc ช่วงเต็ม" },
  ],
};
