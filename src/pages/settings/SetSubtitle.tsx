/* หัวข้อซับไตเติลในหน้าตั้งค่า (BUGS ข้อ 241.1 กับ 242.2 พี่กันสั่ง "เอาใส่หน้าตั้งค่าหน่อย ให้มันเลือกได้" แล้ว "เอามาเลย" ต่อรายการค่าตั้ง 10 ข้อ)
   ① ตัวตัดคำไทย ② ภาษาของ OCR ③ ความยาวบรรทัด ④ ตัวอักษรต่อวินาที ⑤ ความยาวบรรทัดกับช่องว่าง ⑥ บันทึกอัตโนมัติ ⑦ รหัสอักษรตอนบันทึกเป็นไฟล์ใหม่
   ⑧ ตัวเล่นวิดีโอ (ย้ายมาจากหัวข้อเสียงและซับ) ⑨ คำที่ผู้ใช้เพิ่มลงพจนานุกรม ⑩ ขนาดตัวหนังสือ
   ตัวตัดคำ ภาษา ความยาวบรรทัดของ OCR อยู่ OcrCfg (lib/ocrJob.ts) · ค่าของหน้าแก้ซับอยู่ lib/subPrefs.ts · ตัวเล่นอยู่ค่าตั้งของโปรแกรม */
import SecCard from "./SecCard";
import { useState } from "react";
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { Phr, Seg } from "../../components/ui";
import { setOcrCfg, useOcrJob } from "../../lib/ocrJob";
import { setSubPrefs, SUB_PREFS_DEFAULT, useSubPrefs } from "../../lib/subPrefs";
import type { Tip } from "../../lib/codecAdv";
import { PADDLE_LANGS, setCfg } from "../ocr/tips";
import { SUB_PLAYER_TIP } from "./rows";
import type { SetOpen } from "./setCtx";
import UserDictDialog from "./UserDictDialog";
import { tip } from "../../lib/tips";

export const THAI_SEG_TIP: Tip = tip("SetSubtitle.THAI_SEG_TIP");

/** ช่องตัวเลขที่บีบค่าให้อยู่ในช่วง · พิมพ์ค้างไว้ได้ ออกจากช่องแล้วค่อยบีบ */
function Num(p: {
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  label: string;
  onChange: (v: number) => void;
  data: string;
}) {
  const [txt, setTxt] = useState<string | null>(null);
  const commit = (s: string) => {
    const n = Number(s);
    if (Number.isFinite(n)) p.onChange(Math.min(p.max, Math.max(p.min, Math.round(n / (p.step ?? 1)) * (p.step ?? 1))));
    setTxt(null);
  };
  // กรอบแบบกลางของหน้าตั้งค่า (.imgnum) กว้างเท่ากันทุกช่อง หน่วยอยู่นอกกรอบในช่องกว้างคงที่ กรอบทุกแถวตรงแนวเดียวกัน (BUGS ข้อ 248 248.2)
  return (
    <span className="subnum">
      <label className="imgnum subbox">
        <input
          inputMode="decimal"
          aria-label={p.label}
          value={txt ?? String(p.value)}
          onChange={(e) => setTxt(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
          }}
          data-sub-num={p.data}
        />
      </label>
      <span className="subunit">{p.unit}</span>
    </span>
  );
}

