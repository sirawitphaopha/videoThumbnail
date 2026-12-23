/* หน้า encode คิวแปลงวิดีโอ (แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 1.2) · ยังไม่ขึ้นเมนู ดู lib/pageReady.ts */
import type { EncodeReq } from "../../lib/encodeBus";
import "../../styles/encode.css";

export default function EncodePage({ req }: { req: EncodeReq | null; onConsumed: () => void }) {
  return <div className="encpage" data-encodepage data-files={req?.files.length ?? 0} />;
}
