/* ช่องแก้ข้อความล่างตารางของหน้า OCR (แยกจาก OcrTable.tsx BUGS ข้อ 1194) */
import HelperText from "./HelperText";
import { useRef, useState } from "react";
import { type OcrRow, rowReasons, setRowOk, setRowText, useOcrJob } from "../../lib/ocrJob";
import type { OcrReason, SubImg } from "../../lib/api";
import { FrameRing, ImgOut, useFrame } from "./ocrFrame";
import { kinds, POS_TIP, REASON_NAME, TEACH_OFF, ts } from "./tips";
import { Keep, Phr, Switch } from "../../components/ui";
import { hasTop, ScreenImg } from "./images";
import { IbBold, IbItalic, IbPencil, IbTick, IbTrash, IcPaste, IcSearch } from "../../components/icons";
import { MATCH } from "./EngineRow";
import InfoTip from "../../components/InfoTip";
import Dropdown from "../../components/Dropdown";

/** ปุ่มตรวจบรรทัดกดไม่ได้กับตัวอ่านที่ไม่มีฐานตัวอักษร */
const INSPECT_OFF = "ตรวจบรรทัดได้เฉพาะตัวอ่านที่สอนเอง nOCR Binary OCR และตัวสอนเอง";

/* ---------- ช่องแก้ข้อความล่างตาราง ---------- */
/** ใส่แท็กรอบส่วนที่เลือกในช่องพิมพ์ ไม่ได้เลือกใส่ทั้งข้อความ · กดซ้ำเอาแท็กออก */
function wrapTag(ta: HTMLTextAreaElement | null, text: string, tag: "i" | "b"): string {
  const open = `<${tag}>`,
    close = `</${tag}>`;
  if (!ta || ta.selectionStart === ta.selectionEnd) {
    const all = text.startsWith(open) && text.endsWith(close);
    return all ? text.slice(open.length, -close.length) : `${open}${text}${close}`;
  }
  const a = ta.selectionStart,
    b = ta.selectionEnd,
    mid = text.slice(a, b);
  return (
    text.slice(0, a) +
    (mid.startsWith(open) && mid.endsWith(close) ? mid.slice(open.length, -close.length) : `${open}${mid}${close}`) +
    text.slice(b)
  );
}

type EditAreaProps = {
  i: number;
  rows: OcrRow[];
  movie: string;
  imgs: Map<number, SubImg>;
  setSel: (i: number) => void;
  onTeach: () => void;
  onUnknown: (w: string, i: number) => void;
  onInspect: () => void;
  picked: number;
  onDelete: () => void;
  onFill: () => void;
  clipMsg: string | null;
};
/** รายการจุดที่ต้องตรวจ คำที่ไม่รู้จัก ที่แก้ให้ และภาพหนังของบรรทัดที่เลือก */
function useEditArea({
  i,
  rows,
  movie,
  imgs,
  setSel,
  onTeach,
  onUnknown,
  onInspect,
  picked,
  onDelete,
  onFill,
  clipMsg,
}: EditAreaProps) {
  const r = rows[i];
  const [tab, setTab] = useState<"flag" | "word" | "fix" | "guess">("flag");
  const [frameOn, setFrameOn] = useState(true);
  const ta = useRef<HTMLTextAreaElement>(null);
  const frame = useFrame(movie, r, frameOn);
  const flagged = rows.map((x, k) => ({ x, k })).filter(({ x }) => rowReasons(x).length);
  const words = rows.flatMap((x, k) =>
    x.line && !x.ok ? x.line.unknown.filter((w) => x.text.includes(w)).map((w) => ({ w, k })) : [],
  );
  const fixes = rows.flatMap((x, k) => (x.line ? x.line.fixes.map((f) => ({ f, k })) : []));
  const guesses = rows.flatMap((x, k) => (x.line ? x.line.guesses.map((f) => ({ f, k })) : []));
  const helper = r?.line?.reasons.find((x) => x.kind === "disagree") as
    Extract<OcrReason, { kind: "disagree" }> | undefined;
  const { cfg, running } = useOcrJob();
  if (!r) return null;
  const set = (t: string) => setRowText(i, t);
  return {
    r,
    i,
    movie,
    frameOn,
    setFrameOn,
    imgs,
    frame,
    set,
    ta,
    cfg,
    running,
    onInspect,
    picked,
    onFill,
    onDelete,
    clipMsg,
    helper,
    tab,
    setTab,
    flagged,
    words,
    fixes,
    guesses,
    setSel,
    onUnknown,
    rows,
    onTeach,
  };
}
export type EditAreaPg = NonNullable<ReturnType<typeof useEditArea>>;

