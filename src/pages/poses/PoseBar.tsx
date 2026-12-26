/* แถบจำนวนครั้งของท่า สีของท่านั้น ยาวตามสัดส่วนกับท่าที่มากสุดในรายการ (BUGS ข้อ 1232) · ใช้ในแดชบอร์ดกับหน้านักแสดง */
import { poseColor } from "../../lib/tagging/poseColors";
import "../../styles/poses/bar.css";

export default function PoseBar({ pose, times, most }: { pose: string; times: number; most: number }) {
  const look = { "--w": `${(times / Math.max(1, most)) * 100}%`, "--pose": poseColor(pose) };
  return <i className="pb-bar" style={look as object} aria-hidden="true" />;
}
