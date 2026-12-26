/* รูปใหญ่บนสุดของแผงนักแสดง (แยกจาก JavActressDetail.tsx ตามตัวเฝ้าขนาดไฟล์)
   มีรูปแล้ว กดรูปขยายเต็มจอ ใส่รูปเองใช้ปุ่มใส่รูปเองใต้รูป · ไม่มีรูป กดกรอบว่างเลือกรูป (BUGS ข้อ 584.219 พี่กัน "ทำไมมันกดเเล้วมันให้เลือกรูปวะ") */
import { User as LuUser } from "lucide-react";
import HoverBig from "../../components/HoverBig";
import { Swap } from "../../components/icons";

export default function JavActressBig({ name, url, onPick }: { name: string; url: string | null; onPick: () => void }) {
  return (
    <div
      className={"javact-detail-photo" + (url ? " has" : "")}
      onClick={url ? undefined : onPick}
      title={url ? "กดดูรูปเต็มจอ" : "กดเพื่อใส่รูปนักแสดงเอง เลือกรูปจากเครื่องแล้วครอป"}
    >
      {url ? (
        // ปุ่มมุมขยายเต็มจอ สีจากมุมรูป ตัวเดียวกับหน้ารายละเอียดไฟล์ กดตัวรูปก็ขยาย (BUGS ข้อ 584.218 584.219)
        <HoverBig src={url} noPop clickOpen name={name} className="dpbig javact-photo-hb">
          <img src={url} alt={name} draggable={false} />
        </HoverBig>
      ) : (
        <div className="javact-none">
          <Swap
            L={LuUser}
            c={
              <svg
                width="36"
                height="36"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6" />
              </svg>
            }
          />
          <span>กดเพื่อใส่รูปนักแสดง</span>
        </div>
      )}
    </div>
  );
}
