/* บอกข้อผิดพลาดแทนหน้า encode ให้หน้าต่างที่ยืมมาใช้ในหน้าฉาก (BUGS ข้อ 1135 1139) */
import type { useToast } from "../../../components/Toasts";
import type { SaveHost } from "../../encode/dialogHosts";
import { problemOf } from "../../encode/problem";

export const hostActs = (toast: ReturnType<typeof useToast>): SaveHost["acts"] => ({
  toast,
  bad: (e, title) => {
    const p = problemOf(e, title);
    toast({ kind: "bad", title: p.title, detail: p.detail.join("  ") });
  },
});
