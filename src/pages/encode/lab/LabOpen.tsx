/* ปุ่มเปิดห้องลองค่า ท้ายแถวในหน้าตั้งค่าละเอียด ข้างช่องเลือกตัวเข้ารหัส และในหัวข้อคุณภาพ (แผน encode ชั้น 4.2) */
import { IcLab } from "./labMarks";

type Props = {
  /** ช่องที่จะลอง ชื่อเดียวกับที่ส่งให้ Rust */
  field: string;
  /** ชื่อช่องบนจอ ไม่มีคือเทียบสองรุ่นของตัวเข้ารหัส */
  name?: string;
  /** กดไม่ได้เพราะอะไร */
  off: string | null;
  onOpen: () => void;
  /** มีข้อความคือปุ่มมีคำ ไม่มีคือไอคอนล้วน */
  children?: string;
};
export default function LabOpen({ field, name, off, onOpen, children }: Props) {
  return (
    <button
      type="button"
      className={(children ? "enc-link" : "icon-btn lab-open") + (off ? " off" : "")}
      aria-label={children ? undefined : name ? `ลอง ${name} หลายค่า` : "เทียบสองรุ่นของตัวเข้ารหัส"}
      aria-disabled={!!off || undefined}
      title={off ?? `เข้ารหัสฉากสั้น ๆ ด้วย${name ? ` ${name} หลายค่า` : "สองรุ่น"} แล้วเทียบภาพ ขนาด และคะแนน`}
      onClick={() => !off && onOpen()}
      data-lab-open={field}
    >
      <IcLab size={children ? 13 : 15} />
      {children}
    </button>
  );
}
