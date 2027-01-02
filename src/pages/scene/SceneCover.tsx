/* หน้าปกฉาก ยังทำไม่เสร็จเป็นโครงจาง เปิดไม่ได้เป็นรูปฟิล์ม (BUGS ข้อ 1112) */
import { useState } from "react";
import { IcFrames } from "../../components/icons";
import { thumbUrl, type SavedScene } from "../../lib/api";
import { faceAt } from "../../lib/poses/asScene";
import { useFace, useShown } from "../../lib/poses/faces";

const Lost = ({ why }: { why?: string }) => (
  <span className="sp-cover lost" title={why} role={why && "img"} aria-label={why}>
    <IcFrames size={16} />
  </span>
);
/** ช่วงจากหน้าติดแท็กไม่มีหน้าปกเก็บไว้ ถอดจากหนังเมื่อเห็นบนจอ (BUGS ข้อ 1232) */
function SpanCover({ s, at }: { s: SavedScene; at: number }) {
  const shot = useFace(s.here ? { path: s.file.path, at } : null),
    { url, onError } = useShown(shot.url);
  if (url === null) return <Lost />;
  if (url === undefined) return <span ref={shot.ref} className="sp-cover skel" aria-label="กำลังทำหน้าปก" />;
  return <img className="sp-cover" src={url} alt="" draggable={false} onError={onError} />;
}

export default function SceneCover({ s }: { s: SavedScene }) {
  const at = faceAt(s);
  return at === null ? <KeptCover s={s} /> : <SpanCover s={s} at={at} />;
}
function KeptCover({ s }: { s: SavedScene }) {
  const [bad, setBad] = useState<string | null>(null),
    url = thumbUrl(s.cover?.path ?? null);
  // ทำไม่ได้ต้องไม่เป็นโครงจางค้างเหมือนยังทำอยู่ (BUGS ข้อ 1534)
  if (!url && s.flaw) return <Lost why={"ทำหน้าปกไม่ได้ กดเลือกให้เพื่อลองใหม่ " + s.flaw} />;
  if (!url) return <span className="sp-cover skel" aria-label="กำลังทำหน้าปก" />;
  if (url === bad) return <Lost />;
  return <img className="sp-cover" src={url} alt="" draggable={false} onError={() => setBad(url)} />;
}
