/* หน้าต่างข้อความสรุปจำนวนบรรทัด ไว้คัดลอกไปคุยต่อ (BUGS ข้อ 166)
   พี่กันสั่ง 29 พ.ย. 2569 "ทำให้สร้างมารถ ocopy ได้แบบนี้ในหน้านั้น คือมันนะมี pop up ให้กดขึ้นมาและก็ขพขึ้นแบบนี้ เหมือนดู media infor เก็ตไหม และมีปุ่มให้ติ๊กกรองว่าจะเลือด copy อะไรได้"
   ช่องติ๊กส่วนที่จะใส่ด้านบน ข้อความตัวอักษรกว้างเท่ากันแบบหน้า MediaInfo ด้านล่าง เปลี่ยนตามที่ติ๊กทันที · ที่ติ๊กไว้จำในเครื่อง */
import { Swap } from "../../../components/icons";
import { Check as LuCheck } from "lucide-react";
import { useState } from "react";
import Dialog from "../../../components/Dialog";
import { copyText } from "../../../components/CtxMenu";
import { useToast } from "../../../components/Toasts";
import { IcClose, IcCopy } from "../../../components/icons";
import type { LineStats } from "./lineData";
import { ALL_PICKS, PARTS, lineText, type PartId, type Picks } from "./lineText";

const KEY = "lines-copy";
const load = (): Picks => { try { return { ...ALL_PICKS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return ALL_PICKS; } };

export default function LineCopyDialog({ st, open, onClose }: { st: LineStats; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [pick, setPick] = useState<Picks>(load);
  const toggle = (id: PartId) => setPick((p) => { const n = { ...p, [id]: !p[id] }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* จำไม่ได้ ใช้ค่านี้ถึงปิดหน้า */ } return n; });
  const text = lineText(st, pick);
  const copy = () => copyText(text)
    .then(() => toast({ kind: "ok", title: "คัดลอกข้อความแล้ว", detail: "วางในแชทหรือโน้ตได้เลย และแถบนี้จะหายเองใน 3 วินาที" }))
    .catch((e) => toast({ kind: "bad", title: "คัดลอกไม่สำเร็จ", detail: /focus|document is not focused/i.test(String(e)) ? "ระบบไม่ให้คัดลอกตอนหน้าต่างโปรแกรมไม่ได้โฟกัสอยู่ ให้คลิกที่หน้าต่างโปรแกรมแล้วกดคัดลอกอีกครั้ง" : String(e) }));
  return (
    <Dialog open={open} onClose={onClose} kind="menu" width={760} height="min(640px, calc(100vh - 80px))" title="ข้อความสรุปจำนวนบรรทัด"
      actions={<>
        <button type="button" className="btn btn-ghost" onClick={onClose}><IcClose size={15} />ปิด</button>
        <button type="button" className="btn btn-main" onClick={() => void copy()} data-lines-copy-ok><IcCopy size={15} />คัดลอกข้อความ</button>
      </>}>
      <div className="small" style={{ marginBottom: 6 }}>ติ๊กส่วนที่อยากใส่ ข้อความข้างล่างเปลี่ยนตามทันที แล้วกดคัดลอกไปวางคุยต่อได้</div>
      <div className="lst-copypick" role="group" aria-label="ส่วนที่ใส่ในข้อความ">
        {PARTS.map((p) => { const on = pick[p.id]; return (
          <button key={p.id} type="button" role="checkbox" aria-checked={on} className="chk ctxchk" onClick={() => toggle(p.id)} title={"title" in p ? p.title : undefined} data-lines-pick={p.id}>
            <span className={"box" + (on ? " on" : "")} aria-hidden="true">{on && <Swap L={LuCheck} c={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>} />}</span>
            <span>{p.label}</span>
          </button>); })}
      </div>
      <pre className="mi lst-copytext" data-lines-copytext tabIndex={0}>{text}</pre>
    </Dialog>
  );
}
