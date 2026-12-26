/* ท่าที่เจอบ่อยของนักแสดงคนหนึ่ง ในหน้านักแสดง (BUGS ข้อ 1232 · แผนใหญ่ข้อ 1.33)
   เรื่องที่เล่นหลายคนนับเฉพาะช่วงที่เลือกชื่อไว้ · กดท่าแล้วไปคลังภาพที่กรองท่านั้น */
import { IcPose } from "../../components/icons/scene";
import { aliasKey } from "../../lib/actressAlias";
import { showScenesOf } from "../../lib/galleryTag";
import { usePoseBook } from "../../lib/poses/poseBook";
import { useActressPoses } from "../../lib/poses/useActressPoses";
import { usePoseStats } from "../../lib/poses/usePoseStats";
import PoseBar from "../poses/PoseBar";
import "../../styles/poses/actress.css";

const MOST = 6;
export default function ActressPoseBox({ name }: { name: string }) {
  const mine = useActressPoses(usePoseStats().stats).get(aliasKey(name)),
    { label } = usePoseBook();
  if (!mine) return null;
  const top = mine.poses.slice(0, MOST),
    more = mine.poses.length - top.length;
  return (
    <div className="pa-box" data-jav-act-poses>
      <h4>
        <IcPose size={14} />
        ท่าที่เจอบ่อย
        <small>{mine.times.toLocaleString("en-US")} ครั้ง</small>
      </h4>
      <ul>
        {top.map((p) => (
          <li key={p.main}>
            <button
              type="button"
              title={`ดูทุกฉากของท่า ${label(p.main)} ในคลังภาพ`}
              onClick={() => showScenesOf(p.main)}
              data-pa-pose={p.main}
            >
              <span>{label(p.main)}</span>
              <PoseBar pose={p.main} times={p.times} most={top[0]!.times} />
              <b>{p.times.toLocaleString("en-US")}</b>
            </button>
          </li>
        ))}
      </ul>
      {more > 0 && <small className="pa-more">และอีก {more} ท่า</small>}
    </div>
  );
}
