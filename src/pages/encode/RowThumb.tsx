/* ภาพหน้าแถวในคิว ปกจากชั้น ไม่มีปกใช้ภาพจากหนัง (BUGS ข้อ 1069) · ภาพดึงเฉพาะแถวที่เห็น ทีละสองเรื่อง (lib/frames.ts) */
import { IcFrames } from "../../components/icons";
import { thumbUrl, type EncodeItem, type Movie } from "../../lib/api";
import { useMovieFrame } from "../../lib/frames";

export default function RowThumb({ it, cover }: { it: EncodeItem; cover: string | null }) {
  // ตัวดึงภาพใช้แค่ที่อยู่ ขนาด และความยาว
  const film = { path: it.job.src, size: it.source?.size ?? 0, duration: it.source?.duration ?? 0, missing: false };
  const { url, ref } = useMovieFrame(film as Movie, !cover && !!it.source);
  const src = thumbUrl(cover ?? url);
  return (
    <span className="encthumb" ref={ref}>
      {src ? <img className={cover ? "cover" : "frame"} src={src} alt="" draggable={false} /> : <IcFrames size={18} />}
    </span>
  );
}
