/* หน้าต่างที่ปุ่มอยู่คนละหัวข้อกัน ยืนยันเอาโฟลเดอร์ออก ย้ายที่เก็บรูปจับคู่ และวิธีลง Icaros
   🔴 วางไว้ระดับหน้าตั้งค่า นอก SecGroup ทุกอัน หัวข้อที่ปิดอยู่ไม่ถูกคิดใหม่ ฝังไว้ใต้หัวข้ออื่นแล้วกดปุ่มไม่ขึ้น (BUGS ข้อ 727.1) */
import Dialog from "../../components/Dialog";
import { IbTrash } from "../../components/icons";
import { Keep, Phr } from "../../components/ui";
import { api } from "../../lib/api";
import type { SetOpen } from "./setCtx";

export default function SetPageDialogs({ pg }: { pg: SetOpen }) {
  const { icarosHelp, removeFolder, removing, setIcarosHelp, setRemoving, toast } = pg;
  const { askMigrate, migrate, migrateCount, migrateProg, migrating, modeName, setAskMigrate } = pg;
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
        open={askMigrate}
        onClose={() => {
          if (!migrating) setAskMigrate(false);
        }}
        kind="work"
        confirm
        title={
          <>
            ย้าย <span className="nw">{migrateCount} เรื่อง</span>ไปแบบ {modeName}
          </>
        }
        actions={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                if (!migrating) setAskMigrate(false);
              }}
            >
              ยังไม่ย้าย
            </button>
            <button
              type="button"
              className={"btn " + (migrating ? "btn-wait" : "btn-main")}
              aria-disabled={migrating || undefined}
              data-link-migrate-ok
              onClick={migrate}
            >
              <Keep all={["กำลังย้าย 000 จาก 000 เรื่อง…", "ย้ายเลย"]}>
                {migrating
                  ? migrateProg
                    ? `กำลังย้าย ${migrateProg.done} จาก ${migrateProg.total} เรื่อง…`
                    : "กำลังย้าย…"
                  : "ย้ายเลย"}
              </Keep>
            </button>
          </>
        }
      >
        <div className="small" style={{ fontSize: 14, color: "var(--txt2)" }}>
          <div>
            <Phr>โปรแกรมทำไฟล์ใหม่ก่อน เมื่อสำเร็จแล้วจึงเอาของเก่าออก</Phr>
          </div>
          <div>
            <Phr>ของเก่าที่โปรแกรมคัดลอกไว้ย้ายลงถังขยะ ส่วนไฟล์ที่โปรแกรมไม่ได้สร้างจะไม่ถูกลบ</Phr>
          </div>
          <div>
            <Phr>เรื่องที่รูปต้นฉบับหายไปแล้วย้ายเป็นแบบจับคู่อย่างเดียวไม่ได้ จึงคงแบบเดิมไว้แล้วบอกให้รู้</Phr>
          </div>
          <div>ไฟล์หนังกับรูปต้นฉบับไม่ถูกแตะ</div>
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