export default function SetSubtitle({ pg }: { pg: SetOpen }) {
  const { sec, toast, mpvOk, set } = pg;
  const settings = pg.settings;
  const { cfg, running } = useOcrJob();
  const sp = useSubPrefs();
  const [dict, setDict] = useState(false);
  const busy = running ? "หยุดอ่าน OCR ก่อนจึงจะเปลี่ยนได้" : undefined;
  const v = (cfg.thaiSeg ?? "kham") as "kham" | "nlpo3" | "";
  const row = (key: string, label: React.ReactNode, note: string, ctl: React.ReactNode) => (
    <div className="setrow" data-sub-row={key}>
      <div className="lbl">
        {label}
        <span className="small">
          <Phr>{note}</Phr>
        </span>
      </div>
      <span className="subctl">{ctl}</span>
    </div>
  );
  return (
    <SecCard id="subtitle" sec={sec}>
      <h3>ซับไตเติล</h3>
      <div className="small" style={{ marginBottom: 6 }}>
        <Phr>ค่าที่ใช้กับหน้าอ่านซับรูป (OCR) และหน้าแก้ซับ ค่าตั้งต้นเท่าที่โปรแกรมใช้มาเดิม</Phr>
      </div>

      <h4 className="imghead">คำไทยและ OCR</h4>
      {row(
        "thaiseg",
        <span>
          ตัวตัดคำไทย <InfoTip title="ตัวตัดคำไทย" tip={THAI_SEG_TIP} />
        </span>,
        "ตัดคำไทยแล้วเทียบรายการคำ ใช้ชี้คำไทยที่อ่านผิดในหน้า OCR ตัดบรรทัดตรงรอยคำ และตรวจคำผิดในหน้าแก้ซับ",
        <>
          <Seg
            small
            label="ตัวตัดคำไทย"
            value={v}
            disabledReason={busy}
            onChange={(thaiSeg) => setOcrCfg({ thaiSeg })}
            options={[
              { value: "kham", label: "kham" },
              { value: "nlpo3", label: "nlpo3" },
              { value: "", label: "ไม่ตรวจคำไทย" },
            ]}
          />
        </>,
      )}
      {row(
        "ocrlang",
        "ภาษาของ OCR",
        "ภาษาที่ตัวอ่าน PaddleOCR อ่าน และพจนานุกรมของตัวแก้คำที่ใช้คู่กัน ค่าเดียวกับที่เลือกในหน้า OCR",
        <Dropdown
          label="ภาษาของ OCR"
          value={cfg.paddle.lang}
          disabled={busy}
          onChange={(lang) => setCfg({ paddle: { ...cfg.paddle, lang } })}
          options={PADDLE_LANGS.map((l) => ({ value: l.value, label: l.label }))}
        />,
      )}
      {row(
        "dict",
        "คำที่เพิ่มลงพจนานุกรม",
        "คำกับชื่อที่เพิ่มจากหน้า OCR ตอนเจอคำที่ไม่รู้จัก ดู แก้ ลบ หรือเพิ่มคำได้",
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDict(true)} data-sub-dict>
          ดูและแก้คำ
        </button>,
      )}

      <h4 className="imghead">บรรทัดซับ</h4>
      {row(
        "maxline",
        "ความยาวบรรทัดสูงสุด",
        "ใช้กับคำสั่งตัดบรรทัดยาวตรงรอยคำในหน้าแก้ซับ และตัวตัดบรรทัดเองหลังอ่าน OCR",
        <Num
          label="ความยาวบรรทัดสูงสุด"
          value={sp.maxLine}
          min={20}
          max={80}
          unit="ตัว"
          data="maxline"
          onChange={(maxLine) => {
            setSubPrefs({ maxLine });
            setOcrCfg({ breakMax: maxLine });
          }}
        />,
      )}
      {row(
        "cps",
        "ตัวอักษรต่อวินาทีสูงสุด",
        "เกินนี้ขึ้นสีแดงในตาราง ช่องแก้ข้อความ และรายการจุดที่ควรแก้ คนดูอ่านไม่ทัน",
        <Num
          label="ตัวอักษรต่อวินาทีสูงสุด"
          value={sp.cpsMax}
          min={8}
          max={40}
          unit="ตัวต่อวินาที"
          data="cps"
          onChange={(cpsMax) => setSubPrefs({ cpsMax })}
        />,
      )}
      {row(
        "dur",
        "ความยาวที่ขึ้นบนจอ",
        "บรรทัดที่สั้นกว่าหรือนานกว่านี้ขึ้นในรายการจุดที่ควรแก้ของหน้าข้อความ",
        <>
          <Num
            label="ขึ้นสั้นสุด"
            value={sp.minDurMs / 1000}
            min={0.2}
            max={5}
            step={0.1}
            unit="วินาที"
            data="mindur"
            onChange={(s) => setSubPrefs({ minDurMs: Math.round(s * 1000) })}
          />
          <span className="small">ถึง</span>
          <Num
            label="ขึ้นนานสุด"
            value={sp.maxDurMs / 1000}
            min={2}
            max={20}
            step={0.5}
            unit="วินาที"
            data="maxdur"
            onChange={(s) => setSubPrefs({ maxDurMs: Math.round(s * 1000) })}
          />
        </>,
      )}
      {row(
        "gap",
        "ช่องว่างขั้นต่ำระหว่างบรรทัด",
        "บรรทัดที่ห่างจากบรรทัดก่อนน้อยกว่านี้ขึ้นในรายการจุดที่ควรแก้ ซับจะกระพริบติดกัน",
        <Num
          label="ช่องว่างขั้นต่ำ"
          value={sp.minGapMs}
          min={0}
          max={500}
          step={10}
          unit="มิลลิวินาที"
          data="gap"
          onChange={(minGapMs) => setSubPrefs({ minGapMs })}
        />,
      )}

      <h4 className="imghead">บันทึกและหน้าตา</h4>
      {row(
        "autosave",
        "บันทึกอัตโนมัติ",
        "เก็บฉบับสำรองของซับที่แก้ค้างไว้ เปิดคืนได้จากปุ่มฉบับบันทึกอัตโนมัติในหน้าแก้ซับ",
        <>
          <Seg
            small
            label="บันทึกอัตโนมัติทุก"
            value={String(sp.autosaveSec)}
            onChange={(s) => setSubPrefs({ autosaveSec: Number(s) })}
            options={[
              { value: "30", label: "30 วินาที" },
              { value: "60", label: "1 นาที" },
              { value: "180", label: "3 นาที" },
              { value: "300", label: "5 นาที" },
              { value: "0", label: "ปิด" },
            ]}
          />
        </>,
      )}
      {/* จำนวนฉบับแยกเป็นแถวของตัวเอง ให้ปุ่มของแถวบันทึกอัตโนมัติตรงแนวกับแถวอื่น (BUGS ข้อ 248.1) */}
      {row(
        "keep",
        "จำนวนฉบับบันทึกอัตโนมัติที่เก็บ",
        "เก็บไว้ต่อไฟล์ซับหนึ่งไฟล์ เกินนี้โปรแกรมลบฉบับที่เก่าที่สุดทิ้ง",
        <Num
          label="จำนวนฉบับที่เก็บต่อไฟล์"
          value={sp.autosaveKeep}
          min={2}
          max={50}
          unit="ฉบับ"
          data="keep"
          onChange={(autosaveKeep) => setSubPrefs({ autosaveKeep })}
        />,
      )}
      {row(
        "enc",
        "รหัสอักษรตอนบันทึกเป็นไฟล์ใหม่",
        "ใช้กับคำสั่งบันทึกเป็นในหน้าแก้ซับ บันทึกทับไฟล์เดิมใช้รหัสของไฟล์นั้นเสมอ",
        <Seg
          small
          label="รหัสอักษรตอนบันทึกเป็นไฟล์ใหม่"
          value={sp.saveEnc}
          onChange={(saveEnc) => setSubPrefs({ saveEnc })}
          options={[
            { value: "keep", label: "ตามไฟล์เดิม" },
            { value: "utf8bom", label: "UTF-8 พร้อม BOM" },
            { value: "utf8", label: "UTF-8" },
          ]}
        />,
      )}
      {settings &&
        row(
          "player",
          <span>
            ตัวเล่นหนังในหน้าแก้ซับ <InfoTip title="ตัวเล่นหนังสองแบบ" tip={SUB_PLAYER_TIP} />
          </span>,
          mpvOk === false
            ? "ไม่พบไฟล์ libmpv-2.dll ในโฟลเดอร์เครื่องมือ โปรแกรมจึงเล่นแบบ Aegisub แทน"
            : "กดปุ่มเล่นใต้ภาพหนังหรือกด Ctrl+P แล้วโปรแกรมเล่นด้วยตัวที่เลือก",
          <Seg
            small
            label="ตัวเล่นหนังในหน้าแก้ซับ"
            value={settings.subPlayer === "aegisub" ? "aegisub" : "mpv"}
            onChange={(sv) => set({ subPlayer: sv })}
            options={[
              { value: "mpv", label: "mpv" },
              { value: "aegisub", label: "แบบ Aegisub" },
            ]}
          />,
        )}
      {row(
        "font",
        "ขนาดตัวหนังสือ",
        "ขนาดตัวหนังสือของช่องแก้ข้อความ ตารางบรรทัดย่อตามสัดส่วน",
        <Seg
          small
          label="ขนาดตัวหนังสือ"
          value={String(sp.fontSize)}
          onChange={(s) => setSubPrefs({ fontSize: Number(s) })}
          options={[14, 15, 16, 18, 20].map((n) => ({
            value: String(n),
            label: n === SUB_PREFS_DEFAULT.fontSize ? `${n} (เดิม)` : String(n),
          }))}
        />,
      )}

      <UserDictDialog open={dict} onClose={() => setDict(false)} toast={toast} />
    </SecCard>
  );
}
