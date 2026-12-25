/* หน้าต่างตัวเลือกการอ่าน กับค้นและแทนที่ ของหน้า OCR (แยกจาก OcrDialogs.tsx BUGS ข้อ 1194) */
import { useState } from "react";
import { useOnChange } from "../../../lib/useOnChange";
import type { Tip } from "../../../lib/codecAdv";
import { tip } from "../../../lib/tips";
import { type OcrRow, setOcrCfg, setPromptUnknown, setRowText, useOcrJob } from "../../../lib/ocrJob";
import { Phr, Switch } from "../../../components/ui";
import Dialog from "../../../components/Dialog";
import { DLG_H, DLG_W } from "./dlgSize";
import { IbSwap, IcClose } from "../../../components/icons";
import InfoTip from "../../../components/InfoTip";
import Dropdown from "../../../components/Dropdown";
import ThaiInput from "../../../components/ThaiInput";

/* ---------- ตัวเลือกการอ่าน (ช่องติ๊กของหน้าต่าง OCR ใน Subtitle Edit กับหน้าต่างตั้งค่า nOCR) ---------- */
const OPT_TIP: Tip = tip("OcrDialogs.OPT_TIP");
const ALGO_TIP: Tip = tip("OcrDialogs.ALGO_TIP");
export function OptionsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { cfg, promptUnknown, running } = useOcrJob();
  const why = running ? "หยุดอ่านก่อนจึงจะเปลี่ยนได้" : undefined;
  const sw = (on: boolean, set: (v: boolean) => void, label: string, note: string, key: string) => (
    <div className="icv-row" key={key} title={why}>
      <Switch
        on={on}
        onChange={(v) => {
          if (!running) set(v);
        }}
        label={label}
      />
      <span>{label}</span>
      <span className="small">{note}</span>
    </div>
  );
  return (
    <Dialog
      open={open}
      onClose={onClose}
      kind="work"
      title="ตัวเลือกการอ่าน"
      width={DLG_W}
      height={DLG_H}
      actions={
        <>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-main" onClick={onClose}>
            <IcClose size={15} />
            ปิด
          </button>
        </>
      }
    >
      <div className="ocr-dlg" data-ocr-options-dlg>
        <div className="small">
          <Phr>ค่าที่ตั้งจำไว้ในเครื่อง ใช้กับการอ่านครั้งต่อไป</Phr> <InfoTip title="ตัวเลือกการอ่าน" tip={OPT_TIP} />
        </div>
        <div className="icv-head">ตัวแก้คำ</div>
        {sw(
          cfg.fix,
          (v) => setOcrCfg({ fix: v }),
          "แก้คำ OCR",
          cfg.dict ? `ภาษา ${cfg.lang3} พจนานุกรม ${cfg.dict}` : `ภาษา ${cfg.lang3 || "ไม่มีรายการแก้คำ"} ยังไม่มีพจนานุกรม`,
          "fix",
        )}
        {sw(cfg.guess, (v) => setOcrCfg({ guess: v }), "เดาคำที่ไม่รู้จัก", "ใช้กับคำที่พจนานุกรมไม่รู้จัก", "guess")}
        {sw(promptUnknown, setPromptUnknown, "ถามคำที่ไม่รู้จักทีละคำ", "หยุดถามระหว่างอ่าน", "prompt")}
        {sw(
          cfg.autoBreak,
          (v) => setOcrCfg({ autoBreak: v }),
          "ตัดบรรทัดเอง",
          "อ่านได้เกินสองบรรทัดแล้วตัดใหม่ให้เหลือสองบรรทัด",
          "ab",
        )}
        {/* ตัวตัดคำไทย ตรวจคำผิดภาษาไทย (BUGS ข้อ 236.11) */}
        <div className="icv-row" title={why} data-opt-thaiseg>
          <span className="icv-lbl">ตัวตัดคำไทย</span>
          <Dropdown
            label="ตัวตัดคำไทย"
            value={cfg.thaiSeg ?? "kham"}
            onChange={(v) => setOcrCfg({ thaiSeg: v })}
            disabled={why}
            options={[
              { value: "kham", label: "kham" },
              { value: "nlpo3", label: "nlpo3" },
              { value: "", label: "ไม่ตรวจคำไทย" },
            ]}
          />
          <span className="small">ตัดคำแล้วเทียบรายการคำไทย ใช้กับพจนานุกรม th_TH</span>
        </div>
        <div className="icv-head">ตัวสอนเอง</div>
        {sw(cfg.teach, (v) => setOcrCfg({ teach: v }), "หยุดสอนตัวที่ไม่รู้จัก", "ปิดไว้ใส่ * แทน", "teach")}
        {sw(cfg.fallback, (v) => setOcrCfg({ fallback: v }), "ฐานสำรอง", "nOCR กับ Binary OCR ช่วยกันอ่าน", "fb")}
        {sw(cfg.italic, (v) => setOcrCfg({ italic: v }), "ลองบิดตัวเอียง", "จับคู่ไม่ได้แล้วลองบิดให้ตั้งตรง", "it")}
        {sw(cfg.lastDitch, (v) => setOcrCfg({ lastDitch: v }), "เดาตัวที่ใกล้ที่สุด", "ไม่หยุดสอน ใช้ตัวที่ใกล้ที่สุดในฐานแทน", "ld")}
        <div className="icv-row">
          <span className="icv-lbl">
            เส้นตอนสอน
            <InfoTip title="เส้นที่ใช้เทียบ" tip={tip("OcrDialogs.inline")} />
          </span>
          <input
            className="inp"
            style={{ width: 70 }}
            inputMode="numeric"
            value={cfg.lines}
            disabled={running}
            title={why}
            onChange={(e) => setOcrCfg({ lines: Math.max(5, Math.min(300, parseInt(e.target.value, 10) || 0)) })}
            data-opt-lines
          />
          <span className="icv-lbl" style={{ width: "auto" }}>
            วิธีวาด
            <InfoTip title="วิธีวาดเส้น" tip={ALGO_TIP} />
          </span>
          <Dropdown
            label="วิธีวาดเส้น"
            value={cfg.algo}
            onChange={(v) => setOcrCfg({ algo: v })}
            disabled={why}
            options={[
              { value: "Random", label: "สุ่มเส้น" },
              { value: "SkeletonDistance", label: "ตามโครงตัวอักษร" },
              { value: "EdgeHough", label: "ตามขอบตัวอักษร" },
            ]}
          />
        </div>
      </div>
    </Dialog>
  );
}

