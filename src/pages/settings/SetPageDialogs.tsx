/* หน้าต่างกลางของหน้าตั้งค่า ยืนยันเอาโฟลเดอร์ออก และวิธีลง Icaros (แยกจาก SetThanks.tsx BUGS ข้อ 726) */
import Dialog from "../../components/Dialog";
import { IbTrash } from "../../components/icons";
import { Phr } from "../../components/ui";
import { api } from "../../lib/api";
import type { SetOpen } from "./setCtx";

export default function SetPageDialogs({ pg }: { pg: SetOpen }) {
  const { icarosHelp, removeFolder, removing, setIcarosHelp, setRemoving, toast } = pg;
  return (
    <>
      <Dialog
        open={removing != null}
        onClose={() => setRemoving(null)}
        kind="work"
        confirm
        title={
          <>
            เอา <span style={{ wordBreak: "break-all" }}>{removing}</span> <span className="nw">ออกจากชั้น</span>
          </>
        }
        actions={
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRemoving(null)}>
              ยกเลิก
            </button>
            <button
              type="button"
              className="btn btn-bad btn-sm"
              onClick={() => removing && removeFolder(removing)}
              data-confirmremove
            >
              <IbTrash size={15} />
              เอาออกจากชั้น
            </button>
          </>
        }
      >
        <div style={{ fontSize: 14, lineHeight: 1.6 }}>
          <Phr>หนังในโฟลเดอร์นี้จะหายจากชั้นวาง แต่ไฟล์ในเครื่องยังอยู่ครบ ไม่ถูกลบ</Phr>
          <br />
          เพิ่มโฟลเดอร์กลับมาเมื่อไหร่ก็ได้
        </div>
      </Dialog>
      <Dialog
        open={icarosHelp}
        onClose={() => setIcarosHelp(false)}
        kind="menu"
        title="วิธีลง Icaros"
        actions={
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIcarosHelp(false)}>
              ปิด
            </button>
            <button
              type="button"
              className="btn btn-main btn-sm"
              onClick={() =>
                api.openIcarosPage().catch((e) => toast({ kind: "bad", title: "เปิดหน้าเว็บไม่ได้", detail: String(e) }))
              }
              data-openicaros
            >
              เปิดหน้าเว็บ Icaros
            </button>
          </>
        }
      >
        <div className="small">
          <Phr>ลงครั้งเดียวแล้วไอคอนไฟล์ MKV ในหน้าต่างโฟลเดอร์จะเป็นโปสเตอร์ ถ้าไม่ลงก็ยังใช้โปรแกรม Medikammer ได้ครบ</Phr>
        </div>
        <ol className="steps">
          <li>กดปุ่มข้างล่าง เปิดหน้าเว็บของผู้พัฒนา Icaros แล้วโหลดตัวติดตั้ง</li>
          <li>ติดตั้ง แล้วเปิดโปรแกรม Icaros Config</li>
          <li>กดเปิดการสร้างภาพตัวอย่าง (Thumbnailing) และดูว่ามี mkv อยู่ในรายการ</li>
          <li>กลับมาที่นี่ กดตรวจเครื่องมือใหม่ ป้ายจะเปลี่ยนเป็นลงแล้ว</li>
        </ol>
      </Dialog>
    </>
  );
}
