/* รูปของท่า รูปจากวิดีโอหรือภาพวาดตามที่ตั้งไว้ (BUGS ข้อ 1232 · แผนใหญ่ข้อ 1.90) · ยังไม่มีรูปขึ้นไอคอนชั่วคราวของท่านั้น
   ใช้ทุกที่ที่แสดงท่า เมนูท่า แดชบอร์ด และเส้นเวลาของหน้าดูหนัง */
import { PoseIcon } from "../../components/icons/poses";
import { thumbUrl } from "../../lib/api";
import { useFace, useShown, type Face } from "../../lib/poses/faces";
import { poseColor } from "../../lib/tagging/poseColors";
import "../../styles/poses/face.css";

type FaceProps = {
  pose: string;
  /** ที่อยู่ภาพวาดที่ใส่ไว้ */
  art?: string;
  mode: "video" | "drawing";
  /** เฟรมที่ใช้เป็นรูปจากวิดีโอ ยังไม่มีฉากเป็น null */
  face: Face | null;
  icon?: number;
};
export default function PoseFace({ pose, art, mode, face, icon = 34 }: FaceProps) {
  const drawing = mode === "drawing",
    shot = useFace(drawing ? null : face),
    { url, onError } = useShown(drawing ? thumbUrl(art ?? null) : shot.url);
  return (
    <span
      ref={shot.ref}
      className={"ps-face" + (url === undefined ? " skel" : url ? "" : " icon")}
      style={{ "--pose": poseColor(pose) } as object}
      data-ps-face={url ? mode : url === undefined ? "wait" : "icon"}
    >
      {url ? (
        <img src={url} alt="" draggable={false} onError={onError} />
      ) : (
        url === null && <PoseIcon pose={pose} size={icon} />
      )}
    </span>
  );
}
