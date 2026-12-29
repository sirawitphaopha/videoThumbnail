/* แผงรายละเอียดของเรื่องที่ยังไม่มีข้อมูล บอกเมื่ออ่านรหัสจากชื่อไฟล์ไม่ออกหรือไม่แน่ใจ กดเปลี่ยนชื่อไฟล์ได้เลย (BUGS ข้อ 1398)
   หน้าต่างเปลี่ยนชื่อเป็นตัวกลางของโปรแกรม (components/RenameAsk.tsx) หนังที่เปิดดูอยู่ปิดไฟล์ให้ก่อนแล้วเปิดคืน */
import { IbPencil } from "../../components/icons";
import { Phr } from "../../components/ui";
import type { Movie } from "../../lib/api";
import { useCodeGuess } from "../../lib/javGuess";
import { askRename } from "../../lib/renameAsk";
import { isSample } from "./javSample";

export default function JavNameHint({ m }: { m: Movie }) {
  const got = useCodeGuess(`${m.name}.${m.ext}`);
  if (!got || got.confidence === "exact" || isSample(m)) return null;
  return (
    <div className="jname-hint" data-jav-name-hint={got.code ? "guess" : "unread"}>
      <span className="jname-hint-t">
        <Phr>{got.code ? `ไม่แน่ใจ เดาว่า ${got.code}` : "อ่านรหัสไม่ออก"}</Phr>
      </span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => askRename(m.path)}>
        <IbPencil size={13} />
        เปลี่ยนชื่อไฟล์
      </button>
    </div>
  );
}
