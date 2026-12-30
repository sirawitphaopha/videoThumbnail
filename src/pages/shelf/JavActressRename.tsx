/* หน้าต่างแก้ชื่อนักแสดง โรมัน ญี่ปุ่น คำอ่าน บันทึกครั้งเดียวเปลี่ยนทุกเรื่อง (BUGS ข้อ 1437 ตัวคิดอยู่ lib/actressNameEdit.ts) */
import { useState } from "react";
import Dialog from "../../components/Dialog";
import InfoTip from "../../components/InfoTip";
import ThaiInput from "../../components/ThaiInput";
import { useToast } from "../../components/Toasts";
import { IbSwap, IbTick, IcClose } from "../../components/icons";
import {
  nameProblems,
  readingCheck,
  saveNames,
  romanFrom,
  takenBy,
  tidyNames,
  type Names,
  type Reading,
} from "../../lib/actressNameEdit";
import { actressRenamed } from "../../lib/actressNav";
import type { Actress } from "../../lib/api";
import { reloadJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import { tip } from "../../lib/tips";
import FieldClip from "./FieldClip";

const ROMAN_TIP = tip("JavActressRename.ROMAN_TIP");
/** คันจิก่อน แล้วคำอ่าน แปลงเป็นโรมันซึ่งเป็นชื่อหลัก (ข้อ 1437.1) */
const FIELDS: { k: keyof Names; what: string; label: string; hint: string; lang?: string }[] = [
  { k: "kanji", what: "ชื่อญี่ปุ่น", label: "ชื่อญี่ปุ่น (คันจิ)", hint: "เช่น 見本花子", lang: "ja" },
  { k: "kana", what: "คำอ่าน", label: "คำอ่าน เว้นวรรคระหว่างนามสกุลกับชื่อ", hint: "เช่น みほん はなこ", lang: "ja" },
  { k: "roman", what: "ชื่อโรมัน", label: "ชื่อโรมัน เป็นชื่อหลักของนักแสดง", hint: "เช่น Mihon Hanako" },
];
const SAY: Record<Reading, string> = {
  same: "ชื่อโรมันตรงกับคำอ่าน",
  differs: "ชื่อโรมันไม่ตรงกับคำอ่าน กดแปลงเป็นโรมันได้",
  joined: "ชื่อโรมันติดกัน เว้นวรรคในคำอ่านแล้วกดแปลงใหม่",
};

export default function JavActressRename(p: {
  names: { old: Names; start: Names };
  /** จำนวนเรื่องของคนนี้ */
  films: number;
  /** นักแสดงทุกคนในคลัง ไว้เตือนชื่อที่ชนกัน */
  all: Actress[];
  onClose: () => void;
}) {
  const toast = useToast();
  const { settings, update } = useSettings();
  const [n, setN] = useState(p.names.start);
  const [busy, setBusy] = useState(false);
  const bad = nameProblems(n),
    read = readingCheck(n),
    other = takenBy(n, p.names.old, p.all),
    next = tidyNames(n);
  const noKana = !n.kana.trim() ? "ใส่คำอ่านก่อน" : bad.kana;
  const why = Object.values(bad)[0] ?? (JSON.stringify(next) === JSON.stringify(p.names.old) ? "ยังไม่ได้แก้อะไร" : "");

  const save = async () => {
    if (busy || why) return;
    setBusy(true);
    try {
      const { films, patch } = await saveNames(p.names.old, next, {
        aliases: settings?.javActressAliases,
        photos: settings?.javActressPhotos,
        favs: settings?.javFavActresses,
      });
      if (patch && !(await update(patch))) throw new Error("แก้ชื่อในข้อมูลหนังแล้ว แต่ย้ายรูปที่เลือกไว้ไม่สำเร็จ");
      await reloadJavMeta();
      actressRenamed(next.roman);
      toast({ kind: "ok", title: `แก้ชื่อเป็น ${next.roman} แล้ว`, detail: `เปลี่ยนใน ${films} เรื่อง` });
      p.onClose();
    } catch (e) {
      setBusy(false);
      toast({ kind: "bad", title: "แก้ชื่อไม่สำเร็จ", detail: String(e) });
    }
  };

  return (
    <Dialog
      open
      onClose={() => !busy && p.onClose()}
      kind="work"
      width={520}
      title="แก้ชื่อนักแสดง"
      actions={
        <>
          <button
            type="button"
            className={"btn " + (busy ? "btn-wait" : "btn-ghost")}
            aria-disabled={busy || undefined}
            onClick={() => !busy && p.onClose()}
          >
            <IcClose size={14} />
            ยกเลิก
          </button>
          <button
            type="button"
            className={"btn " + (busy || why ? "btn-wait" : "btn-main")}
            aria-disabled={busy || !!why || undefined}
            title={why || undefined}
            onClick={() => void save()}
            data-jav-rename-save
          >
            <IbTick size={14} />
            {busy ? "กำลังบันทึก…" : "บันทึก"}
          </button>
        </>
      }
    >
      <div className="javform" data-jav-rename>
        {/* ชื่อก่อนแก้อยู่บนสุดตลอด พิมพ์ทับหรือกดแปลงแล้วยังเห็นว่าเดิมชื่ออะไร (ข้อ 1437.3) */}
        <div className="jren-old" data-jav-rename-old>
          <span>ชื่อเดิม</span>
          <b>{p.names.old.roman}</b>
        </div>
        {FIELDS.map((f) => (
          <div key={f.k} className="javfld">
            <span className="jren-label">
              {f.label}
              {f.k === "roman" && <InfoTip title="ชื่อโรมันคืออะไร" tip={ROMAN_TIP} />}
            </span>
            <div className="jren-row">
              <ThaiInput
                label={f.label}
                value={n[f.k]}
                placeholder={f.hint}
                err={!!bad[f.k]}
                autoFocus={f.k === "kanji"}
                onChange={(v) => setN((x) => ({ ...x, [f.k]: v }))}
                onKeyDown={(e) => {
                  // Enter ตอนกำลังเลือกคันจิเป็นของแป้นพิมพ์ญี่ปุ่น ไม่ใช่การบันทึก
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) void save();
                }}
                inputProps={{ "data-jav-rename-in": f.k }}
                actions={<FieldClip what={f.what} value={n[f.k]} onPaste={(v) => setN((x) => ({ ...x, [f.k]: v }))} />}
              />
              {f.k === "kana" && (
                <button
                  type="button"
                  className={"btn " + (noKana ? "btn-wait" : "btn-main")}
                  aria-disabled={!!noKana || undefined}
                  title={noKana || "แปลงคำอ่านเป็นชื่อโรมัน แทนที่ชื่อโรมันในช่องล่าง"}
                  onClick={() => !noKana && setN((x) => ({ ...x, roman: romanFrom(x) }))}
                  data-jav-rename-make
                >
                  <IbSwap size={14} />
                  แปลงเป็นโรมัน
                </button>
              )}
            </div>
            {bad[f.k] && <small className="jren-bad">{bad[f.k]}</small>}
          </div>
        ))}
        {/* ผลเทียบคำอ่านอยู่ที่เดิมเสมอ หน้าต่างไม่ขยับตอนพิมพ์ */}
        <div
          className={"jren-read " + (read === "same" ? "ok" : read ? "warn" : "")}
          data-jav-rename-read={read ?? "none"}
        >
          {read ? SAY[read] : "ใส่คำอ่านแล้วกดแปลงเป็นโรมัน"}
        </div>
        {other && (
          <div className="jren-read warn">
            ในคลังมี {next.roman} ที่เขียนว่า {other} อยู่แล้ว อาจเป็นคนละคน
          </div>
        )}
        <div className="small">เปลี่ยนให้ทุกเรื่องของคนนี้ {p.films} เรื่อง ดึงข้อมูลใหม่แล้วยังใช้ชื่อที่แก้ไว้</div>
      </div>
    </Dialog>
  );
}