/** ฝั่งซ้าย ภาพบนจอกับสวิตช์ภาพหนัง */
function EditPic({ pg }: { pg: EditAreaPg }) {
  const { r, i, movie, frameOn, setFrameOn, imgs, frame } = pg;
  return (
    <div className="ocr-editl">
      {/* เวลาอยู่ในคำบอกตอนชี้ หัวช่องแคบ ใส่ปุ่มคัดลอกบันทึกภาพแล้วชื่อตกสองบรรทัด เวลาตัวอักษรถ่าง (เจอตอนดูภาพ 16 พ.ย. 2569) */}
      <div className="ocr-edhead">
        <b title={`${ts(r.item.start)}${r.item.end != null ? `–${ts(r.item.end)}` : ""}`} data-ocr-edtitle>
          ภาพ {r.item.n}
        </b>
        <span style={{ flex: 1 }} />
        <ImgOut i={i} n={r.item.n} />
        <label
          className={"sv-frame" + (movie ? "" : " off")}
          title={movie ? undefined : "ซับที่เปิดจากไฟล์ซับ ไม่มีไฟล์หนังให้ดึงภาพ"}
        >
          <Switch
            on={frameOn && !!movie}
            onChange={(v) => {
              if (movie) setFrameOn(v);
            }}
            label="ภาพจากหนังข้างหลังซับ"
          />
          <span>ภาพหนัง</span>
        </label>
      </div>
      {/* ระหว่างดึงภาพหนังข้างหลังซับ วงหมุนทับช่องภาพแบบหน้าแตกเฟรม (BUGS ข้อ 264 พี่กันสั่ง "ถ้ามันรันอยู่ ก็ใส่บาร์บอกหน่อยยย") */}
      <div className="ocr-scrwrap">
        <ScreenImg img={imgs.get(r.item.n)} n={r.item.n} frame={frameOn ? frame : null} />
        {frameOn && !!movie && !frame && <FrameRing />}
      </div>
    </div>
  );
}

