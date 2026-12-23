/* ช่องที่เลือกไฟล์จากเครื่อง LUT โลโก้ ซับ (BUGS ข้อ 1074) · ปุ่มแรกเลือกหรือเปลี่ยนไฟล์ ปุ่มหลังเอาออก */
import { IbCross, IcFile } from "../../../components/icons";
import type { Tip } from "../../../lib/codecAdv";
import { pickPictureFile } from "../pick";
import Fld from "./Fld";

type Props = {
  f: string;
  kind: "lut" | "logo";
  icon: React.ReactNode;
  label: string;
  /** ไฟล์ของอะไร ใช้ในคำอธิบายปุ่ม */
  what: string;
  tip?: Tip;
  path: string;
  onChange: (path: string) => void;
};
export const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path;

export default function FileFld({ f, kind, icon, label, what, tip, path, onChange }: Props) {
  const choose = async () => {
    const picked = await pickPictureFile(kind);
    if (picked) onChange(picked);
  };
  return (
    <Fld f={f} icon={icon} label={label} tip={tip}>
      <button
        type="button"
        className="btn btn-ghost btn-sm picf-file"
        title={path || `เลือกไฟล์ ${what} จากเครื่อง`}
        onClick={() => void choose()}
      >
        <IcFile size={14} />
        <span data-elip>{path ? fileName(path) : "เลือกไฟล์"}</span>
      </button>
      {path && (
        <button
          type="button"
          className="icon-btn"
          aria-label={`เอาไฟล์ ${what} ออก`}
          title={`เอาไฟล์ ${what} ออก`}
          onClick={() => onChange("")}
          data-pic-clear={f}
        >
          <IbCross size={14} />
        </button>
      )}
    </Fld>
  );
}
