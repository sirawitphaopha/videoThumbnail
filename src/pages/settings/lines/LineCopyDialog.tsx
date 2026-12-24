/* หน้าต่างข้อความสรุป ไว้คัดลอกไปคุยต่อ (BUGS ข้อ 166) ใช้ทั้งหน้าบรรทัดและหน้าไฟล์ แต่ละหน้าส่งส่วนที่ติ๊กได้กับตัวเขียนข้อความมาเอง (ข้อ 1178)
   พี่กันสั่ง 29 พ.ย. 2569 "ทำให้สร้างมารถ ocopy ได้แบบนี้ในหน้านั้น คือมันนะมี pop up ให้กดขึ้นมาและก็ขพขึ้นแบบนี้ เหมือนดู media infor เก็ตไหม และมีปุ่มให้ติ๊กกรองว่าจะเลือด copy อะไรได้"
   ช่องติ๊กส่วนที่จะใส่ด้านบน ข้อความตัวอักษรกว้างเท่ากันแบบหน้า MediaInfo ด้านล่าง เปลี่ยนตามที่ติ๊กทันที · ที่ติ๊กไว้จำในเครื่อง */
import { Swap } from "../../../components/icons";
import { Check as LuCheck } from "lucide-react";
import { useState } from "react";
import Dialog from "../../../components/Dialog";
import { copyText } from "../../../components/CtxMenu";
import { useToast } from "../../../components/Toasts";
import { IcClose, IcCopy } from "../../../components/icons";

export type CopyPart<K extends string> = { readonly id: K; readonly label: string; readonly title?: string };
type Props<K extends string> = {
  title: string;
  parts: readonly CopyPart<K>[];
  /** ค่าตั้งต้นของช่องติ๊ก */ start: Record<K, boolean>;
  /** ชื่อที่ใช้จำในเครื่อง */ store: string;
  build: (pick: Record<K, boolean>) => string;
  open: boolean;
  onClose: () => void;
};

export default function LineCopyDialog<K extends string>(p: Props<K>) {
  const toast = useToast();
  const [pick, setPick] = useState<Record<K, boolean>>(() => {
    try {
      return { ...p.start, ...JSON.parse(localStorage.getItem(p.store) ?? "{}") };
    } catch {
      return p.start;
    }
  });
  const toggle = (id: K) =>
    setPick((old) => {
      const n = { ...old, [id]: !old[id] };
      try {
        localStorage.setItem(p.store, JSON.stringify(n));
      } catch {
        /* จำไม่ได้ ใช้ค่านี้ถึงปิดหน้า */
      }
      return n;
    });
  const text = p.open ? p.build(pick) : "";
  const copy = () =>
    copyText(text)
      .then(() =>
        toast({
          kind: "ok",
          title: "คัดลอกข้อความแล้ว",
          detail: "วางในแชทหรือโน้ตได้เลย และแถบนี้จะหายเองใน 3 วินาที",
        }),
      )
      .catch((e) =>
        toast({
          kind: "bad",
          title: "คัดลอกไม่สำเร็จ",
          detail: /focus|document is not focused/i.test(String(e))
            ? "ระบบไม่ให้คัดลอกตอนหน้าต่างโปรแกรมไม่ได้โฟกัสอยู่ ให้คลิกที่หน้าต่างโปรแกรมแล้วกดคัดลอกอีกครั้ง"
            : String(e),
        }),
      );
  const tick = (
    <Swap
      L={LuCheck}
      c={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      }
    />
  );
  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="menu"
      width={760}
      height="min(640px, calc(100vh - 80px))"
      title={p.title}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={p.onClose}>
            <IcClose size={15} />
            ปิด
          </button>
          <button type="button" className="btn btn-main" onClick={() => void copy()} data-lines-copy-ok>
            <IcCopy size={15} />
            คัดลอกข้อความ
          </button>
        </>
      }
    >
      <div className="small lst-copyhint">ติ๊กส่วนที่อยากใส่ ข้อความข้างล่างเปลี่ยนตามทันที แล้วกดคัดลอกไปวางคุยต่อได้</div>
      <div className="lst-copypick" role="group" aria-label="ส่วนที่ใส่ในข้อความ">
        {p.parts.map((x) => (
          <button
            key={x.id}
            type="button"
            role="checkbox"
            aria-checked={pick[x.id]}
            className="chk ctxchk"
            onClick={() => toggle(x.id)}
            title={x.title}
            data-lines-pick={x.id}
          >
            <span className={"box" + (pick[x.id] ? " on" : "")} aria-hidden="true">
              {pick[x.id] && tick}
            </span>
            <span>{x.label}</span>
          </button>
        ))}
      </div>
      <pre className="mi lst-copytext" data-lines-copytext tabIndex={0}>
        {text}
      </pre>
    </Dialog>
  );
}