/* ---------- ค้นและแทนที่ (FindReplace ของหน้าต่าง OCR ใน Subtitle Edit) ---------- */
export function FindDialog({ open, onClose, rows }: { open: boolean; onClose: () => void; rows: OcrRow[] }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [done, setDone] = useState<number | null>(null);
  useOnChange([open], () => {
    if (open) setDone(null);
  });
  const hits = a ? rows.filter((r) => r.text.includes(a)).length : 0;
  const run = () => {
    if (!a) return;
    let n = 0;
    rows.forEach((r, k) => {
      if (r.text.includes(a)) {
        setRowText(k, r.text.split(a).join(b));
        n++;
      }
    });
    setDone(n);
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      kind="work"
      title="ค้นและแทนที่"
      width={DLG_W}
      height={DLG_H}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <IcClose size={15} />
            ปิด
          </button>
          <span style={{ flex: 1 }} />
          <button
            type="button"
            className={"btn " + (hits ? "btn-main" : "btn-wait")}
            aria-disabled={!hits || undefined}
            title={hits ? `แทนที่ใน ${hits} บรรทัด` : "ไม่เจอคำที่ค้นในบรรทัดไหน"}
            onClick={() => {
              if (hits) run();
            }}
            data-find-run
          >
            <IbSwap size={15} />
            แทนที่ทั้งหมด
          </button>
        </>
      }
    >
      <div className="ocr-dlg" data-ocr-find-dlg>
        <div className="small">
          <Phr>แทนที่ข้อความในทุกบรรทัดที่อ่านแล้ว ตรงตัวพิมพ์เล็กใหญ่ ไฟล์ยังไม่ถูกแตะจนกว่าจะส่งออก</Phr>
        </div>
        <div className="icv-row">
          <span className="icv-lbl">ค้นหา</span>
          <ThaiInput
            style={{ width: 320 }}
            value={a}
            onChange={(t) => {
              setA(t);
              setDone(null);
            }}
            label="ค้นหา"
            inputProps={{ "data-find-a": "" }}
          />
        </div>
        <div className="icv-row">
          <span className="icv-lbl">แทนที่ด้วย</span>
          <ThaiInput
            style={{ width: 320 }}
            value={b}
            onChange={setB}
            label="แทนที่ด้วย"
            inputProps={{ "data-find-b": "" }}
          />
        </div>
        <div className="small" data-find-status>
          {done != null ? `แทนที่แล้ว ${done} บรรทัด` : a ? `เจอใน ${hits} บรรทัด` : "พิมพ์คำที่จะค้น"}
        </div>
      </div>
    </Dialog>
  );
}
