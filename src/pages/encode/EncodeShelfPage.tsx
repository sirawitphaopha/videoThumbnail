/* ชั้นไฟล์ที่แปลง ทั่วไปกับผู้ใหญ่แยกกัน (แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 1.5) · ยังไม่ขึ้นเมนู */
import "../../styles/encode.css";

export default function EncodeShelfPage({ adult = false }: { adult?: boolean }) {
  return <div className="encpage" data-encshelf={adult ? "adult" : "normal"} />;
}
