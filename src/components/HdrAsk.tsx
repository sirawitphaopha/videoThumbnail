/* หน้าต่างถามก่อนบันทึกเฟรมของหนัง HDR หรือ 10 บิต (BUGS ข้อ 170.5 ④ · lib/hdrAsk.ts)
   ชนิดไฟล์ที่ตั้งเป็น HEIC อยู่แล้ว หรือเคยตอบหนังเรื่องนี้แล้ว ไม่ถาม ตอบให้ทันที
   เปลี่ยนเป็น HEIC เก็บ HDR ได้ เฉพาะหนังเรื่องนี้ · ไม่เปลี่ยน บันทึกตามชนิดที่ตั้งไว้เป็นภาพธรรมดา 8 บิต สีไม่ซีด · คำตอบจำไว้ในค่าตั้ง เปลี่ยนได้ในหน้าตั้งค่าหัวข้อเฟรม */
import { useEffect } from "react";
import Dialog from "./Dialog";
import { CardIcon, Phr } from "./ui";
import { FRAME_IMG_DEFAULT, type FrameImg } from "../lib/api";
import { useSettings } from "../lib/settings";
import { finishHdr, richDecide, useHdrReq } from "../lib/hdrAsk";

export default function HdrAsk() {
  const req = useHdrReq();
  const { settings, update } = useSettings();
  const fi: FrameImg = { ...FRAME_IMG_DEFAULT, ...settings?.frameImg };
  const decided = req ? richDecide(req.color, fi.format, fi.hdrPick?.[req.key], fi.png16 !== false) : null;
  useEffect(() => {
    if (req && decided && decided !== "ask") finishHdr(decided);
  }, [req, decided]);
  if (!req || decided !== "ask") return null;
  const answer = (pick: "heic" | "sdr") => {
    void update({ frameImg: { ...fi, hdrPick: { ...fi.hdrPick, [req.key]: pick } } });
    finishHdr(pick === "heic" ? { format: "heic", hdr: true } : { hdr: false });
  };
  const what = req.color.hdr ? "HDR" : `${req.color.bits} บิต`;
  return (
    <Dialog
      open
      onClose={() => finishHdr(null)}
      kind="work"
      width={520}
      title={`หนังเรื่องนี้เป็นภาพ ${what} จะบันทึกเป็น HEIC ไหม`}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => answer("sdr")} data-hdr-keep>
            ไม่เปลี่ยน บันทึกเป็น {fi.format.toUpperCase()}
          </button>
          <button type="button" className="btn btn-main" onClick={() => answer("heic")} data-hdr-heic>
            เปลี่ยนเป็น HEIC
          </button>
        </>
      }
    >
      <div data-hdr-ask={req.key}>
        <div className="stat info" style={{ marginTop: 0 }}>
          <CardIcon kind="info" />
          <div>
            <Phr>{`เก็บสี ${what} ได้ในไฟล์ HEIC หรือ PNG 16 บิต (ตั้งชนิดไฟล์เป็น PNG ในหน้าตั้งค่าหัวข้อเฟรม)\nถ้าไม่เปลี่ยน ภาพจะเป็นภาพธรรมดา 8 บิตที่แปลงสีให้แล้ว เปิดได้ทุกที่`}</Phr>
          </div>
        </div>
        {/* ชื่อไฟล์อยู่บรรทัดของตัวเอง ตัดบรรทัดในชื่อได้ ไม่อยู่กลางประโยค (BUGS ข้อ 181 เดิมชื่อยาวตกบรรทัดทั้งก้อน บรรทัดบนเหลือคำไทยไม่กี่คำแล้วโดนกระจายจนถ่าง) */}
        <div
          className="small hdr-file"
          style={{ marginTop: 8, wordBreak: "break-all", textAlign: "left", color: "var(--txt2)" }}
          title={req.name}
          data-hdr-file
        >
          {req.name}
        </div>
        {/* บรรทัดเดียว (BUGS ข้อ 181.1 "เอาเเค่บรรทัดเดียว") */}
        <div className="small" style={{ marginTop: 4 }} data-hdr-note>
          <Phr>{"โปรแกรมจำคำตอบไว้เฉพาะเรื่องนี้ ครั้งหน้าไม่ถามซ้ำ"}</Phr>
        </div>
      </div>
    </Dialog>
  );
}
