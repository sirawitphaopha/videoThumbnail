/* แผงรายละเอียด ชื่อไฟล์ เปลี่ยนชื่อ ให้ดาว และตารางข้อมูลไฟล์ · แยกจาก Detail.tsx (BUGS ข้อ 739) */
import { CodeText } from "../../components/JavCode";
import { codeParts } from "../../lib/codeParts";
import { useEffect, useState } from "react";
import { Pencil as LuPencil } from "lucide-react";
import { Swap } from "../../components/icons";
import RenameBox from "../../components/RenameBox";
import { CardIcon, Phr } from "../../components/ui";
import type { Movie } from "../../lib/api";
import { fmtDuration, fmtSize } from "../../lib/format";
import { Stars } from "./bookParts";
import { Hl, tracks } from "./common";

/** เปิดช่องเปลี่ยนชื่อได้จากดินสอข้างชื่อ ปุ่มในแถวล่าง และเมนูคลิกขวา */
export function useDetailRename(m: Movie, scanning: boolean, ask?: boolean, onAsked?: () => void) {
  // เปลี่ยนชื่อ (สเปกข้อ 2) · ⑤ สำเร็จ การ์ดเขียวหายเองใน 3 วินาที
  const [editing, setEditing] = useState(false);
  const [renamed, setRenamed] = useState(false);
  useEffect(() => {
    if (!renamed) return;
    const t = setTimeout(() => setRenamed(false), 3000);
    return () => clearTimeout(t);
  }, [renamed]);
  const block = m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : scanning ? "กำลังอ่านโฟลเดอร์อยู่ รอให้เสร็จก่อน" : null;
  const start = () => {
    if (!block) {
      setRenamed(false);
      setEditing(true);
    }
  };
  // กดเปลี่ยนชื่อจากเมนูคลิกขวา (BUGS ข้อ 163.7) เปิดช่องเปลี่ยนชื่อแล้วบอกให้ล้างค่า
  const [asked, setAsked] = useState(false);
  if (asked !== !!ask) {
    setAsked(!!ask);
    if (ask) start();
  }
  useEffect(() => {
    if (ask) onAsked?.();
  }, [ask, onAsked]);
  return { editing, setEditing, renamed, setRenamed, block, start };
}

export function DetailName({ m, rn }: { m: Movie; rn: ReturnType<typeof useDetailRename> }) {
  return (
    <>
      {rn.editing ? (
        <RenameBox
          m={m}
          onCancel={() => rn.setEditing(false)}
          onDone={(_, changed) => {
            rn.setEditing(false);
            rn.setRenamed(changed);
          }}
        />
      ) : (
        <div className="fname">
          <div className="nm">
            {codeParts(m.name).some((x) => x.code) ? (
              <>
                <CodeText text={m.name} />
                <span className="ext">.{m.ext}</span>
              </>
            ) : (
              <Hl text={m.name} used="" tail={<span className="ext">.{m.ext}</span>} />
            )}
          </div>
          <button
            type="button"
            className={"icon-btn" + (rn.block ? " off" : "")}
            aria-label="เปลี่ยนชื่อไฟล์"
            aria-disabled={!!rn.block || undefined}
            title={rn.block ? "เปลี่ยนชื่อไม่ได้ " + rn.block : "เปลี่ยนชื่อไฟล์"}
            onClick={rn.start}
          >
            <Swap
              L={LuPencil}
              c={
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  aria-hidden="true"
                >
                  <path d="M4 20h4L19 9l-4-4L4 16z" />
                  <path d="M14 6l4 4" />
                </svg>
              }
            />
          </button>
        </div>
      )}
      {!rn.editing && (
        <div className="fstars">
          <Stars m={m} />
        </div>
      )}
      {rn.renamed && !rn.editing && (
        <div className="stat ok" style={{ marginTop: 0, marginBottom: 12 }} role="status" data-renamed>
          <CardIcon kind="done" />
          <div>
            <b>เปลี่ยนชื่อไฟล์แล้ว</b>
            <Phr>ชื่อในเครื่องเปลี่ยนตามแล้ว แถบนี้หายเองใน 3 วินาที</Phr>
          </div>
        </div>
      )}
    </>
  );
}

export function FileFacts({ m }: { m: Movie }) {
  return (
    <dl className="kv">
      <dt>File size</dt>
      <dd>
        <span className="nw">{fmtSize(m.size)}</span>
      </dd>
      <dt>Duration</dt>
      <dd>
        <span className="nw">{fmtDuration(m.duration)}</span>
      </dd>
      <dt>Video</dt>
      <dd>{m.video?.replace(" · ", " ") ?? "—"}</dd>
      {/* คลังที่อ่านก่อน 11 พ.ย. 2569 เก็บแบบมีจุดคั่น */}
      <dt>Audio</dt>
      <dd>{tracks(m.audio, true) || "ไม่มี"}</dd>
      <dt>Subtitle</dt>
      <dd>{tracks(m.subs, false) || "ไม่มี"}</dd>
      <dt>Attachment</dt>
      <dd>{m.images ? `${m.hasCover ? "โปสเตอร์" : "รูป"} ${m.images} รูป` : "ไม่มี"}</dd>
    </dl>
  );
}
