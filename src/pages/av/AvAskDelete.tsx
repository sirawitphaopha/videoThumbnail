/* ถามก่อนลบไฟล์เดิมหลังรวมไฟล์ ยืนยัน 2 ขั้น
   แยกจาก AvDialogs.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) เนื้อโค้ดเดิม */
import Dialog from "../../components/Dialog";
import { IbBack, IbNext } from "../../components/icons";
import { CardIcon, Phr } from "../../components/ui";
import { fmtSize } from "../../lib/format";
import { baseName } from "./parts";
import type { AvCtx } from "./avCtx";

export default function AvAskDelete({ pg }: { pg: AvCtx }) {
  const { askDelete, setAskDelete, start } = pg;
  const movie = pg.movie!;
  const noCheck = !(pg.settings?.checkOutputAfter ?? true);
  return (
    <>
      {/* ลบไฟล์เดิม ยืนยัน 2 ขั้น (แบบหน้าใส่โปสเตอร์) · กดนอกหน้าต่างไม่ปิด */}
      <Dialog
        open={askDelete === 1}
        onClose={() => setAskDelete(0)}
        title="ลบไฟล์เดิมหลังตรวจผ่าน (ขั้นที่ 1 จาก 2)"
        actions={
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskDelete(0)}>
              ยกเลิก
            </button>
            <button type="button" className="btn btn-main btn-sm" onClick={() => setAskDelete(2)}>
              <IbNext size={15} />
              ถัดไป
            </button>
          </>
        }
      >
        {/* ปิดการตรวจไฟล์ใหม่ไว้ ฝั่ง Rust ไม่ลบ ย้ายไปโฟลเดอร์ไฟล์เดิมแทน (outfile.rs finish_output · AUDIT ข้อ 83 · เดิมหน้าต่างบอกเรื่องถังขยะทุกครั้ง) */}
        {noCheck && (
          <div className="stat warn" style={{ marginBottom: 10 }} data-delete-nocheck>
            <CardIcon kind="warn" />
            <div>
              <b>ตอนนี้ปิดการตรวจไฟล์ใหม่หลังรวมไว้</b>
              <Phr>ไฟล์เดิมจะไม่ลงถังขยะ แต่ย้ายไปโฟลเดอร์ไฟล์เดิมแทน เปิดการตรวจได้ที่หน้าตั้งค่า หัวข้อใส่โปสเตอร์</Phr>
            </div>
          </div>
        )}
        <div style={{ fontSize: 14, lineHeight: 1.6 }}>
          <Phr>
            {noCheck ? "เมื่อรวมเสร็จ ไฟล์เดิมจะถูกย้ายไปโฟลเดอร์ไฟล์เดิม" : "เมื่อไฟล์ใหม่ตรวจผ่าน ไฟล์เดิมจะถูกย้ายไปถังขยะของ Windows"}
          </Phr>
          <br />
          <b>{baseName(movie.path)}</b> ขนาด <span className="nw">{fmtSize(movie.size)}</span>
          {!noCheck && (
            <>
              <br />
              <Phr>ถ้าไฟล์ใหม่ตรวจไม่ผ่าน ไฟล์เดิมไม่ถูกลบ</Phr>
            </>
          )}
        </div>
      </Dialog>
      <Dialog
        open={askDelete === 2}
        onClose={() => setAskDelete(1)}
        title="ยืนยันอีกครั้ง (ขั้นที่ 2 จาก 2)"
        splitActions
        actions={
          <>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                setAskDelete(0);
                start();
              }}
            >
              ยืนยันลบ
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskDelete(1)}>
              <IbBack size={15} />
              ย้อนกลับ
            </button>
          </>
        }
      >
        <div style={{ fontSize: 14, lineHeight: 1.6 }}>
          {noCheck ? (
            <>
              ย้ายไฟล์เดิม <b>{baseName(movie.path)}</b> <Phr>ไปโฟลเดอร์ไฟล์เดิมหลังรวมเสร็จ</Phr>
              <br />
              <Phr>ไฟล์ยังอยู่ในเครื่อง ไดรฟ์ไม่ได้ที่ว่างคืนจนกว่าจะลบเอง</Phr>
            </>
          ) : (
            <>
              ลบไฟล์เดิม <b>{baseName(movie.path)}</b> <Phr>หลังตรวจไฟล์ใหม่ผ่าน</Phr>
              <br />
              <Phr>กู้คืนได้จากถังขยะของ Windows จนกว่าจะล้างถังขยะ</Phr>
            </>
          )}
        </div>
      </Dialog>
    </>
  );
}
