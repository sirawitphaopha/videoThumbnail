/* วิธีสั่งจากบรรทัดคำสั่ง กดคัดลอกไปใช้ได้ (แผน encode ชั้น 5.4) */
import { IcCopy } from "../../../components/icons";
import { Phr } from "../../../components/ui";
import type { EncodePg } from "../useEncodePage";

export default function LineTab({ pg }: { pg: EncodePg }) {
  const preset = pg.forNew().presetName || "ชื่อชุด",
    lines = [
      { what: "ใส่คิวไว้ ยังไม่เริ่ม", line: `medikammer --encode "D:\\หนัง\\a.mkv" --preset "${preset}"` },
      { what: "ทั้งโฟลเดอร์ แล้วเริ่มเลย", line: `medikammer --encode "D:\\หนัง" --preset "${preset}" --start` },
      { what: "เก็บไฟล์ใหม่ที่อื่น", line: `medikammer --encode "D:\\หนัง\\a.mkv" --out "E:\\แปลงแล้ว" --start` },
    ];
  const copy = (line: string) =>
    navigator.clipboard.writeText(line).then(
      () => pg.acts.toast({ kind: "ok", ms: 2000, title: "คัดลอกแล้ว" }),
      (e: unknown) => pg.acts.bad(e, "คัดลอกไม่ได้"),
    );
  return (
    <>
      <p className="small">
        <Phr>เปิดโปรแกรมอยู่แล้วคำสั่งส่งต่อให้ตัวที่เปิดอยู่ ไม่ใส่ชุดคือใช้ชุดแรกที่แนะนำ ผลบอกทางแจ้งเตือนของ Windows</Phr>
      </p>
      <div className="auto-lines">
        {lines.map(({ what, line }) => (
          <div key={what}>
            <span className="small">{what}</span>
            <code className="auto-line brk" data-auto-cmd>
              {line}
            </code>
            <button
              type="button"
              className="ib"
              aria-label={`คัดลอก ${what}`}
              title="คัดลอก"
              onClick={() => void copy(line)}
              data-auto-copy
            >
              <IcCopy size={14} />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
