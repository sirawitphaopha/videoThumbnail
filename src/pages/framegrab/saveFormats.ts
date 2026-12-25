/* ชนิดไฟล์กับระดับคุณภาพ JPG ในเมนูบันทึกภาพ ใช้ร่วมกันระหว่างส่วนเลือกช่วงของหน้าเฟรม (RestPeek.tsx) กับหน้าคลังภาพ
   ย้ายมาจาก RestPeek.tsx คำต่อคำ ให้เมนูบันทึกของคลังภาพละเอียดเท่าหน้าแตกเฟรม (BUGS ข้อ 203.36 "ปุ่มบันทึกต้องละเอียดด้วยนี่ เหมือนนหน้าเเตกเฟรม") */
import type { FrameImg } from "../../lib/api";

/** ชนิดไฟล์ที่เลือกได้ในเมนูบันทึก เรียงแบบดรอปดาวน์ข้างปุ่มบันทึกของหน้าเฟรม (SaveFormat.tsx) */
export const FORMATS: { value: FrameImg["format"]; label: string; note: string }[] = [
  { value: "png", label: "PNG", note: "ไม่เสียคุณภาพ" },
  { value: "jpg", label: "JPG", note: "ไฟล์เล็ก" },
  { value: "webp", label: "WebP", note: "ไม่เสียคุณภาพ" },
  { value: "heic", label: "HEIC", note: "เก็บ HDR ได้" },
  { value: "tiff", label: "TIFF", note: "ไม่เสียคุณภาพ" },
];

/** ห้าระดับคุณภาพของ JPG ในเมนูบันทึก (BUGS ข้อ 179.11) */
export const JPG_Q: [number, string][] = [
  [100, "ใกล้ต้นฉบับที่สุด"],
  [95, "ละเอียดมาก"],
  [90, "ละเอียด ไฟล์กลาง"],
  [80, "ไฟล์เล็ก"],
  [70, "ไฟล์เล็กที่สุด"],
];

/** นามสกุลไฟล์ที่บันทึกไว้ เทียบกับชนิดในเมนู (tif นับเป็น tiff · jpeg นับเป็น jpg) */
export const formatOfPath = (path: string): FrameImg["format"] | null => {
  const e = (path.split(".").pop() ?? "").toLowerCase();
  const f = e === "tif" ? "tiff" : e === "jpeg" ? "jpg" : e;
  return FORMATS.some((x) => x.value === f) ? (f as FrameImg["format"]) : null;
};
