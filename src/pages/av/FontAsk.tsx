/* ถามก่อนรวมเมื่อหาไฟล์ฟอนต์ที่ซับ ASS ใช้ไม่เจอ (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 170)
   รวมไปแล้วค่อยรู้ว่าซับหน้าตาไม่เหมือนเดิม ต้องรวมใหม่ทั้งไฟล์ */
import Dialog from "../../components/Dialog";
import { IbBack, IcFile, IcMix } from "../../components/icons";
import { Phr } from "../../components/ui";
import { pickFonts } from "../../lib/api";
import type { AvCtx } from "./avCtx";

export default function FontAsk({ pg }: { pg: AvCtx }) {
  const { addFonts, askFonts, lostFonts, pressStart, setAskFonts } = pg;
  const close = () => setAskFonts(false);
  const none = !lostFonts.length;
  return (
    <Dialog
      open={askFonts}
      onClose={close}
      title={none ? "ฟอนต์ครบแล้ว" : `หาไฟล์ฟอนต์ของซับ ASS ไม่เจอ ${lostFonts.length} แบบ`}
      width={520}
      actions={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={close}>
            <IbBack size={15} />
            ย้อนกลับ
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={async () => {
              const f = await pickFonts();
              if (f.length) await addFonts(f);
            }}
            data-font-ask-pick
          >
            <IcFile size={15} />
            เลือกไฟล์ฟอนต์
          </button>
          <button
            type="button"
            className="btn btn-main btn-sm"
            onClick={() => {
              close();
              pressStart(2);
            }}
            data-font-ask-ok
          >
            <IcMix size={15} />
            {none ? "รวมต่อ" : "รวมโดยไม่มีฟอนต์นี้"}
          </button>
        </>
      }
    >
      <div className="fontask" data-font-ask>
        {lostFonts.map((n) => (
          <div key={n}>
            <b>{n}</b>
          </div>
        ))}
        <div>
          <Phr>
            {none
              ? "ฟอนต์ที่เลือกจะฝังไปกับไฟล์ใหม่"
              : "ฟอนต์นี้ไม่มีในไฟล์หนังและไม่ได้ลงไว้ในเครื่อง โปรแกรมเล่นจะใช้ฟอนต์อื่นแทน ตำแหน่งและความกว้างของซับอาจเปลี่ยน"}
          </Phr>
        </div>
      </div>
    </Dialog>
  );
}
