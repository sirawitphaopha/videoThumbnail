/* เหตุผลที่ Rust ส่งมา 1920 × 1080 กับเลขและหน่วยไม่ขาดคนละบรรทัด (BUGS ข้อ 1112)
   Phr แทรกจุดตัดระหว่างคำให้เอง ช่องว่างแบบไม่ตัดบรรทัดจึงไม่มีผลในนั้น ที่นี่ล็อกทั้งชิ้นด้วย .nobr */
const WHOLE = /(\d[\d.,]* × \d[\d.,]*|\d[\d.,]* (?:fps|บิต|แทร็ก|เฟรม|วินาที|ch|kbps|k?Hz)(?=\s|$))/;

export default function Reason({ children }: { children: string }) {
  // split ด้วยกลุ่มเดียว ชิ้นที่ตรงอยู่ตำแหน่งเลขคี่เสมอ
  return children.split(WHOLE).map((part, i) =>
    i % 2 ? (
      <span key={i} className="nobr">
        {part}
      </span>
    ) : (
      part
    ),
  );
}
