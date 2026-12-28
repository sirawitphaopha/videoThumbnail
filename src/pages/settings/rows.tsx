/* หน้าตั้งค่า แถวตั้งค่าที่เป็นชิ้นของตัวเอง · บรรทัดรุ่นล่าสุด ความละเอียดกราฟความถี่ แถบภาพรวมตอนเปิด ชื่อยาวเกินช่อง ตัวเล่นหนัง รูปแบบชื่อไฟล์ · รูปกราฟที่บันทึกอยู่ GraphImgRows
   แยกจาก SettingsPage.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 5.2) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน */
import { useState } from "react";
import { type LatestInfo } from "../../lib/api";
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { OV_START_TIP, SPEK_RES_TIP } from "../../lib/graphTips";
import { ovStart, setOvStart, type OvStart } from "../../lib/ovFold";
import { setLongName, useLongName, type LongName } from "../../lib/longName";
import { tip } from "../../lib/tips";
import { Phr, Seg } from "../../components/ui";
import { DEFAULT_PATTERN, PATTERN_TOKENS, patternName } from "../../lib/extractName";
import type { Tip } from "../../lib/codecAdv";
// ช่องพิมพ์ไทยแบบวาดตัวหนังสือแยกชั้น สระบนสระล่างไม่โดนตัด (BUGS ข้อ 495.1)
import ThaiInput from "../../components/ThaiInput";
import { useOnChange } from "../../lib/useOnChange";

/** บรรทัดรุ่นล่าสุดใต้ตัวแปลงแต่ละตัว */
export function LatestLine({ l, onOpen }: { l: LatestInfo; onOpen: (name: string) => void }) {
  const page = (
    <button type="button" className="latlink" onClick={() => onOpen(l.name)} data-latest-page>
      เปิดหน้าโหลด
    </button>
  );
  if (l.state === "ok")
    return (
      <span className="small" data-latest="ok">
        <b className="latok">ล่าสุดแล้ว</b> เว็บ {l.from} ก็เป็นรุ่น {l.latest}
      </span>
    );
  if (l.state === "new")
    return (
      <span className="small" data-latest="new">
        <b className="latnew">มีรุ่นใหม่ {l.latest}</b> ที่ใช้อยู่คือ {l.installed} {page}
      </span>
    );
  if (l.state === "ahead")
    return (
      <span className="small" data-latest="ahead">
        <b className="latok">ใหม่กว่าหน้าเว็บ</b> เว็บ {l.from} ยังเป็น {l.latest}
      </span>
    );
  if (l.state === "missing")
    return (
      <span className="small" data-latest="missing">
        รุ่นล่าสุดบนเว็บคือ {l.latest} {page}
      </span>
    );
  return (
    <span className="small" data-latest="error">
      <b className="latbad">เช็กไม่ได้</b> {l.error}
    </span>
  );
}

/** ความละเอียดตั้งต้นของกราฟความถี่ เก็บในเครื่อง (graph-spek-res ตัวเดียวกับ SPEK_RES_KEY ใน GraphPage.tsx) · กดสลับในหน้ากราฟใช้เฉพาะตอนนั้น
    (BUGS ข้อ 14 พี่กัน "อันนี้ตั้งค่าได้ ว่าจะให้เเสดงกราฟไหนตั้งต้น" · ค่าตั้งต้นละเอียด แคลร์ตั้ง) */
export function SpekResRow() {
  const [v, setV] = useState<"fine" | "coarse">(() => {
    try {
      return localStorage.getItem("graph-spek-res") === "coarse" ? "coarse" : "fine";
    } catch {
      return "fine";
    }
  });
  const pick = (n: "fine" | "coarse") => {
    setV(n);
    try {
      localStorage.setItem("graph-spek-res", n);
    } catch {
      /* เก็บไม่ได้ ใช้ค่าในหน้าไปก่อน */
    }
  };
  return (
    <div className="setrow" data-spekres-default>
      <div className="lbl">
        <span>
          ความละเอียดตั้งต้นของกราฟความถี่ <InfoTip title="ละเอียด กับ ภาพรวม" tip={SPEK_RES_TIP} />
        </span>
        <span className="small">ใช้เมื่อเปิดหน้ากราฟเสียง และเปลี่ยนได้ที่แถบใต้กราฟความถี่</span>
      </div>
      <Seg
        label="ความละเอียดตั้งต้นของกราฟความถี่"
        value={v}
        onChange={pick}
        options={[
          { value: "fine", label: "ละเอียด" },
          { value: "coarse", label: "ภาพรวม" },
        ]}
      />
    </div>
  );
}

