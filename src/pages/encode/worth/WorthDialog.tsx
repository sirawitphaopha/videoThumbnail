/* หน้าต่างหาเรื่องที่แปลงแล้วคุ้ม ไล่หนังของคลังหนึ่ง เรียงตามที่น่าจะได้คืนมากสุด ติ๊กแล้วใส่คิวเอง (แผน encode ชั้น 4.3 · รายงานข้อ 18.5.9)
   เปิดที่คลังทั่วไปเสมอ คลังผู้ใหญ่ต้องกดเลือก · ใส่คิวแล้วหน้าต่างยังเปิดอยู่ เลือกต่อได้ */
import Dialog from "../../../components/Dialog";
import { IbCross, IbTick, IbUncheck, IcInfo, IcPlus, IcRefresh } from "../../../components/icons";
import { IcCap, IcFilmRoll, IcFound } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import { CardIcon, Keep, Phr } from "../../../components/ui";
import { gainText, sumGain } from "../../../lib/encode/worth";
import { tip } from "../../../lib/tips";
import type { EncodePg } from "../useEncodePage";
import { useWorth, type WorthPg } from "./useWorth";
import WorthHead from "./WorthHead";
import WorthTable, { SkelWorth } from "./WorthTable";

export default function WorthDialog({ pg, onClose }: { pg: EncodePg; onClose: () => void }) {
  const w = useWorth(pg),
    { view, rows } = w;
  return (
    <Dialog
      open
      onClose={onClose}
      width={1180}
      height="calc(100vh - 48px)"
      title={
        <span className="enc-dlgt">
          <IcFound size={17} />
          เรื่องที่แปลงแล้วน่าจะคุ้ม
          <InfoTip title="หาเรื่องที่คุ้ม" tip={tip("encode.worth")} />
        </span>
      }
      actions={<Acts w={w} onClose={onClose} />}
    >
      <div className="enc-dlg worth" data-worth data-enc-dlg="worth" data-state={view.state}>
        <WorthHead pg={pg} w={w} />
        {view.state === "load" && <SkelWorth />}
        {view.state === "done" &&
          (rows.length ? <WorthTable w={w} /> : <Nothing skipped={view.worth.skipped.length > 0} />)}
        {view.state === "fail" && (
          <div className="stat bad" role="alert" data-worth-fail>
            <CardIcon kind="bad" />
            <div>
              <b>{view.problem.title}</b>
              <Phr>{view.problem.detail.join("  ")}</Phr>
              <button type="button" className="enc-link bad" onClick={w.retry} data-worth-retry>
                <IcRefresh size={13} />
                ลองอ่านใหม่
              </button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

const Nothing = ({ skipped }: { skipped: boolean }) => (
  <div className="worth-none" data-worth-none>
    <span className="worth-badge">{skipped ? <IbTick size={26} /> : <IcFilmRoll size={26} />}</span>
    <b>{skipped ? "ไม่มีเรื่องที่แปลงแล้วคุ้ม" : "ไม่มีหนังในคลังนี้"}</b>
    <span>{skipped ? "เรื่องในคลังนี้แปลงแล้วได้ที่คืนน้อย หรือแปลงไม่ได้ตามเหตุข้างบน" : "เพิ่มโฟลเดอร์หนังในหน้าตั้งค่าก่อน"}</span>
  </div>
);

const FACES = ["ใส่คิว 000 เรื่อง", "กำลังใส่คิว…"];
function Acts({ w, onClose }: { w: WorthPg; onClose: () => void }) {
  const { chosen, busy } = w,
    n = chosen.length,
    why = busy ? "กำลังใส่คิว" : n ? null : "ติ๊กเลือกเรื่องที่จะแปลงก่อน";
  return (
    <>
      <span className="worth-sum" role="status" data-worth-sum>
        {n ? <IcCap size={15} /> : <IcInfo size={15} />}
        {n ? (
          <span>
            <b>เลือก {n} เรื่อง</b> น่าจะได้คืนรวมราว {gainText(sumGain(chosen))}
          </span>
        ) : (
          <span>ยังไม่ได้เลือกเรื่อง กดที่แถวเพื่อเลือก</span>
        )}
      </span>
      {n > 0 && (
        <button type="button" className="enc-link" onClick={w.clear} data-worth-clear>
          <IbUncheck size={13} />
          เลิกเลือก
        </button>
      )}
      <button type="button" className="btn btn-ghost" onClick={onClose} data-worth-close>
        <IbCross size={14} />
        ปิด
      </button>
      <button
        type="button"
        className={"btn " + (why ? "btn-wait" : "btn-main")}
        aria-disabled={!!why || undefined}
        title={why ?? "ใส่คิวไว้เฉย ๆ ยังไม่เริ่มแปลง"}
        onClick={() => !why && void w.add()}
        data-worth-add
      >
        <Keep all={FACES} icon={<IcPlus size={15} />}>
          {busy ? FACES[1] : n ? `ใส่คิว ${n} เรื่อง` : "ใส่คิว"}
        </Keep>
      </button>
    </>
  );
}
