/* ตัวช่วยแปล แบบ dialog_translation.cpp ของ Aegisub (แผนหน้าแก้ซับ ขั้น 7 · BUGS ข้อ 109) (แบ่งไฟล์ BUGS ข้อ 1294)
   แบ่งข้อความของบรรทัดเป็นท่อน (ข้อความธรรมดา บล็อกแท็ก บล็อกหมายเหตุ) แปลทีละท่อนข้อความ แท็กอยู่ที่เดิม
   คีย์ลัดตาม Aegisub Enter ยืนยันแล้วไปท่อนถัดไป · Shift+Enter ขึ้นบรรทัด · F8 ยืนยันไม่ย้าย · PageUp PageDown ท่อนก่อนหน้า ถัดไป · Insert แทรกต้นฉบับ · End ฟังเสียง */
import { useEffect, useMemo, useRef, useState } from "react";
import type { SubDoc } from "../../lib/api";
import type { Tip } from "../../lib/codecAdv";
import { edit, getSubEdit, select } from "../../lib/subEdit";
import { fromBox, isAss } from "../../lib/subText";
import Dialog from "../Dialog";
import InfoTip from "../InfoTip";
import { Switch } from "../ui";
import { isKey } from "../../lib/keymap";
import { tip } from "../../lib/tips";

const n0 = (n: number) => n.toLocaleString("en-US");

type Block = { kind: "plain" | "tag" | "note"; text: string };
/** แบ่งข้อความเป็นท่อน (AssDialogue::ParseTags) · SRT แท็ก <…> เป็นบล็อกแท็ก */
export function blocksOf(text: string, ass: boolean): Block[] {
  const out: Block[] = [];
  const re = ass ? /\{[^}]*\}/g : /<[^>]*>/g;
  let last = 0,
    m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ kind: "plain", text: text.slice(last, m.index) });
    out.push({ kind: !ass || m[0].includes("\\") ? "tag" : "note", text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length || !out.length) out.push({ kind: "plain", text: text.slice(last) });
  return out;
}
/** ท่อนที่ข้าม แท็ก หมายเหตุ ท่อนที่มีแต่ช่องว่าง (bad_block กับ Skip Whitespace ที่ค่าตั้งต้นเปิด) */
const bad = (b: Block) => b.kind !== "plain" || !b.text.replace(/\\[Nnh]/g, " ").trim();

const TR_TIP: Tip = tip("ToolDialogs.TR_TIP");

