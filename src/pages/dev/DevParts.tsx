/* ห้องชิ้นส่วน · มีเฉพาะตอนทดสอบ (import.meta.env.DEV) เปิดด้วย #parts ต่อท้ายที่อยู่หน้า
   วางชิ้นส่วนกลางทุกแบบไว้หน้าเดียว ไว้วัดสี ขนาด ความโค้ง ตอนชี้ จากหน้าต่างจริงเทียบกับต้นแบบ (แผนขั้น 1 ตารางตรวจผล)
   ตัวติดตั้งจริงไม่มีหน้านี้ */
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useToast } from "../../components/Toasts";
import Dropdown from "../../components/Dropdown";
import { PartButtons, PartControls, PartSeg, PartStatus } from "./devSections";
import { inApp } from "../../lib/api/index";
import Dialog from "../../components/Dialog";

const SORTS = [
  { value: "name-asc", label: "ชื่อ ก–ฮ" },
  { value: "name-desc", label: "ชื่อ ฮ–ก" },
  { value: "year", label: "ปีที่ออกฉาย ใหม่ไปเก่า" },
  { value: "added", label: "เพิ่มเข้าชั้นล่าสุด" },
  { value: "size", label: "ขนาดไฟล์ ใหญ่ไปเล็ก" },
  { value: "status", label: "สภาพไฟล์ ที่เสียขึ้นก่อน" },
];

/** ค่าลองของห้องชิ้นส่วน */
export type DevPg = ReturnType<typeof useDevParts>;
export function useDevParts() {
  const toast = useToast();
  const [view, setView] = useState<"grid" | "table">("grid");
  const [size, setSize] = useState<"s" | "m" | "l">("m");
  const [sw, setSw] = useState(true);
  const [q, setQ] = useState(90);
  const [chk, setChk] = useState(true);
  const [radio, setRadio] = useState<"keep" | "trash">("keep");
  const [sort, setSort] = useState("name-asc");
  const [dlg, setDlg] = useState<0 | 1 | 2>(0);
  return {
    toast,
    view,
    setView,
    size,
    setSize,
    sw,
    setSw,
    q,
    setQ,
    chk,
    setChk,
    radio,
    setRadio,
    sort,
    setSort,
    dlg,
    setDlg,
  };
}

export default function DevParts() {
  const pg = useDevParts();
  const { toast, sort, setSort, dlg, setDlg } = pg;

  return (
    <div className="pagewrap" data-parts style={{ padding: 22, display: "flex", flexDirection: "column", gap: 22 }}>
      {/* ดรอปดาวน์ใกล้ขอบบน ที่ว่างด้านล่างพอ ต้องกางลง */}
      <div data-part="dd-top" style={{ display: "flex" }}>
        <Dropdown
          label="เรียงด้านบน"
          value={sort}
          onChange={setSort}
          options={SORTS}
          display={(o) => `เรียงตาม${o?.label ?? ""}`}
        />
      </div>
      <PartButtons />

      <PartSeg pg={pg} />

      <PartControls pg={pg} />

      <PartStatus />

      <section data-part="popups" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" className="btn btn-ghost" onClick={() => setDlg(1)} data-open="dialog">
          เปิดหน้าต่างถาม
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setDlg(2)} data-open="delete2">
          เปิดหน้าต่างลบขั้นที่ 2
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          data-open="toast-ok"
          onClick={() =>
            toast({ kind: "ok", title: "เปลี่ยนชื่อไฟล์แล้ว", detail: "ชื่อในเครื่องเปลี่ยนตามแล้ว แถบนี้หายเองใน 3 วินาที" })
          }
        >
          แถบสำเร็จ
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          data-open="toast-bad"
          onClick={() =>
            toast({
              kind: "bad",
              title: "ไฟล์ถูกเปิดอยู่ในโปรแกรมอื่น",
              detail: "ปิดโปรแกรมเล่นหนังก่อน แล้วกดลองใหม่  แถบนี้ไม่หายเอง",
            })
          }
        >
          แถบผิดพลาด
        </button>
        {inApp && (
          <button
            type="button"
            className="btn btn-ghost"
            data-open="fake-job"
            onClick={() => invoke("dev_fake_job", { seconds: 120 })}
          >
            งานปลอม 2 นาที
          </button>
        )}
      </section>

      <div style={{ height: 120 }} />
      {/* ดรอปดาวน์ใกล้ขอบล่างหน้าต่าง ต้องพลิกขึ้น (popup-fit) */}
      <div data-part="dd-bottom" style={{ position: "fixed", right: 30, bottom: 18, zIndex: 5 }}>
        <Dropdown
          label="เรียง"
          value={sort}
          onChange={setSort}
          options={SORTS}
          display={(o) => `เรียงตาม${o?.label ?? ""}`}
        />
      </div>
      <Dialog
        open={dlg === 1}
        onClose={() => setDlg(0)}
        kind="work"
        title="ลบไฟล์เดิมหลังตรวจผ่าน (ขั้นที่ 1 จาก 2)"
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setDlg(0)}>
              ยกเลิก
            </button>
            <button type="button" className="btn btn-main" onClick={() => setDlg(2)}>
              ถัดไป
            </button>
          </>
        }
      >
        <div className="small" style={{ fontSize: 14, color: "var(--txt2)" }}>
          ไฟล์เดิมจะไปอยู่ในถังขยะของ Windows หลังไฟล์ใหม่ตรวจผ่านแล้วเท่านั้น
        </div>
      </Dialog>
      <Dialog
        open={dlg === 2}
        onClose={() => setDlg(0)}
        kind="work"
        confirm
        splitActions
        title="ยืนยันอีกครั้ง (ขั้นที่ 2 จาก 2)"
        actions={
          <>
            <button type="button" className="btn btn-danger" onClick={() => setDlg(0)}>
              ยืนยันลบ
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setDlg(1)}>
              ย้อนกลับ
            </button>
          </>
        }
      >
        <div className="small" style={{ fontSize: 14, color: "var(--txt2)" }}>
          กู้คืนได้จากถังขยะของ Windows จนกว่าจะล้างถังขยะ
        </div>
      </Dialog>
    </div>
  );
}
