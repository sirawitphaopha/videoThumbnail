/* เลือกเว็บต่อช่องข้อมูลของคลังหนังผู้ใหญ่ (AUDIT-2026-12-12 ข้อ 72 · BUGS ข้อ 464.3 พี่กันตอบ "ทำ")
   แบบ Javinizer ที่ตั้งลำดับแหล่งแยกต่อช่อง เช่น ชื่อเรื่องจาก r18.dev นักแสดงจาก JavLibrary ปกจาก FANZA แล้วรวมเป็นเรื่องเดียว
   ฝั่ง Rust src-tauri/src/app/javmeta/merge.rs · รหัสช่องกับชื่อเว็บต้องตรงกับ FIELDS กับ SITES ในไฟล์นั้น */
import Dropdown from "../../components/Dropdown";
import { Switch } from "../../components/ui";
import type { Settings } from "../../lib/api";

export const JAV_FIELDS: [string, string][] = [
  ["title", "ชื่อเรื่อง"],
  ["actresses", "นักแสดง"],
  ["cover", "ปก"],
  ["tags", "แนว"],
  ["release", "วันออก"],
  ["studio", "ค่าย"],
  ["label", "ป้ายค่าย (Label)"],
  ["series", "ซีรีส์"],
  ["director", "ผู้กำกับ"],
  ["runtime", "ความยาว"],
  ["rating", "คะแนน"],
  ["plot", "เรื่องย่อ"],
];
// ต้องตรงกับ SITES ใน merge.rs ทุกตัวตามลำดับ (เว็บที่เพิ่มตาม Javinizer ต่อท้าย BUGS ข้อ 471.3)
export const JAV_SITES = [
  "MGStage",
  "FANZA",
  "r18.dev",
  "JavDB",
  "JavBus",
  "JavLibrary",
  "Jav321",
  "FC2",
  "Caribbeancom",
  "1Pondo",
  "10musume",
  "pacopacomama",
  "CaribbeancomPR",
  "Tokyo-Hot",
  "libredmm",
  "AVEntertainment",
  "DLgetchu",
  "av-wiki",
];
/** เว็บที่ให้แค่ปกความละเอียดสูง (fetch_hires.rs) ไม่อยู่ในรายชื่อเว็บต่อช่อง */
export const HIRES_SITES = ["XCITY", "av-channel"];
const AUTO = "";

export default function SetJavFields(p: { s: Settings; set: (patch: Partial<Settings>) => unknown }) {
  const prio = p.s.javFieldPriority ?? {};
  const skip = p.s.javCoverSkip ?? [];
  const pick = (field: string, site: string) => {
    const next = { ...prio };
    if (site === AUTO) delete next[field];
    else next[field] = site;
    void p.set({ javFieldPriority: next });
  };
  return (
    <div className="setcard" data-jav-fields>
      <h3>เลือกเว็บต่อช่องข้อมูล</h3>
      <div className="setrow">
        <div className="lbl">
          <span>ดึงเว็บถัดไปมาเติมช่องที่ยังว่าง</span>
          <span className="small">
            เว็บแรกไม่บอกนักแสดง ปก แนว วันออก หรือค่าย โปรแกรมถามเว็บถัดไปแล้วรวมเป็นเรื่องเดียว ปิดไว้คือใช้เว็บแรกที่ได้ทั้งเรื่องแบบเดิม
          </span>
        </div>
        <Switch
          on={p.s.javFillMissing ?? true}
          onChange={(v) => void p.set({ javFillMissing: v })}
          label="ดึงเว็บถัดไปมาเติมช่องที่ยังว่าง"
        />
      </div>
      {/* ปกความละเอียดสูงแบบ Javinizer (BUGS ข้อ 475.4 พี่กันถาม "เว็บไหนนะที่รูปความละเอียดสูง") */}
      <div className="setrow" data-jav-hires>
        <div className="lbl">
          <span>หาปกความละเอียดสูง</span>
          <span className="small">
            ลองรูปใหญ่ของ FANZA XCITY กับ av-channel หลังดึงข้อมูล ได้รูปกว้างตั้งแต่ 1000 จุดใช้แทนปกเดิม ถ้าตั้งเว็บของช่องปกไว้จะไม่เปลี่ยน
          </span>
        </div>
        <Switch
          on={p.s.javHiresCovers ?? true}
          onChange={(v) => void p.set({ javHiresCovers: v })}
          label="หาปกความละเอียดสูง"
        />
      </div>
      {/* ปกจากทุกเว็บให้เลือกเอง กับเลือกเว็บที่เอาปก (BUGS ข้อ 476.5 พี่กันสั่ง "ที่ตั้งค่าให้กดเปิดปิดได้นะ ว่าจะให้ดึงภาพจากเว็บไหน หรือดึงทั้งหมดแล้วให้ผู้ไช้เลือกเอง") */}
      <div className="setrow" data-jav-cover-collect>
        <div className="lbl">
          <span>ดึงปกจากทุกเว็บให้เลือกเอง</span>
          <span className="small">
            ไล่ถามครบทุกเว็บ เก็บปกของทุกเว็บไว้ให้กดเลือกในหน้าตรวจทานปก ช้าลงแต่ได้ตัวเลือกครบ ปิดไว้คือหยุดเมื่อข้อมูลหลักครบ
          </span>
        </div>
        <Switch
          on={p.s.javCoverCollect ?? true}
          onChange={(v) => void p.set({ javCoverCollect: v })}
          label="ดึงปกจากทุกเว็บให้เลือกเอง"
        />
      </div>
      <div className="setrow" style={{ alignItems: "flex-start" }} data-jav-cover-sites>
        <div className="lbl">
          <span>เว็บที่เอาปก</span>
          <span className="small">ปิดเว็บที่ไม่อยากได้ปก ช่องอื่นยังใช้</span>
        </div>
        <div className="jfld-sites">
          {[...JAV_SITES, ...HIRES_SITES].map((site) => {
            const off = skip.includes(site);
            return (
              <button
                key={site}
                type="button"
                className={"btn btn-sm " + (off ? "btn-ghost" : "btn-main")}
                aria-pressed={!off}
                title={off ? `ไม่เอาปกจาก ${site} กดเพื่อเปิด` : `เอาปกจาก ${site} กดเพื่อปิด`}
                onClick={() => void p.set({ javCoverSkip: off ? skip.filter((x) => x !== site) : [...skip, site] })}
                data-jav-cover-site={site}
              >
                {site}
              </button>
            );
          })}
        </div>
      </div>
      <div className="setrow" style={{ alignItems: "flex-start" }}>
        <div className="lbl">
          <span>เว็บที่ใช้ก่อนของแต่ละช่อง</span>
          <span className="small">
            ช่องที่ตั้งไว้ใช้ค่าจากเว็บนั้นก่อน เว็บนั้นไม่มีค่าก็ใช้เว็บแรกที่มี และโปรแกรมจะถามเว็บนั้นทุกครั้งที่ดึง จึงช้าลงตามจำนวนเว็บ
          </span>
        </div>
        <div className="jfld-grid" data-jav-fields-grid>
          {JAV_FIELDS.map(([key, name]) => (
            <label key={key} className="jfld" data-jav-field={key}>
              <span>{name}</span>
              <Dropdown
                portal
                fit
                label={`เว็บที่ใช้ก่อนของช่อง${name}`}
                value={prio[key] ?? AUTO}
                onChange={(v) => pick(key, v)}
                options={[{ value: AUTO, label: "เว็บแรกที่มีค่า" }, ...JAV_SITES.map((x) => ({ value: x, label: x }))]}
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
