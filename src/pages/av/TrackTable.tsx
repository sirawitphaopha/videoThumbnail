/* ตารางแทร็กของหน้าเสียงและซับ หัวตารางกับปุ่มคืนเป็นไฟล์เดิม · แถวแทร็กอยู่ TrackRow แถวไฟล์แนบกับ Chapter อยู่ OtherRows
   แยกจาก AvPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 2) เนื้อโค้ดยกมาทั้งก้อน */
import InfoTip from "../../components/InfoTip";
import { IbUndo } from "../../components/icons";
import { BUSY, MAIN_TIP } from "./parts";
import type { AvCtx } from "./avCtx";
import OtherRows from "./OtherRows";
import TrackRow from "./TrackRow";
import { trackDetail } from "./TrackSettings";
import { fillTip, tip } from "../../lib/tips";

export default function TrackTable({ pg }: { pg: AvCtx }) {
  const { changed, counts, method, resetEdits, tracks, working } = pg;
  const detail = trackDetail(pg);
  return (
    <>
      {/* ตารางแทร็ก */}
      <div className="card">
        <h3 style={{ justifyContent: "space-between" }}>
          <span>{method === "extract" ? "แทร็กในหนัง ติ๊กชิ้นที่จะแยก" : "แทร็กในไฟล์ใหม่ เรียงตามลำดับ"}</span>
          <span className="row8" style={{ flexWrap: "nowrap" }}>
            {/* สูง 24 เท่าหัวตาราง ปุ่มโผล่แล้วตารางไม่ขยับ */}
            {method !== "extract" && changed && (
              <button
                type="button"
                className={"btn btn-xs " + (working ? "btn-wait" : "btn-ghost")}
                style={{ height: 24, gap: 5 }}
                aria-disabled={working || undefined}
                title={working ? BUSY : "เอาไฟล์ที่เพิ่ม ปก ฟอนต์ และที่แก้ในตารางออกทั้งหมด ไฟล์หนังยังอยู่"}
                onClick={resetEdits}
                data-reset-edits
              >
                <IbUndo size={14} />
                คืนเป็นไฟล์เดิม
              </button>
            )}
            <span className="small" style={{ fontWeight: 400 }} data-counts>
              ภาพ {counts.video} เสียง {counts.audio} ซับ {counts.subs}
              {counts.out ? ` เอาออก ${counts.out}` : ""}
            </span>
          </span>
        </h3>
        <div className="tracks" role="list" aria-label="แทร็กในไฟล์ใหม่">
          <div className="trk head">
            <span></span>
            <span></span>
            <span>ชนิด</span>
            <span>แทร็กและชื่อแทร็ก</span>
            <span>ภาษา</span>
            <span style={{ textAlign: "center" }}>
              หลัก
              <span className="hd-tip">
                {/* คนอาจเข้าใจว่าวงกลมคือปุ่มติ๊กเลือกแทร็ก (BUGS ข้อ 66 พี่กันสั่ง 12 พ.ย. 2569 "ใส่ ปุ่มรายละเอียดหน่อย เพราะคนน่าจะสับสนกับปุ่มเลือก") */}
                <InfoTip title="แทร็กหลักคืออะไร" tip={fillTip(tip("TrackTable.main"), { main: MAIN_TIP })} />
              </span>
            </span>
            <span style={{ textAlign: "center", width: 118 }}>ดีเลย์ (ms)</span>
            <span className="trk-naword trk-hd" aria-label="แปลง">
              <i aria-hidden="true">ไม่แปลง</i>
              <span>แปลง</span>
            </span>
            <span></span>
          </div>
          {tracks.map((t, i) => (
            <TrackRow key={t.key} pg={pg} t={t} i={i} detail={detail} />
          ))}
          <OtherRows pg={pg} />
        </div>
      </div>
    </>
  );
}
