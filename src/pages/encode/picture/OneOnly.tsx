/* บอกว่าทำไมหลายเรื่องตั้งสิ่งนี้พร้อมกันไม่ได้ (BUGS ข้อ 1074 · รายงานข้อ 18.6.4) */
import { CardIcon } from "../../../components/ui";

export default function OneOnly({ what, how }: { what: string; how: string }) {
  return (
    <div className="stat info pic-one" data-pic-one>
      <CardIcon kind="info" />
      <div>
        {what}
        <br />
        เลือกทีละเรื่องในคิวแล้วเปิดหน้าต่างนี้เพื่อ{how}
      </div>
    </div>
  );
}
