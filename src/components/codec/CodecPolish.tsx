/* แต่งเสียงในแผงตั้งค่าเสียง ซ่อมเสียงแตก ลดซ่า ดันเสียงพูด บีบช่วงดังเบา (แผน encode ชั้น 5.5 · BUGS ข้อ 1175)
   ใช้ได้ทั้งแบบง่ายกับขั้นสูงและทุกหน้าที่เปิดแผงนี้ · ปิดไว้ทุกอย่างเป็นค่าตั้งต้น จึงหุบเหลือบรรทัดเดียว · ค่าของแต่ละระดับอยู่ src-tauri/src/audio/encode/polish.rs */
import { useState } from "react";
import InfoTip from "../InfoTip";
import { IcChevronDown } from "../icons";
import { Phr, Seg } from "../ui";
import { IcCompress, IcHiss, IcRepair, IcVoice } from "../icons/sound";
import type { AudioPolish } from "../../lib/api";
import { tip } from "../../lib/tips";
import type { CpCtx } from "./codecCtx";

const OFF = { value: "0", label: "ปิด" };
const LEVELS = [OFF, { value: "1", label: "เบา" }, { value: "2", label: "กลาง" }, { value: "3", label: "แรง" }];
const ROWS: { key: keyof AudioPolish; name: string; icon: React.ReactNode; opts: typeof LEVELS }[] = [
  { key: "declip", name: "ซ่อมเสียงแตก", icon: <IcRepair size={14} />, opts: [OFF, { value: "1", label: "ซ่อม" }] },
  { key: "denoise", name: "ลดเสียงซ่า", icon: <IcHiss size={14} />, opts: LEVELS },
  { key: "voice", name: "ดันเสียงพูด", icon: <IcVoice size={14} />, opts: LEVELS },
  { key: "squeeze", name: "บีบช่วงดังเบา", icon: <IcCompress size={14} />, opts: LEVELS },
];

export function CodecPolish({ pg }: { pg: CpCtx }) {
  const { c, polish, setPolish } = pg,
    count = ROWS.filter(({ key }) => polish[key]).length,
    on = count > 0;
  const [open, setOpen] = useState(on);
  return (
    <div data-polish={on ? "on" : "off"}>
      <div className="small ilbl cppolish-h">
        <button
          type="button"
          className={open ? "on" : ""}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          data-polish-open
        >
          <IcChevronDown size={14} />
          <b>แต่งเสียง</b>&nbsp;{on ? `(เปิดอยู่ ${count} อย่าง)` : "(ปิดไว้ทุกอย่าง)"}
        </button>
        <InfoTip title="แต่งเสียง" tip={tip("codec.polish")} />
      </div>
      {open && (
        <div className="cp3 cppolish">
          {ROWS.map(({ key, name, icon, opts }) => (
            <div key={key} data-polish-row={key}>
              <span className="small ilbl">
                {icon}
                {name}
              </span>
              <Seg
                small
                label={name}
                value={String(Number(polish[key]))}
                onChange={(v) => setPolish((o) => ({ ...o, [key]: key === "declip" ? v === "1" : Number(v) }))}
                options={opts}
              />
            </div>
          ))}
        </div>
      )}
      {on && c.lossless && (
        <div className="small cppolish-n" data-polish-note>
          <Phr>{`แต่งแล้วเสียงจะต่างจากต้นฉบับ แม้ ${c.name} เป็นแบบไม่เสียคุณภาพ`}</Phr>
        </div>
      )}
    </div>
  );
}
