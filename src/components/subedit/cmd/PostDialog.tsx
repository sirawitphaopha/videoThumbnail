/* หน้าต่างปรับเวลาทั้งไฟล์ (dialog_timing_processor.cpp ของ Aegisub) · ไม่แก้เอกสารเอง ส่งค่าให้หน้าแก้ซับ
   แยกจาก CmdDialogs.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { useRef, useState } from "react";
import type { SubDoc } from "../../../lib/api";
import type { Tip } from "../../../lib/codecAdv";
import { type PostOpts } from "../../../lib/subCmds";
import { isAss } from "../../../lib/subText";
import { tip } from "../../../lib/tips";
import Dialog from "../../Dialog";
import { load, save, num, Row, Sw, useFocusOpen, Status, useOnOpen } from "./cmdShared";

const POST_TIP: Tip = tip("CmdDialogs.POST_TIP");
type PostSt = {
  li: boolean;
  liv: string;
  lo: boolean;
  lov: string;
  adj: boolean;
  gap: string;
  ov: string;
  bias: string;
  kf: boolean;
  sb: string;
  sa: string;
  eb: string;
  ea: string;
  onlySel: boolean;
};
const PS_DEF: PostSt = {
  li: true,
  liv: "100",
  lo: true,
  lov: "350",
  adj: true,
  gap: "300",
  ov: "50",
  bias: "90",
  kf: true,
  sb: "200",
  sa: "150",
  eb: "200",
  ea: "250",
  onlySel: false,
};

export function PostDialog(p: {
  open: boolean;
  onClose: () => void;
  doc: SubDoc;
  keys: boolean;
  selCount: number;
  onRun: (o: PostOpts) => string | null;
}) {
  const [s, setS] = useState<PostSt>(PS_DEF);
  const [styles, setStyles] = useState<Set<string>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);
  useFocusOpen(p.open, first);
  const names = isAss(p.doc) ? p.doc.styles.map((x) => x.fields[0]) : [];
  useOnOpen(p.open, () => {
    setS(load("se-post", PS_DEF));
    setStyles(new Set(names));
    setErr(null);
  });
  const n = (k: keyof PostSt) => num(String(s[k]));
  const inp = (k: keyof PostSt, label: string, on: boolean, unit = "ms") => (
    <label className="se-f se-pin">
      {label}
      <input
        data-digits
        ref={k === "liv" ? first : undefined}
        className={"inp se-num4" + (on && n(k) == null ? " err" : "")}
        value={String(s[k])}
        disabled={!on}
        onChange={(e) => setS({ ...s, [k]: e.target.value })}
        aria-label={`${label || "ระยะ"} ${unit}`}
        data-post={k}
      />
      {unit}
    </label>
  );
  const bad =
    (s.li && n("liv") == null) ||
    (s.lo && n("lov") == null) ||
    (s.adj && [n("gap"), n("ov"), n("bias")].some((x) => x == null)) ||
    (s.kf && p.keys && [n("sb"), n("sa"), n("eb"), n("ea")].some((x) => x == null));
  const why = bad
    ? "ตัวเลขบางช่องอ่านไม่ออก"
    : s.onlySel && !p.selCount
      ? "ยังไม่ได้เลือกบรรทัด"
      : !(s.li || s.lo || s.adj || (s.kf && p.keys))
        ? "ยังไม่ได้เปิดกติกาสักข้อ"
        : null;
  const run = () => {
    if (why) return;
    save("se-post", s);
    const r = p.onRun({
      leadIn: s.li ? n("liv") : null,
      leadOut: s.lo ? n("lov") : null,
      adjacent: s.adj
        ? { gap: n("gap")!, overlap: n("ov")!, bias: Math.min(100, Math.max(0, n("bias")!)) / 100 }
        : null,
      keys: s.kf && p.keys ? { sb: n("sb")!, sa: n("sa")!, eb: n("eb")!, ea: n("ea")! } : null,
      onlySel: s.onlySel,
      styles: names.length && styles.size !== names.length ? styles : null,
    });
    if (r) setErr(r);
    else p.onClose();
  };
  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="work"
      title="ปรับเวลาทั้งไฟล์"
      width={700}
      actions={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setS(PS_DEF);
              setStyles(new Set(names));
            }}
            data-post-reset
          >
            ค่าตั้งต้นของ Aegisub
          </button>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-ghost" onClick={p.onClose}>
            ยกเลิก
          </button>
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={run}
            data-post-run
          >
            ปรับเวลา
          </button>
        </>
      }
    >
      <div className="se-dummy se-cdlg" data-post>
        <Row label="เผื่อหน้า" tip={POST_TIP}>
          <Sw on={s.li} set={(v) => setS({ ...s, li: v })} label="เปิด" data="li" />
          {inp("liv", "", s.li)}
        </Row>
        <Row label="เผื่อท้าย">
          <Sw on={s.lo} set={(v) => setS({ ...s, lo: v })} label="เปิด" data="lo" />
          {inp("lov", "", s.lo)}
        </Row>
        <Row label="ต่อบรรทัด">
          <Sw on={s.adj} set={(v) => setS({ ...s, adj: v })} label="เปิด" data="adj" />
          {inp("gap", "ห่างไม่เกิน", s.adj)}
          {inp("ov", "ซ้อนไม่เกิน", s.adj)}
          {inp("bias", "จุดต่อ", s.adj, "%")}
        </Row>
        <Row label="keyframe">
          <span title={p.keys ? undefined : "ยังไม่มีวิดีโอหรือ keyframe"} style={{ display: "contents" }}>
            <Sw on={s.kf && p.keys} set={(v) => p.keys && setS({ ...s, kf: v })} label="เปิด" data="kf" />
          </span>
        </Row>
        <Row label="เวลาเริ่ม">
          {inp("sb", "ก่อน keyframe ไม่เกิน", s.kf && p.keys)}
          {inp("sa", "หลังไม่เกิน", s.kf && p.keys)}
        </Row>
        <Row label="เวลาจบ">
          {inp("eb", "ก่อน keyframe ไม่เกิน", s.kf && p.keys)}
          {inp("ea", "หลังไม่เกิน", s.kf && p.keys)}
        </Row>
        <Row label="บรรทัด">
          <Sw
            on={s.onlySel}
            set={(v) => setS({ ...s, onlySel: v })}
            label={`เฉพาะที่เลือก (${p.selCount} บรรทัด)`}
            data="onlySel"
          />
        </Row>
        {names.length > 1 && (
          <Row label="สไตล์">
            <span className="se-dstyles">
              {names.map((nm) => (
                <label key={nm} className="se-dchk">
                  <input
                    type="checkbox"
                    checked={styles.has(nm)}
                    onChange={(e) => {
                      const x = new Set(styles);
                      if (e.target.checked) x.add(nm);
                      else x.delete(nm);
                      setStyles(x);
                    }}
                  />
                  {nm}
                </label>
              ))}
            </span>
          </Row>
        )}
        <Status msg={err} bad />
      </div>
    </Dialog>
  );
}