export function TranslateDialog(p: {
  open: boolean;
  onClose: () => void;
  doc: SubDoc;
  onPlay: () => void;
  onSeek: (ms: number) => void;
  onDone: (msg: string) => void;
}) {
  const [blk, setBlk] = useState(0);
  const [tr, setTr] = useState("");
  const [seek, setSeek] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const ass = isAss(p.doc);
  const st = getSubEdit();
  const ev = p.doc.events.find((e) => e.id === st.active) ?? null;
  const row = ev ? p.doc.events.indexOf(ev) : -1;
  const blocks = useMemo(() => (ev ? blocksOf(ev.text, ass) : []), [ev, ass]);
  const focus = () => requestAnimationFrame(() => ta.current?.focus());
  /** หาท่อนที่แปลได้ จากบรรทัด row ท่อน b ไปทาง dir · คืน null ถ้าหมด */
  const find = (r: number, b: number, dir: 1 | -1): { r: number; b: number } | null => {
    const ev2 = p.doc.events;
    for (let i = r; i >= 0 && i < ev2.length; i += dir) {
      const bs = blocksOf(ev2[i].text, ass);
      let k = i === r ? b : dir > 0 ? 0 : bs.length - 1;
      for (; k >= 0 && k < bs.length; k += dir) if (!bad(bs[k])) return { r: i, b: k };
    }
    return null;
  };
  const go = (to: { r: number; b: number } | null) => {
    if (!to) return false;
    const e = getSubEdit().doc?.events[to.r];
    if (!e) return false;
    if (e.id !== getSubEdit().active) {
      select([e.id], e.id);
      if (seek) p.onSeek(e.start);
    }
    setBlk(to.b);
    setTr("");
    setMsg(null);
    focus();
    return true;
  };
  useEffect(() => {
    if (!p.open) return;
    const r = Math.max(0, row);
    // oxlint-disable-next-line react/set-state-in-effect -- ไปท่อนแรกที่แปลได้ตอนเปิด สั่งตารางกับวิดีโอไปด้วยพร้อมกัน
    if (!go(find(r, 0, 1))) {
      setMsg("ไม่มีข้อความให้แปลตั้งแต่บรรทัดนี้ลงไป");
    } else if (seek && ev) p.onSeek(ev.start);
  }, [p.open]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = (next: boolean) => {
    if (!ev || bad(blocks[blk] ?? { kind: "tag", text: "" })) return;
    const value = ass ? tr.replace(/\r\n|\r|\n/g, "\\N") : fromBox(tr, p.doc);
    const text = blocks.map((b, i) => (i === blk ? value : b.text)).join("");
    if (text !== ev.text)
      edit("ตัวช่วยแปล", (d) => ({ ...d, events: d.events.map((e) => (e.id === ev.id ? { ...e, text } : e)) }));
    if (!next) {
      setTr("");
      focus();
      return;
    }
    if (!go(find(row, blk + 1, 1))) {
      p.onDone("ไม่มีบรรทัดให้แปลแล้ว");
      p.onClose();
    }
  };
  const key = (e: React.KeyboardEvent) => {
    // คีย์มาจากทะเบียนกลาง ตั้งใหม่ได้ในหน้าตั้งค่า (BUGS ข้อ 162.3)
    const ne = e.nativeEvent;
    if (isKey(ne, "tr.commit-next")) {
      e.preventDefault();
      commit(true);
    } else if (isKey(ne, "tr.commit")) {
      e.preventDefault();
      commit(false);
    } else if (isKey(ne, "tr.next")) {
      e.preventDefault();
      if (!go(find(row, blk + 1, 1))) setMsg("เป็นท่อนสุดท้ายแล้ว");
    } else if (isKey(ne, "tr.prev")) {
      e.preventDefault();
      if (!go(find(row, blk - 1, -1))) setMsg("เป็นท่อนแรกแล้ว");
    } else if (isKey(ne, "tr.insert")) {
      e.preventDefault();
      insertOrig();
    } else if (isKey(ne, "tr.play") && !tr) {
      e.preventDefault();
      p.onPlay();
    }
  };
  const insertOrig = () => {
    const b = blocks[blk];
    if (!b) return;
    const t = ta.current,
      s = ass ? b.text.replace(/\\N/g, "\n") : b.text;
    if (!t) {
      setTr(tr + s);
      return;
    }
    const a = t.selectionStart,
      z = t.selectionEnd;
    setTr(tr.slice(0, a) + s + tr.slice(z));
    requestAnimationFrame(() => {
      t.focus();
      t.setSelectionRange(a + s.length, a + s.length);
    });
  };
  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="work"
      title="ตัวช่วยแปล"
      width={680}
      actions={
        <>
          <span className="se-dsw2">
            <Switch on={seek} onChange={setSeek} label="พาภาพไปที่บรรทัด" />
            พาภาพไปที่บรรทัด
          </span>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-ghost" onClick={p.onClose}>
            ปิด
          </button>
          <button type="button" className="btn btn-main" onClick={() => commit(true)} title="Enter" data-tr-commit>
            ใส่คำแปลแล้วไปต่อ
          </button>
        </>
      }
    >
      <div className="se-dummy se-cdlg se-trans" data-translate>
        <div className="se-drow">
          <span className="se-dlbl">
            ข้อความเดิม
            <InfoTip title="ตัวช่วยแปล" tip={TR_TIP} />
          </span>
          <span className="small" data-tr-line>
            {ev ? `บรรทัด ${n0(row + 1)} จาก ${n0(p.doc.events.length)}` : "ยังไม่ได้เลือกบรรทัด"}
          </span>
          {/* ข้อความผลอยู่แถวเดียวกับเลขบรรทัด หน้าต่างไม่สูงขึ้นตอนมีข้อความ */}
          {msg && (
            <span className="small se-dlgmsg" role="status" data-dlgmsg>
              {msg}
            </span>
          )}
        </div>
        <div className="se-trorig" data-tr-orig>
          {blocks.map((b, i) => (
            <span key={i} className={b.kind !== "plain" ? "se-trtag" : i === blk ? "se-trcur" : undefined}>
              {ass && b.kind === "plain"
                ? b.text.split("\\N").flatMap((x, j) => (j ? [<br key={j} />, x] : [x]))
                : b.text}
            </span>
          ))}
        </div>
        <div className="se-drow">
          <span className="se-dlbl">คำแปล</span>
          <span className="small">Enter ยืนยันแล้วไปท่อนถัดไป Shift+Enter ขึ้นบรรทัดใหม่</span>
        </div>
        <textarea
          ref={ta}
          className="se-text se-trbox"
          rows={3}
          value={tr}
          onChange={(e) => setTr(e.target.value)}
          onKeyDown={key}
          spellCheck={false}
          aria-label="คำแปลของท่อนที่เน้นสี"
          data-tr-box
        />
        <div className="se-drow se-trbtns">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              if (!go(find(row, blk - 1, -1))) setMsg("เป็นท่อนแรกแล้ว");
            }}
            title="PageUp"
            data-tr-prev
          >
            ท่อนก่อนหน้า
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              if (!go(find(row, blk + 1, 1))) setMsg("เป็นท่อนสุดท้ายแล้ว");
            }}
            title="PageDown"
            data-tr-next
          >
            ข้ามท่อนนี้
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={insertOrig} title="Insert" data-tr-insert>
            แทรกข้อความเดิม
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              p.onPlay();
              focus();
            }}
            title="End"
            data-tr-play
          >
            ฟังเสียง
          </button>
          <span style={{ flex: 1 }} />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => commit(false)}
            title="F8"
            data-tr-preview
          >
            ใส่คำแปลอยู่ท่อนเดิม
          </button>
        </div>
      </div>
    </Dialog>
  );
}
