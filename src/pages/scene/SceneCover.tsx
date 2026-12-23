/* หน้าปกฉาก ยังทำไม่เสร็จเป็นโครงจาง เปิดไม่ได้เป็นรูปฟิล์ม (BUGS ข้อ 1112) */
import { useState } from "react";
import { IcFrames } from "../../components/icons";
import { thumbUrl, type SavedScene } from "../../lib/api";

export default function SceneCover({ s }: { s: SavedScene }) {
  const [bad, setBad] = useState<string | null>(null),
    url = thumbUrl(s.cover?.path ?? null);
  if (!url) return <span className="sp-cover skel" aria-label="กำลังทำหน้าปก" />;
  if (url === bad)
    return (
      <span className="sp-cover lost">
        <IcFrames size={16} />
      </span>
    );
  return <img className="sp-cover" src={url} alt="" draggable={false} onError={() => setBad(url)} />;
}
