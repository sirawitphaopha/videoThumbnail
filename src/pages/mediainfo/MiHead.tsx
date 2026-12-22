/* แถบหัวหน้า MediaInfo ปุ่มกลับ ปกเล็ก ชื่อไฟล์ ปุ่มคัดลอก · แยกจาก FileInfoPage.tsx ตอนจัดบรรทัดแล้วยาวเกินเกณฑ์ (BUGS ข้อ 1048) เนื้อโค้ดยกมาทั้งก้อน */
import { IbBack, IcCopy, IcMix } from "../../components/icons";
import { Phr } from "../../components/ui";
import type { Movie } from "../../lib/api/index";

/** รูปที่ขึ้นหัวหน้ากับแผงสรุป · free ปกในไฟล์ ใช้สัดส่วนจริง ไม่ตัดเป็นกรอบ 2:3 */
export type MiPic = { url: string | undefined; free: boolean } | null;

export default function MiHead({
  m,
  pic,
  ready,
  backLabel,
  onBack,
  onAv,
  onCopy,
}: {
  m: Movie;
  pic: MiPic;
  ready: boolean;
  backLabel: string;
  onBack: () => void;
  onAv?: (path: string) => void;
  onCopy: () => void;
}) {
  const dir = m.path.replace(/[\\/][^\\/]+$/, "");
  return (
    <div className="mihead">
      <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
        <IbBack size={15} />
        {backLabel}
      </button>
      {/* ไปหน้าเสียงและซับของเรื่องนี้ (ต้นแบบเสียงและซับ หน้าข้อมูลไฟล์มีปุ่มนี้ด้วย · ผู้ช่วยตรวจขั้น 10 ข้อ 25) */}
      {onAv && !m.missing && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onAv(m.path)} data-info-av>
          <IcMix size={15} />
          เสียงและซับ
        </button>
      )}
      <div className="mihead-file">
        {pic ? (
          <img
            className="mc"
            src={pic.url}
            alt=""
            style={
              pic.free ? { height: 51, width: "auto", maxWidth: 76, objectFit: "contain" } : { width: 34, height: 51 }
            }
            data-mi-headcover={pic.free ? "file" : "shelf"}
          />
        ) : (
          <div className="mc none" />
        )}
        <div>
          <div className="mihead-name">
            <Phr tail={<span className="ext">.{m.ext}</span>}>{m.name}</Phr>
          </div>
          <div className="small mihead-dir">{dir}</div>
        </div>
      </div>
      <button
        type="button"
        className={"btn btn-sm " + (ready ? "btn-ghost" : "btn-wait")}
        aria-disabled={!ready || undefined}
        title={ready ? undefined : "รออ่านข้อมูลไฟล์ก่อน"}
        onClick={onCopy}
      >
        <IcCopy size={14} />
        คัดลอกข้อมูลเป็นข้อความ
      </button>
    </div>
  );
}
