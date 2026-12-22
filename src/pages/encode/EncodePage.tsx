/* หน้า encode คิวแปลงวิดีโอ (แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 1.2) · ยังไม่ขึ้นเมนู ดู lib/pageReady.ts */
import "../../styles/encode.css";

/** ไฟล์ที่ส่งมาจากหน้าอื่น id คือเลขเรื่องบนชั้น ไม่มีคือไฟล์นอกชั้น */
export type EncodeReq = { files: { path: string; id?: string }[] };

export default function EncodePage({ req }: { req: EncodeReq | null; onConsumed: () => void }) {
  return <div className="encpage" data-encodepage data-files={req?.files.length ?? 0} />;
}
