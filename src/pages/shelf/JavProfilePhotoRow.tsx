/* แถวรูปโปรไฟล์ในหน้าต่างตรวจทีละคน ขึ้นรูปที่อ่านได้กับช่องติ๊ก ผู้ใช้เลือกเองว่าจะเก็บไหม (BUGS ข้อ 584.213 พี่กัน "ตรงนี้ก็ควรขึ้นรูแด้วย เเล้วให้ผู้ใช้เลือกเอาว่าจะเอาไหม")
   หน้าจอแสดงรูปจากเว็บตรงไม่ได้ (กฎความปลอดภัย img-src) โหลดลงแคชก่อนด้วยคำสั่งเดียวกับหน้าดึงล่าสุด ไม่เก็บเป็นรูปของคนนี้จนกว่าจะบันทึก */
import { useEffect, useState } from "react";
import HoverBig from "../../components/HoverBig";
import { javApi, thumbUrl } from "../../lib/api";
import { useOnChange } from "../../lib/useOnChange";

/** กุญแจแคชจากลิงก์รูป ตัวอักษรกับขีดเท่านั้น */
const keyOf = (url: string) => {
  let h = 0;
  for (const c of url) h = (h * 31 + c.charCodeAt(0)) | 0;
  return `PROFILE-${(h >>> 0).toString(16)}`;
};

export default function JavProfilePhotoRow(p: { url: string; on: boolean; onToggle: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  useOnChange([p.url], () => {
    setSrc(null);
    setBad(false);
  });
  useEffect(() => {
    let live = true;
    void javApi
      .latestThumb(p.url, keyOf(p.url))
      .then((path) => {
        if (live) setSrc(thumbUrl(path));
      })
      .catch(() => {
        if (live) setBad(true);
      });
    return () => {
      live = false;
    };
  }, [p.url]);
  return (
    <label className={"jprof-row" + (p.on ? " on" : "")} data-profile-row="photo">
      <input type="checkbox" checked={p.on} onChange={p.onToggle} />
      <span className="jprof-k">รูปโปรไฟล์</span>
      <span className="jprof-v jprof-photo">
        {src ? (
          // ใช้ตัวรูปขยายเดิมของโปรแกรม ปุ่มมุมรูปสีคำนวณจากสีมุมรูป กดรูปขยายเต็มจอ (BUGS ข้อ 584.216.2)
          <span onClick={(e) => e.preventDefault()}>
            <HoverBig src={src} noPop clickOpen name="รูปโปรไฟล์">
              <img src={src} alt="" draggable={false} className="jprof-photo-img" />
            </HoverBig>
          </span>
        ) : (
          <span className="jprof-photo-wait">{bad ? "โหลดรูปตัวอย่างไม่ได้ บันทึกยังเก็บรูปได้" : "กำลังโหลดรูป"}</span>
        )}
        <span className="jprof-photo-side">
          <span className="small">เก็บเป็นรูปหนึ่งของคนนี้ ยังไม่มีรูปหลักตั้งให้ใช้เลย</span>
        </span>
      </span>
    </label>
  );
}
