/* หน้าต่างซ้อนของหน้าเสียงและซับ · เครื่องมืออยู่ AvToolDialogs ถามก่อนลบอยู่ AvAskDelete ไฟล์นี้ถามเรื่องซับ VTT กับหยุดงาน
   แยกจาก AvPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 2) แบ่งอีกรอบ (ข้อ 840.1) */
import Dialog from "../../components/Dialog";
import { IbBack, IcMix } from "../../components/icons";
import { Phr } from "../../components/ui";
import AvAskDelete from "./AvAskDelete";
import AvToolDialogs from "./AvToolDialogs";
import FontAsk from "./FontAsk";
import { baseName } from "./parts";
import { StopDialog } from "./RunCard";
import type { AvCtx } from "./avCtx";

export default function AvDialogs({ pg }: { pg: AvCtx }) {
  const { askStop, askVtt, av, pct, pressStart, run, setAskStop, setAskVtt, vtts } = pg;
  return (
    <>
      <AvToolDialogs pg={pg} />
      {/* ก่อนรวม บอกว่าซับ VTT จะแปลงเป็น SRT (พี่กันสั่ง 7 พ.ย. 2569 *"ระบบจะต้องบอกด้วยนะ ว่าก่อนจะรวม ระบบจะ แปลง vtt เป็น srt เป็น popup ขึ้นก็ได้"*) */}
      <Dialog
        open={askVtt}
        onClose={() => setAskVtt(false)}
        title="ก่อนรวม โปรแกรมจะแปลงซับ VTT เป็น SRT"
        actions={
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskVtt(false)}>
              <IbBack size={15} />
              ย้อนกลับ
            </button>
            <button
              type="button"
              className="btn btn-main btn-sm"
              onClick={() => {
                setAskVtt(false);
                pressStart(1);
              }}
              data-vtt-ok
            >
              <IcMix size={15} />
              แปลงแล้วรวมต่อ
            </button>
          </>
        }
      >
        <div style={{ fontSize: 14, lineHeight: 1.6 }} data-vtt-dialog>
          {vtts.map((t) => (
            <div key={t.key}>
              <b style={{ overflowWrap: "anywhere" }}>{baseName(t.src)}</b> → SRT
            </div>
          ))}
          <div style={{ marginTop: 6 }}>
            <Phr>MKV เก็บซับ VTT ได้ แต่โปรแกรมเล่นหลายตัว (mpv และตัวที่ใช้ ffmpeg) ยังอ่านไม่ได้ ซับจะไม่ขึ้น</Phr>
          </div>
          <div>
            <Phr>แปลงเป็น SRT แล้วข้อความกับเวลาเหมือนเดิม หายแค่ตำแหน่งบนจอที่ VTT ตั้งไว้ และไฟล์ VTT เดิมในเครื่องไม่ถูกแก้</Phr>
          </div>
        </div>
      </Dialog>
      <FontAsk pg={pg} />
      <AvAskDelete pg={pg} />
      <StopDialog
        open={askStop && !(run.state === "working" && run.progress?.final)}
        pct={pct}
        name={av.runMovie}
        onClose={() => setAskStop(false)}
      />
    </>
  );
}