/** แถบภาพรวมทั้งไฟล์ของหน้ากราฟเปิดมาพับหรือกาง เก็บในเครื่อง (BUGS ข้อ 50 · ค่าตั้งต้นกางไว้ แคลร์ตั้ง) */
export function OvStartRow() {
  const [v, setV] = useState<OvStart>(ovStart);
  const pick = (n: OvStart) => {
    setV(n);
    setOvStart(n);
  };
  return (
    <div className="setrow" data-ovstart>
      <div className="lbl">
        <span>
          การแสดงแถบภาพรวมทั้งไฟล์ <InfoTip title="แถบภาพรวมทั้งไฟล์" tip={OV_START_TIP} />
        </span>
        <span className="small">ใช้เมื่อเปิดโปรแกรม และพับหรือกางได้ที่ปุ่มข้างแถบในหน้ากราฟเสียง</span>
      </div>
      <Seg
        label="การแสดงแถบภาพรวมทั้งไฟล์"
        value={v}
        onChange={pick}
        options={[
          { value: "open", label: "กางไว้" },
          { value: "fold", label: "พับไว้" },
        ]}
      />
    </div>
  );
}

/** ชื่อที่ยาวเกินช่อง แทนจุดสามจุด (BUGS ข้อ 51 · พี่กันเลือก 15 พ.ย. 2569 "เอาทุกตัว กดเปลี่ยนได้ที่หน้าตังค่า เเต่เเบบ 4 คือตัวหลัก") */
const LONG_NAME_TIP: Tip = tip("rows.LONG_NAME_TIP");
export function LongNameRow() {
  const v = useLongName();
  return (
    <div className="setrow" data-longname-set>
      <div className="lbl">
        <span>
          ชื่อที่ยาวเกินช่อง <InfoTip title="ชื่อที่ยาวเกินช่อง" tip={LONG_NAME_TIP} />
        </span>
        <span className="small">ใช้กับชื่อเรื่องและชื่อไฟล์ทุกจุดในโปรแกรม</span>
      </div>
      <span data-seg-cover>
        <Dropdown
          fit
          label="ชื่อที่ยาวเกินช่อง"
          value={v}
          onChange={(n) => setLongName(n as LongName)}
          options={[
            { value: "slide", label: "เลื่อนให้อ่านจบตอนชี้" },
            { value: "fade", label: "จางท้าย" },
            { value: "year", label: "เก็บปีไว้ท้าย" },
            { value: "two", label: "ขึ้นสองบรรทัด" },
          ]}
        />
      </span>
    </div>
  );
}

/** คำอธิบายตัวเล่นหนังสองแบบของหน้าแก้ซับ */
export const SUB_PLAYER_TIP = tip("rows.SUB_PLAYER_TIP");
/* ---------- รูปแบบชื่อไฟล์ที่แยก (BUGS ข้อ 130) ---------- */
export const PATTERN_TIP: Tip = {
  ...tip("rows.PATTERN_TIP"),
  o: PATTERN_TOKENS.map(([k, v]) => [k, v, "", ""] as [string, string, string, string]),
};

/** ช่องพิมพ์รูปแบบ บันทึกตอนกดออกหรือ Enter · ตัวอย่างชื่อที่จะได้เปลี่ยนตามที่พิมพ์ */
export function PatternRow({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [txt, setTxt] = useState(value);
  useOnChange([value], () => setTxt(value));
  const commit = () => {
    const v = txt.trim() || DEFAULT_PATTERN;
    setTxt(v);
    if (v !== value) onChange(v);
  };
  const sample = patternName(txt, "ดาวเหนือ (2023)", {
    type: "Audio",
    nth: 1,
    lang: "th",
    ext: "ac3",
    delay: -120,
    name: "พากย์ไทย",
  });
  const isDefault = value === DEFAULT_PATTERN && txt === DEFAULT_PATTERN;
  return (
    <div className="patrow">
      <div className="patline">
        <ThaiInput
          className="patinp"
          value={txt}
          label="รูปแบบชื่อไฟล์ที่แยก"
          onChange={setTxt}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          inputProps={{ "data-pattern-input": "" }}
        />
        <button
          type="button"
          className={"btn btn-ghost btn-sm" + (isDefault ? " btn-wait" : "")}
          aria-disabled={isDefault || undefined}
          title={isDefault ? "ใช้ค่าตั้งต้นอยู่แล้ว" : "กลับไปใช้รูปแบบตั้งต้น"}
          onClick={() => {
            if (!isDefault) {
              setTxt(DEFAULT_PATTERN);
              onChange(DEFAULT_PATTERN);
            }
          }}
          data-pattern-reset
        >
          ค่าตั้งต้น
        </button>
      </div>
      <div className="small" data-pattern-preview>
        <Phr>{`ตัวอย่าง เสียงที่ 1 ภาษาไทยดีเลย์ -120 มิลลิวินาที ได้ชื่อ`}</Phr> <b className="patsample">{sample}</b>
      </div>
    </div>
  );
}