/** ตรงกลาง ช่องข้อความกับปุ่มเหนือช่อง */
function EditText({ pg }: { pg: EditAreaPg }) {
  const { r, set, ta, cfg, running, onInspect, picked, onFill, onDelete, clipMsg, helper } = pg;
  return (
    <div className="ocr-editm">
      <div className="ocr-edhead">
        <b>ข้อความ</b>
        <span style={{ flex: 1 }} />
        <button
          type="button"
          className="btn btn-ghost btn-sm ocr-ic"
          title="ตัวหนา Ctrl+B"
          aria-label="ตัวหนา"
          disabled={r.state !== "done"}
          onClick={() => set(wrapTag(ta.current, r.text, "b"))}
        >
          <IbBold size={14} />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm ocr-ic"
          title="ตัวเอียง Ctrl+I"
          aria-label="ตัวเอียง"
          disabled={r.state !== "done"}
          onClick={() => set(wrapTag(ta.current, r.text, "i"))}
        >
          <IbItalic size={14} />
        </button>
        {/* ระหว่างอ่านกดไม่ได้ · หน้าต่างตรวจบรรทัดกับงานอ่านใช้ตัวรอคำตอบสอนตัวเดียวกัน คำตอบหนึ่งหายแล้วค้าง (ผู้ช่วยตรวจทาน U7) */}
        <button
          type="button"
          className={"btn btn-sm " + (MATCH.includes(cfg.engine) && !running ? "btn-ghost" : "btn-wait")}
          aria-disabled={!MATCH.includes(cfg.engine) || running || undefined}
          title={
            running
              ? "หยุดอ่านก่อน แล้วค่อยตรวจบรรทัด"
              : MATCH.includes(cfg.engine)
                ? "แยกบรรทัดเป็นตัว ๆ ดูว่าแต่ละตัวจับคู่กับอะไรในฐาน แก้ ลบ เพิ่มคู่ Ctrl+Shift+I"
                : INSPECT_OFF
          }
          onClick={() => {
            if (MATCH.includes(cfg.engine) && !running) onInspect();
          }}
          data-ocr-inspect
        >
          <IcSearch size={14} />
          ตรวจบรรทัด
        </button>
        <button
          type="button"
          className={"btn btn-sm ocr-ic " + (picked > 1 && !running ? "btn-ghost" : "btn-wait")}
          aria-disabled={picked < 2 || running || undefined}
          aria-label="เติมข้อความจากคลิปบอร์ด"
          title={
            running
              ? "หยุดอ่านก่อน"
              : picked > 1
                ? `ใส่ข้อความในคลิปบอร์ดลง ${picked} บรรทัดที่เลือก Ctrl+Shift+V`
                : "เลือกตั้งแต่สองบรรทัดในตาราง (กด Ctrl หรือ Shift ค้างแล้วคลิก) เพื่อใส่ข้อความในคลิปบอร์ดเหมือนกันทุกบรรทัด"
          }
          onClick={() => {
            if (picked > 1 && !running) onFill();
          }}
          data-ocr-fill
        >
          <IcPaste size={14} />
        </button>
        <button
          type="button"
          className={"btn btn-sm ocr-ic " + (running ? "btn-wait" : "btn-ghost")}
          aria-disabled={running || undefined}
          aria-label="ลบบรรทัด"
          title={
            running
              ? "ระหว่างอ่านลบบรรทัดไม่ได้"
              : picked > 1
                ? `ลบ ${picked} บรรทัดที่เลือก Delete`
                : "ลบบรรทัดนี้ออกจากรายการ Delete"
          }
          onClick={() => {
            if (!running) onDelete();
          }}
          data-ocr-del
        >
          <IbTrash size={14} />
        </button>
      </div>
      {clipMsg && (
        <div className="small ocr-clipmsg" data-ocr-clipmsg>
          {clipMsg}
        </div>
      )}
      <textarea
        ref={ta}
        className="inp ocr-ta"
        value={r.text}
        spellCheck={false}
        disabled={r.state !== "done"}
        placeholder={r.state === "done" ? "ภาพนี้ไม่มีข้อความ" : "ยังไม่ได้อ่านภาพนี้"}
        data-ocr-text
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.ctrlKey && (e.key === "i" || e.key === "b")) {
            e.preventDefault();
            set(wrapTag(ta.current, r.text, e.key as "i" | "b"));
          }
        }}
      />
      {hasTop(r) && (
        <div className="small ocr-posnote">
          <span className="ocr-pos">บนจอ</span>
          <Phr>บรรทัดนี้อยู่บนจอ ตอนส่งออกจะเก็บตำแหน่งไว้</Phr>
          <InfoTip title="ตำแหน่งบนจอ" tip={POS_TIP} />
        </div>
      )}
      {helper && !r.ok && (
        <div className="small ocr-other" data-ocr-helper>
          <span className="ocr-otherl">{helper.engine}อ่านได้</span>
          <HelperText main={r.text} helper={helper.text} />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => set(helper.text)}>
            ใช้คำนี้
          </button>
        </div>
      )}
    </div>
  );
}

