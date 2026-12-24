/* แผงรวมฉาก แทนรายชื่อฉากในแผงขวาระหว่างรวม (BUGS ข้อ 1112 · มอคอัป docs/mockups/scene-page.html กรอบ 3 กับ 4)
   เล่นต่อกันได้โดยไม่สร้างไฟล์ บันทึกเป็นรายการไว้เล่นซ้ำ หรือรวมเป็นไฟล์เดียว · ฟอร์มข้างล่างสูงเท่าเดิมทุกสภาพ */
import { IbCross, IbMerge, IbPlay, IbPlayLine, IbStop } from "../../../components/icons";
import { Keep } from "../../../components/ui";
import { useEscClose } from "../../../lib/popup";
import "../../../styles/encode.css";
import "../../../styles/scene/anim.css";
import "../../../styles/scene/make.css";
import "../../../styles/scene/join.css";
import type { SceneGo } from "../ScenePage";
import { RowSkeleton } from "../SceneSkeleton";
import type { ScenePg } from "../useScenePage";
import JoinForm from "./JoinForm";
import JoinRows from "./JoinRows";
import { useJoin } from "./useJoin";

export default function JoinPanel({ pg, go }: { pg: ScenePg; go: SceneGo }) {
  const jp = useJoin(pg),
    { join, row, work } = jp,
    { scenes, list } = join,
    playing = !!row.now,
    canPlay = scenes.some((s) => s.here),
    close = () => {
      if (playing) row.stop();
      join.close();
    };
  // Esc ระหว่างรวมคือหยุด กดอีกครั้งจึงปิด
  useEscClose(true, work.busy ? work.stop : close);
  return (
    <div className="sj-panel" data-sc-join={list?.id ?? ""}>
      <div className="sp-phead">
        <b>
          {list ? <IbPlayLine size={16} /> : <IbMerge size={16} />}
          {list ? `รายการ ${scenes.length} ฉาก` : `รวม ${scenes.length} ฉาก`}
        </b>
        <span className="sj-heads">
          <button
            type="button"
            className={"btn btn-ghost btn-sm" + (canPlay ? "" : " an-off") + (playing ? " on" : "")}
            aria-pressed={playing}
            aria-disabled={!canPlay || undefined}
            title={playing ? "หยุดเล่นต่อกัน" : canPlay ? "เล่นทุกฉากต่อกันตามลำดับ ไม่สร้างไฟล์" : "ไม่มีฉากที่หาไฟล์หนังเจอ"}
            onClick={() => canPlay && (playing ? row.stop() : row.play())}
            data-sc-play
          >
            <Keep all={["เล่นต่อกัน", "หยุดเล่น"]} icon={playing ? <IbStop size={12} /> : <IbPlay size={13} />}>
              {playing ? "หยุดเล่น" : "เล่นต่อกัน"}
            </Keep>
          </button>
          <button
            type="button"
            className={"icon-btn" + (work.busy ? " an-off" : "")}
            aria-label="กลับไปรายชื่อฉาก"
            title={work.busy ? "กำลังรวมอยู่ กดหยุดก่อน" : "กลับไปรายชื่อฉาก"}
            aria-disabled={work.busy || undefined}
            onClick={() => !work.busy && close()}
            data-sc-close
          >
            <IbCross size={15} />
          </button>
        </span>
      </div>
      {join.waiting ? <RowSkeleton /> : <JoinRows jp={jp} />}
      <JoinForm jp={jp} go={go} />
    </div>
  );
}
