/* เมนูย่อยของข้อดูในชั้นหนัง ต่อจากที่ค้างพร้อมเวลา กับตั้งแต่ต้น ใช้ทั้งเมนูคลิกขวาของชั้นวางกับเมนูปุ่มเล่นในแผงขวา
   (BUGS ข้อ 279 พี่กันสั่ง "เราอยากให้ปุ่มดูในชั้นหนังมันมีสองแบบ คือดูจากที่ค้าง กับดูตั้งเเต่ต้นน่ะ") */
import type { CtxItem } from "../../components/CtxMenu";
import { IcWatch } from "../../components/icons";
import { resumeAt } from "../../lib/watchPrefs";
import { clock } from "../framegrab/grabCalc";
import { L } from "../../lib/ctxLabels";

/** run(true) ดูตั้งแต่ต้น · run(false) ต่อจากที่ค้าง */
export function watchItem(path: string, why: string | null | undefined, run: (fromStart: boolean) => void): CtxItem {
  const at = resumeAt(path);
  return {
    id: "watch",
    label: L("watch"),
    icon: <IcWatch size={15} />,
    why: why ?? null,
    sub: [
      {
        id: "watch:resume",
        label: at ? L("resumeAt", { at: clock(at, false) }) : L("resume"),
        why: at ? null : "ยังไม่เคยดูเรื่องนี้ค้างไว้ หรือปิดการจำตำแหน่งในหน้าตั้งค่า",
        run: () => run(false),
      },
      { id: "watch:start", label: L("watch_start"), run: () => run(true) },
    ],
  };
}
