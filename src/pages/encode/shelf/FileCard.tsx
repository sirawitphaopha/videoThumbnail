/* ไฟล์หนึ่งไฟล์ ชื่อ โฟลเดอร์ และขนาด (BUGS ข้อ 1105) · ไฟล์เดิมกับไฟล์ใหม่ชื่อซ้ำกันได้ ต้องเห็นโฟลเดอร์ด้วยจึงรู้ว่าอันไหน */
import { fmtSize } from "../../../lib/format";

type Props = { icon: React.ReactNode; label: string; path: string; size: number; note?: string | null };

export default function FileCard({ icon, label, path, size, note }: Props) {
  return (
    <div className="enc-file es-file">
      <span className="small enc-iconed">
        {icon}
        {label}
      </span>
      <b className="brk">{path.split(/[\\/]/).pop()}</b>
      <span className="enc-file-at">
        <span className="brk">{path.replace(/[\\/][^\\/]*$/, "")}</span>
        <b>{fmtSize(size)}</b>
      </span>
      {note && <span className="es-filenote">{note}</span>}
    </div>
  );
}
