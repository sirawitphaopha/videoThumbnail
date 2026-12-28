/* ปกหนังผู้ใหญ่ที่จับคู่ไว้ตอนโปรแกรมยังบีบลงกรอบ 2 : 3 ทำใหม่จากรูปเดิมด้วยกรอบเดิมทีเดียวทุกเรื่อง (BUGS ข้อ 694)
   ไม่มีปกที่ถูกบีบไม่ขึ้นอะไร */
import { useState } from "react";
import { CardIcon } from "../../components/ui";
import { IbTick } from "../../components/icons";
import { javApi, type CoverRec } from "../../lib/api";
import type { SetOpen } from "./setCtx";

export default function SqueezedCovers({
  recs,
  toast,
  onDone,
}: {
  recs: CoverRec[];
  toast: SetOpen["toast"];
  onDone: () => void;
}) {
  const list = recs.filter((r) => r.squeezed);
  const [at, setAt] = useState<{ i: number; n: number } | null>(null);
  if (!list.length && !at) return null;
  const fix = async () => {
    if (at) return;
    const todo = list,
      bad: string[] = [];
    for (const [i, r] of todo.entries()) {
      setAt({ i: i + 1, n: todo.length });
      try {
        await javApi.coverLink(r.code);
      } catch {
        bad.push(r.code);
      }
    }
    setAt(null);
    toast({
      kind: bad.length ? "warn" : "ok",
      title: `แก้ปกแล้ว ${todo.length - bad.length} จาก ${todo.length} ปก`,
      detail: bad.length ? `ยังแก้ไม่ได้ ${bad.join(", ")}` : undefined,
    });
    onDone();
  };
  return (
    <div className="stat warn" style={{ alignItems: "center", margin: "8px 0" }} data-jcov-squeezed>
      <CardIcon kind="warn" />
      <div style={{ flex: 1, minWidth: 0 }}>
        <b>{`ปก ${at?.n ?? list.length} เรื่องถูกบีบหรือโดนตัดขอบ`}</b>
        <div>กดแล้วทำใหม่จากรูปเดิม ปกตั้งคงสัดส่วนปกดีวีดีจริง ปกนอนเห็นปกกางเต็มใบ</div>
      </div>
      <button
        type="button"
        className={"btn btn-sm " + (at ? "btn-wait" : "btn-main")}
        aria-disabled={!!at || undefined}
        title={at ? "กำลังแก้ปก รอสักครู่" : undefined}
        onClick={() => void fix()}
        data-jcov-fix
      >
        <IbTick size={14} />
        {at ? `กำลังแก้ ${at.i} จาก ${at.n}` : `แก้ทั้งหมด (${list.length})`}
      </button>
    </div>
  );
}
