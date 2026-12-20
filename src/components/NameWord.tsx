/* ข้อความในฟอนต์ชื่อโปรแกรมแบบหนึ่ง ใช้ในการ์ดเลือกฟอนต์กับปุ่มใต้ชื่อ (BUGS ข้อ 301 862.1) */
import type { NAME_FONTS } from "../lib/nameFont";

export default function NameWord({
  font,
  text,
  className,
}: {
  font: (typeof NAME_FONTS)[number];
  text: string;
  className?: string;
}) {
  return (
    <span
      className={className}
      style={{ fontFamily: font.family, fontWeight: font.weight, fontVariationSettings: font.vars }}
    >
      {text}
    </span>
  );
}
