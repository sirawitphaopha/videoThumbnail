/* รายการไฟล์เปิดล่าสุดกับเรื่องจากชั้นวาง ในหน้าดูหนัง เฟรม กราฟเสียง บิตเรต MediaInfo
   ชี้การ์ดที่มีปกแล้วปกใหญ่ลอยข้างการ์ด (BUGS ข้อ 925) · ฟังเมาส์ที่กรอบเดียว การ์ดแต่ละหน้าวาดเองได้ ขอแค่มีรูปปกอยู่ในปุ่ม .dd */
import { useState, type HTMLAttributes, type MouseEvent } from "react";
import CoverPeek from "./CoverPeek";

export default function RecentGrid({ children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const [peek, setPeek] = useState<{ src: string; anchor: DOMRect } | null>(null);
  const over = (e: MouseEvent) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>(".dd");
    const src = card?.querySelector("img")?.src;
    if (!card || !src) setPeek(null);
    else if (peek?.src !== src) setPeek({ src, anchor: card.getBoundingClientRect() });
  };
  return (
    <div
      {...rest}
      className="graph-recent"
      onMouseOver={over}
      onMouseLeave={() => setPeek(null)}
      onClick={() => setPeek(null)}
    >
      {children}
      {peek && <CoverPeek src={peek.src} anchor={peek.anchor} right />}
    </div>
  );
}
