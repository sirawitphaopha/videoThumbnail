/* ใต้แถวของเรื่องที่หยุดกลางทาง ทำต่อจากท่อนไหน หรือทำต่อไม่ได้เพราะอะไร เก็บไฟล์ไว้เท่าไหร่ และปุ่มลบเอาที่คืน (แผน encode ชั้น 5.1) */
import { IbTrash } from "../../../components/icons";
import { IcSegments, IcWarn } from "../../../components/icons/encode";
import type { EncodeItem } from "../../../lib/api";
import { heldBytes, keptOf, keptText } from "../../../lib/encode/segments";
import { fmtSize } from "../../../lib/format";

export default function Kept({ it, onDrop }: { it: EncodeItem; onDrop: (id: string) => void }) {
  const kept = keptOf(it);
  if (!kept) return null;
  return (
    <div className="encrow-why seg-kept" data-seg-resume={kept.stale ? "stale" : "on"}>
      {kept.stale ? <IcWarn size={16} /> : <IcSegments size={16} />}
      <span>
        <b>{keptText(kept)}</b>
        {kept.stale
          ? ` ท่อนเก่า ${kept.done} จาก ${kept.total} ท่อน ${fmtSize(heldBytes(kept))} ยังเก็บไว้จนไฟล์ใหม่ผ่าน`
          : ` เก็บไฟล์ไว้ ${fmtSize(heldBytes(kept))}${kept.old ? " รวมท่อนชุดเก่า" : ""}`}
      </span>
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        title="ลบท่อนที่เก็บไว้เพื่อเอาที่คืน เรื่องยังอยู่ในคิว"
        onClick={() => onDrop(it.id)}
        data-seg-drop
      >
        <IbTrash size={13} />
        ลบท่อน
      </button>
    </div>
  );
}
