/* เลือกเว็บต่อช่องข้อมูลของคลังหนังผู้ใหญ่ (AUDIT-2026-12-12 ข้อ 72 · BUGS ข้อ 464.3 พี่กันตอบ "ทำ")
   แบบ Javinizer ที่ตั้งลำดับแหล่งแยกต่อช่อง เช่น ชื่อเรื่องจาก r18.dev นักแสดงจาก JavLibrary ปกจาก FANZA แล้วรวมเป็นเรื่องเดียว
   ฝั่ง Rust src-tauri/src/app/javmeta/merge.rs · รหัสช่องกับชื่อเว็บต้องตรงกับ FIELDS กับ SITES ในไฟล์นั้น */
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { Switch } from "../../components/ui";
import type { Settings } from "../../lib/api";
import { DEFAULT_READER, NAME_READERS } from "../../lib/nameReaders";
import { tip } from "../../lib/tips";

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
  "Heydouga",
];
/** เว็บที่ให้แค่ปกความละเอียดสูง (fetch_hires.rs) ไม่อยู่ในรายชื่อเว็บต่อช่อง */
export const HIRES_SITES = ["XCITY", "av-channel"];
const AUTO = "";

/** ปุ่มเว็บเปิดปิดทีละเว็บ ใช้ทั้งเว็บที่ดึงข้อมูลกับเว็บที่เอาปก · off คือเว็บที่ปิดไว้ */
function SiteButtons(p: {
  sites: string[];
  off: string[];
  say: (site: string, off: boolean) => string;
  set: (off: string[]) => void;
  mark: "ask" | "cover";
}) {
  return (
    <div className="jfld-sites">
      {p.sites.map((site) => {
        const off = p.off.includes(site);
        return (
          <button
            key={site}
            type="button"
            className={"btn btn-sm " + (off ? "btn-ghost" : "btn-main")}
            aria-pressed={!off}
            title={p.say(site, off)}
            onClick={() => p.set(off ? p.off.filter((x) => x !== site) : [...p.off, site])}
            {...{ [`data-jav-${p.mark}-site`]: site }}
          >
            {site}
          </button>
        );
      })}
    </div>
  );
}

export default function SetJavFields(p: { s: Settings; set: (patch: Partial<Settings>) => unknown }) {
  const prio = p.s.javFieldPriority ?? {};
  const skip = p.s.javCoverSkip ?? [];
  const quiet = p.s.javSiteSkip ?? [];
  const pick = (field: string, site: string) => {
    const next = { ...prio };
    if (site === AUTO) delete next[field];
    else next[field] = site;
    void p.set({ javFieldPriority: next });
  };
  return (
    <div className="setcard" data-jav-fields>
      <h3>
        เลือกเว็บต่อช่องข้อมูล <InfoTip title="แต่ละเว็บให้ข้อมูลอะไร" tip={tip("SetJavFields.sites")} />{" "}
        <InfoTip title="แต่ละเว็บค้นยังไง" tip={tip("SetJavFields.search")} />
      </h3>
      {/* ปิดแล้วไม่ถามเว็บนั้นเลย ต่างจากเว็บที่เอาปกซึ่งยังถามอยู่ (BUGS ข้อ 1417.8 พี่กัน "ไปกดที่หน้าตั้งค่าว่าไม่ดึงจากสองเว็บนี้") */}
      <div className="setrow top" data-jav-sites>
        <div className="lbl">
          <span>เว็บที่ดึงข้อมูล</span>
          <span className="small">ปิดเว็บไหน โปรแกรมไม่ถามเว็บนั้นเลยทุกช่อง ดึงเร็วขึ้น</span>
        </div>
        <SiteButtons
          sites={JAV_SITES}
          off={quiet}
          say={(site, off) => (off ? `ไม่ดึงจาก ${site} กดเพื่อเปิด` : `ดึงจาก ${site} กดเพื่อปิด`)}
          set={(javSiteSkip) => void p.set({ javSiteSkip })}
          mark="ask"
        />
      </div>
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
      {/* แต่ละเว็บมีแท็บของตัวเองในหน้าต่างเว็บ ดึง JavLibrary กับค้น minnano-av พร้อมกันได้ (BUGS ข้อ 968 พี่กัน "แก้เลยงั้น เเต่ให้ตั้งในตั้งค่าได้") */}
      <div className="setrow" data-jav-tab-per-job>
        <div className="lbl">
          <span>แยกแท็บตามเว็บในหน้าต่างเว็บ</span>
          <span className="small">แต่ละเว็บเปิดในแท็บของตัวเอง ดึงหลายเว็บพร้อมกันได้ ปิดไว้คือทุกเว็บใช้แท็บที่เลือกอยู่แท็บเดียวแบบเดิม</span>
        </div>
        <Switch
          on={p.s.javWebTabPerJob ?? true}
          onChange={(v) => void p.set({ javWebTabPerJob: v })}
          label="แยกแท็บตามเว็บในหน้าต่างเว็บ"
        />
      </div>
      {/* ตัวแปลงชื่อนักแสดงจากคำอ่านคานะ ฝั่ง TS กับ Rust อย่างละสี่รุ่น (BUGS ข้อ 954 พี่กัน "มีปุ่มเลือกที่ตั้งค่า") */}
      <div className="setrow" data-jav-name-reader>
        <div className="lbl">
          <span>ตัวแปลงชื่อนักแสดง</span>
          <span className="small">
            แปลงคำอ่านคานะเป็นชื่อโรมันนามสกุลก่อนตอนดึงข้อมูล รุ่น 3 ใช้ชื่อจาก Javinizer ช่วย รุ่น 4 ใช้ประวัติจาก minnano-av ที่บันทึกไว้
          </span>
        </div>
        {/* กว้างเท่าปุ่มกับดรอปดาวน์อื่นในหน้าคลังหนังผู้ใหญ่ (BUGS ข้อ 954.1 พี่กัน "ทำให้ปุ่มมันยาวเท่าตัวอื่นด้วย") */}
        <div className="setfield">
          <Dropdown
            portal
            fit
            stretch
            label="ตัวแปลงชื่อนักแสดง"
            value={p.s.javNameReader ?? DEFAULT_READER}
            onChange={(v) => void p.set({ javNameReader: v })}
            options={NAME_READERS.map(([value, label]) => ({ value, label }))}
          />
        </div>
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
      <div className="setrow top" data-jav-cover-sites>
        <div className="lbl">
          <span>เว็บที่เอาปก</span>
          <span className="small">ปิดเว็บที่ไม่อยากได้ปก ช่องอื่นยังใช้</span>
        </div>
        <SiteButtons
          sites={[...JAV_SITES, ...HIRES_SITES]}
          off={skip}
          say={(site, off) => (off ? `ไม่เอาปกจาก ${site} กดเพื่อเปิด` : `เอาปกจาก ${site} กดเพื่อปิด`)}
          set={(javCoverSkip) => void p.set({ javCoverSkip })}
          mark="cover"
        />
      </div>
      <div className="setrow top">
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
