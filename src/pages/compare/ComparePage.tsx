/* หน้าเทียบเฟรมจากหลายไฟล์ เปิดจากหัวใจของเฟรมหรือคลิกขวาหนัง ไม่มีปุ่มในเมนู (แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 4.1) */
import "../../styles/compare.css";

/** ไฟล์ที่เทียบ ตัวแรกคือต้นฉบับ · at เวลาของเฟรมที่เปิดมา หน่วยวินาที */
export type CompareReq = { files: { path: string; id?: string }[]; at?: number };

export default function ComparePage({ req }: { req: CompareReq | null; onConsumed: () => void }) {
  return <div className="cmppage" data-comparepage data-files={req?.files.length ?? 0} />;
}