/** ฝั่งขวา รายการที่ต้องดู กับปุ่มสอนและถูกแล้ว */
function EditList({ pg }: { pg: EditAreaPg }) {
  const { tab, setTab, flagged, words, fixes, guesses, i, setSel, onUnknown, rows, cfg, onTeach, r } = pg;
  return (
    <div className="ocr-editr">
      <div className="ocr-edhead">
        <b>รายการ</b>
        <Dropdown
          label="รายการ"
          value={tab}
          onChange={setTab}
          stretch
          options={[
            { value: "flag", label: `จุดที่ต้องตรวจ ${flagged.length} จุด` },
            { value: "word", label: `คำที่ไม่รู้จัก ${words.length} คำ` },
            { value: "fix", label: `ที่ตัวแก้คำแก้ให้ ${fixes.length} จุด` },
            { value: "guess", label: `คำที่เดา ${guesses.length} คำ` },
          ]}
        />
      </div>
      <div className="ocr-elist" data-ocr-list={tab}>
        {tab === "flag" &&
          flagged.map(({ x, k }) => (
            <button key={k} type="button" className={"ocr-eitem" + (k === i ? " on" : "")} onClick={() => setSel(k)}>
              <b>ภาพ {x.item.n}</b>
              <span>
                {kinds(rowReasons(x))
                  .map((f) => REASON_NAME[f])
                  .join(" และ ")}
              </span>
            </button>
          ))}
        {tab === "word" &&
          words.map(({ w, k }) => (
            <button
              key={w + k}
              type="button"
              className={"ocr-eitem" + (k === i ? " on" : "")}
              onClick={() => {
                setSel(k);
                onUnknown(w, k);
              }}
            >
              <b>{w}</b>
              <span>ภาพ {rows[k].item.n} กดเพื่อแก้</span>
            </button>
          ))}
        {tab === "fix" &&
          fixes.map(({ f, k }, n) => (
            <button key={n} type="button" className="ocr-eitem" onClick={() => setSel(k)}>
              <b>ภาพ {rows[k].item.n}</b>
              <span>
                {f[0]} → {f[1]}
              </span>
            </button>
          ))}
        {tab === "guess" &&
          guesses.map(({ f, k }, n) => (
            <button key={n} type="button" className="ocr-eitem" onClick={() => setSel(k)}>
              <b>ภาพ {rows[k].item.n}</b>
              <span>
                {f[0]} → {f[1]}
              </span>
            </button>
          ))}
      </div>
      <div className="ocr-eact">
        <button
          type="button"
          className={"btn ocr-w2 " + (MATCH.includes(cfg.engine) ? "btn-ghost" : "btn-wait")}
          aria-disabled={!MATCH.includes(cfg.engine) || undefined}
          title={MATCH.includes(cfg.engine) ? "อ่านภาพนี้ใหม่แล้วหยุดสอนทุกตัวที่ฐานไม่รู้จัก" : TEACH_OFF}
          onClick={() => {
            if (MATCH.includes(cfg.engine)) onTeach();
          }}
          data-ocr-teach
        >
          <IbPencil size={15} />
          สอนตัวอักษร
        </button>
        <button
          type="button"
          className={"btn ocr-w2 " + (r.state === "done" ? "btn-ghost" : "btn-wait")}
          aria-disabled={r.state !== "done" || undefined}
          title={r.state === "done" ? (r.ok ? "เอาเครื่องหมายตรวจแล้วออก" : "บรรทัดนี้ถูกแล้ว ไม่ต้องตรวจ") : "ยังไม่ได้อ่านภาพนี้"}
          onClick={() => {
            if (r.state !== "done") return;
            setRowOk(i, !r.ok);
            if (!r.ok) {
              const nx = flagged.find(({ k }) => k > i);
              if (nx) setSel(nx.k);
            }
          }}
          data-ocr-ok
        >
          <IbTick size={15} />
          <Keep all={["ถูกแล้ว", "ยกเลิกถูก"]}>{r.ok ? "ยกเลิกถูก" : "ถูกแล้ว"}</Keep>
        </button>
      </div>
    </div>
  );
}

export function EditArea(props: EditAreaProps) {
  const pg = useEditArea(props);
  if (!pg) return null;

  return (
    <div className="ocr-edit" data-ocr-edit>
      <EditPic pg={pg} />
      <EditText pg={pg} />
      <EditList pg={pg} />
    </div>
  );
}
