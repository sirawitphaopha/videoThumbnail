/* ตัวอย่างหนังในคลังหนังผู้ใหญ่ ดูจากความยาวไฟล์ (BUGS ข้อ 1397.6 พี่กัน "ถ้ามันแค่3 นาทีน่าจะไม่ใช่หนัง")
   ในคลังจริง 30 ธ.ค. 2569 คลิปตัวอย่างยาวไม่เกิน 6 นาทีครึ่ง หนังที่สั้นสุดยาว 32 นาที */
import type { Movie } from "../../lib/api";
import { fmtDuration } from "../../lib/format";

/** สั้นกว่านี้เป็นตัวอย่าง หน่วยวินาที */
const SAMPLE_MAX = 600;
/** ยังไม่รู้ความยาวถือว่าเป็นหนัง */
export const isSample = (m: Pick<Movie, "duration">) => !!m.duration && m.duration < SAMPLE_MAX;

export function SamplePill({ m }: { m: Movie }) {
  if (!isSample(m)) return null;
  return (
    <span
      className="javpill warn"
      title={`ไฟล์นี้ยาวแค่ ${fmtDuration(m.duration)} น่าจะเป็นตัวอย่าง ไม่ใช่หนังเต็มเรื่อง`}
      data-jav-sample
    >
      ตัวอย่างหนัง
    </span>
  );
}
