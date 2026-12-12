/* เลือกเว็บต่อช่องข้อมูลของคลังหนังผู้ใหญ่ (AUDIT-2026-12-12 ข้อ 72 · BUGS ข้อ 464.3 พี่กันตอบ "ทำ")
   แบบ Javinizer ที่ตั้งลำดับแหล่งแยกต่อช่อง เช่น ชื่อเรื่องจาก r18.dev นักแสดงจาก JavLibrary ปกจาก FANZA แล้วรวมเป็นเรื่องเดียว
   ฝั่ง Rust src-tauri/src/app/javmeta/merge.rs · รหัสช่องกับชื่อเว็บต้องตรงกับ FIELDS กับ SITES ในไฟล์นั้น */
import Dropdown from "../../components/Dropdown";
import { Switch } from "../../components/ui";
import type { Settings } from "../../lib/api";

export const JAV_FIELDS: [string, string][] = [
  ["title", "ชื่อเรื่อง"], ["actresses", "นักแสดง"], ["cover", "ปก"], ["tags", "แนว"],
  ["release", "วันออก"], ["studio", "ค่าย"], ["label", "ป้ายค่าย (Label)"], ["series", "ซีรีส์"],
  ["director", "ผู้กำกับ"], ["runtime", "ความยาว"], ["rating", "คะแนน"], ["plot", "เรื่องย่อ"],
];
export const JAV_SITES = ["MGStage", "FANZA", "r18.dev", "JavDB", "JavBus", "JavLibrary"];
const AUTO = "";

export default function SetJavFields(p: { s: Settings; set: (patch: Partial<Settings>) => unknown }) {
  const prio = p.s.javFieldPriority ?? {};
  const pick = (field: string, site: string) => {
    const next = { ...prio };
    if (site === AUTO) delete next[field]; else next[field] = site;
    void p.set({ javFieldPriority: next });
  };
  return (
    <div className="setcard" data-jav-fields>
      <h3>เลือกเว็บต่อช่องข้อมูล</h3>
      <div className="setrow">
        <div className="lbl">
          <span>ดึงเว็บถัดไปมาเติมช่องที่ยังว่าง</span>
          <span className="small">เว็บแรกไม่บอกนักแสดง ปก แนว วันออก หรือค่าย โปรแกรมถามเว็บถัดไปแล้วรวมเป็นเรื่องเดียว ปิดไว้คือใช้เว็บแรกที่ได้ทั้งเรื่องแบบเดิม</span>
        </div>
        <Switch on={p.s.javFillMissing ?? true} onChange={(v) => void p.set({ javFillMissing: v })} label="ดึงเว็บถัดไปมาเติมช่องที่ยังว่าง" />
      </div>
      <div className="setrow" style={{ alignItems: "flex-start" }}>
        <div className="lbl">
          <span>เว็บที่ใช้ก่อนของแต่ละช่อง</span>
          <span className="small">ช่องที่ตั้งไว้ใช้ค่าจากเว็บนั้นก่อน เว็บนั้นไม่มีค่าก็ใช้เว็บแรกที่มี และโปรแกรมจะถามเว็บนั้นทุกครั้งที่ดึง จึงช้าลงตามจำนวนเว็บ</span>
        </div>
        <div className="jfld-grid" data-jav-fields-grid>
          {JAV_FIELDS.map(([key, name]) => (
            <label key={key} className="jfld" data-jav-field={key}>
              <span>{name}</span>
              <Dropdown fit label={`เว็บที่ใช้ก่อนของช่อง${name}`} value={prio[key] ?? AUTO} onChange={(v) => pick(key, v)}
                options={[{ value: AUTO, label: "เว็บแรกที่มีค่า" }, ...JAV_SITES.map((x) => ({ value: x, label: x }))]} />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
