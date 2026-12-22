/* ตราหน้าชื่อฟอนต์บนการ์ด เป็นตัวอักษรที่วาดด้วยฟอนต์นั้นเอง แบบเดียวกับการ์ดในหน้าขอบคุณ (BUGS ข้อ 1034.6) */
export default function FontMark({
  ch,
  family,
  weight,
  vars,
}: {
  ch: string;
  family: string;
  weight?: number;
  vars?: string;
}) {
  return (
    <span
      className="nfmark"
      aria-hidden="true"
      style={{ fontFamily: family, fontWeight: weight, fontVariationSettings: vars }}
    >
      {ch}
    </span>
  );
}
