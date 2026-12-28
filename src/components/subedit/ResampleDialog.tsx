/* เปลี่ยนความละเอียดของคำบรรยาย แบบ dialog_resample.cpp ของ Aegisub (แผนหน้าแก้ซับ ขั้น 7 · BUGS ข้อ 109) · ตรรกะอยู่ lib/subResample.ts (แบ่งไฟล์ BUGS ข้อ 1294) */
import { useEffect, useRef, useState } from "react";
import type { SubDoc } from "../../lib/api";
import type { Tip } from "../../lib/codecAdv";
import { edit } from "../../lib/subEdit";
import { arChanged, resample, type ArMode } from "../../lib/subResample";
import { infoGet, playRes } from "../../lib/subStyle";
import { isAss } from "../../lib/subText";
import Dialog from "../Dialog";
import InfoTip from "../InfoTip";
import { Phr, Seg, Switch } from "../ui";
import { tip } from "../../lib/tips";
import { useOnChange } from "../../lib/useOnChange";

const n0 = (n: number) => n.toLocaleString("en-US");

const RES_TIP: Tip = tip("ToolDialogs.RES_TIP");
const AR_TIP: Tip = tip("ToolDialogs.AR_TIP");
const PRESETS: [number, number][] = [
  [640, 360],
  [1280, 720],
  [1920, 1080],
  [3840, 2160],
];

export function ResampleDialog(p: {
  open: boolean;
  onClose: () => void;
  doc: SubDoc;
  video: [number, number] | null;
  onDone: (msg: string) => void;
}) {
  const [src, setSrc] = useState<[string, string]>(["", ""]);
  const [dst, setDst] = useState<[string, string]>(["", ""]);
  const [mode, setMode] = useState<ArMode>("add");
  const [mg, setMg] = useState<[string, string, string, string]>(["0", "0", "0", "0"]);
  const [sym, setSym] = useState(true);
  const first = useRef<HTMLInputElement>(null);
  const [sw, sh] = playRes(p.doc);
  useOnChange([p.open], () => {
    if (!p.open) return;
    setSrc([String(sw), String(sh)]);
    setDst(p.video ? [String(p.video[0]), String(p.video[1])] : [String(sw), String(sh)]);
    setMode("add");
    setMg(["0", "0", "0", "0"]);
    setSym(true);
  });
  useEffect(() => {
    if (!p.open) return;
    const t = setTimeout(() => first.current?.select(), 0);
    return () => clearTimeout(t);
  }, [p.open]);
  const iv = (s: string) => (/^\d+$/.test(s.trim()) && parseInt(s, 10) > 0 ? parseInt(s, 10) : null);
  const mv = (s: string) => (/^-?\d+$/.test(s.trim()) ? parseInt(s, 10) : null);
  const S = [iv(src[0]), iv(src[1]), iv(dst[0]), iv(dst[1])];
  const M = mg.map(mv);
  const okNums = S.every((x) => x != null);
  const changedAr = okNums && arChanged({ srcW: S[0]!, srcH: S[1]!, dstW: S[2]!, dstH: S[3]! });
  const manual = changedAr && mode === "manual";
  const why = !isAss(p.doc)
    ? "ซับ SRT ไม่มีขนาดภาพ เปลี่ยนเป็น ASS ก่อน"
    : !okNums
      ? "ขนาดต้องเป็นจำนวนเต็มมากกว่า 0"
      : manual && M.some((x) => x == null)
        ? "ระยะขอบต้องเป็นจำนวนเต็ม"
        : S[0] === S[2] && S[1] === S[3] && !manual
          ? "ขนาดใหม่เท่าขนาดเดิม"
          : null;
  const run = () => {
    if (why) return;
    const s = {
      srcW: S[0]!,
      srcH: S[1]!,
      dstW: S[2]!,
      dstH: S[3]!,
      mode,
      margin: (manual ? M.map((x) => x ?? 0) : [0, 0, 0, 0]) as [number, number, number, number],
    };
    edit(`เปลี่ยนความละเอียดเป็น ${s.dstW} × ${s.dstH}`, (d) => resample(d, s));
    p.onDone(`เปลี่ยนความละเอียดเป็น ${s.dstW} × ${s.dstH} แล้ว`);
    p.onClose();
  };
  const setM = (i: number, v: string) =>
    setMg((o) => {
      const n = [...o] as typeof o;
      n[i] = v;
      if (sym) {
        if (i === 0) n[1] = v;
        if (i === 2) n[3] = v;
      }
      return n;
    });
  const box = (v: string, on: (s: string) => void, label: string, ref?: React.Ref<HTMLInputElement>, off?: boolean) => (
    <input
      data-digits
      ref={ref}
      className={"inp se-num4" + (v.trim() && !/^-?\d+$/.test(v.trim()) ? " err" : "")}
      style={{ width: 68 }}
      value={v}
      disabled={off}
      onChange={(e) => on(e.target.value)}
      aria-label={label}
      data-rs={label}
    />
  );
  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="work"
      title="เปลี่ยนความละเอียดของคำบรรยาย"
      width={660}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={p.onClose}>
            ยกเลิก
          </button>
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={run}
            data-rs-run
          >
            เปลี่ยนความละเอียด
          </button>
        </>
      }
    >
      <div className="se-dummy se-cdlg" data-resample>
        <div className="se-drow">
          <span className="se-dlbl">
            ขนาดเดิม
            <InfoTip title="ขนาดภาพของซับ" tip={RES_TIP} />
          </span>
          {box(src[0], (x) => setSrc([x, src[1]]), "กว้างเดิม", first)}
          <span>×</span>
          {box(src[1], (x) => setSrc([src[0], x]), "สูงเดิม")}
          <button
            type="button"
            className={"btn btn-ghost btn-sm" + (src[0] === String(sw) && src[1] === String(sh) ? " btn-wait" : "")}
            aria-disabled={(src[0] === String(sw) && src[1] === String(sh)) || undefined}
            title={src[0] === String(sw) && src[1] === String(sh) ? "เป็นขนาดในไฟล์อยู่แล้ว" : undefined}
            onClick={() => setSrc([String(sw), String(sh)])}
            data-rs-from-script
          >
            ขนาดในไฟล์
          </button>
          <span className="small">{infoGet(p.doc, "PlayResX") ? "" : "ไฟล์ไม่ได้ตั้งไว้ ใช้ค่าตั้งต้น"}</span>
        </div>
        <div className="se-drow">
          <span className="se-dlbl">ขนาดใหม่</span>
          {box(dst[0], (x) => setDst([x, dst[1]]), "กว้างใหม่")}
          <span>×</span>
          {box(dst[1], (x) => setDst([dst[0], x]), "สูงใหม่")}
          <button
            type="button"
            className={"btn btn-ghost btn-sm" + (!p.video ? " btn-wait" : "")}
            aria-disabled={!p.video || undefined}
            title={p.video ? `ขนาดภาพของหนัง ${p.video[0]} × ${p.video[1]}` : "ยังไม่มีวิดีโอ"}
            onClick={() => p.video && setDst([String(p.video[0]), String(p.video[1])])}
            data-rs-from-video
          >
            ขนาดของหนัง
          </button>
        </div>
        <div className="se-drow">
          <span className="se-dlbl" />
          <span className="se-dstyles">
            {PRESETS.map(([w, h]) => (
              <button
                key={w}
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setDst([String(w), String(h)])}
                data-rs-preset={`${w}x${h}`}
              >{`${w} × ${h}`}</button>
            ))}
          </span>
        </div>
        <div className="se-drow">
          <span className="se-dlbl">
            สัดส่วนภาพ
            <InfoTip title="สัดส่วนภาพ" tip={AR_TIP} />
          </span>
          <span title={changedAr ? undefined : "สัดส่วนเดิมกับใหม่เท่ากัน ไม่ต้องเลือก"} style={{ display: "contents" }}>
            <Seg
              small
              label="สัดส่วนภาพ"
              value={mode}
              onChange={setMode}
              disabledReason={changedAr ? undefined : "สัดส่วนเดิมกับใหม่เท่ากัน ไม่ต้องเลือก"}
              options={[
                { value: "stretch", label: "ยืด" },
                { value: "add", label: "เพิ่มขอบ" },
                { value: "remove", label: "ตัดขอบ" },
                { value: "manual", label: "กำหนดเอง" },
              ]}
            />
          </span>
        </div>
        {manual && (
          <div className="se-drow">
            <span className="se-dlbl">ระยะขอบ</span>
            <label className="se-f se-pin">ซ้าย{box(mg[0], (x) => setM(0, x), "ซ้าย")}</label>
            <label className="se-f se-pin">ขวา{box(mg[1], (x) => setM(1, x), "ขวา", undefined, sym)}</label>
            <label className="se-f se-pin">บน{box(mg[2], (x) => setM(2, x), "บน")}</label>
            <label className="se-f se-pin">ล่าง{box(mg[3], (x) => setM(3, x), "ล่าง", undefined, sym)}</label>
          </div>
        )}
        {manual && (
          <div className="se-drow">
            <span className="se-dlbl" />
            <span className="se-dsw2">
              <Switch
                on={sym}
                onChange={(v) => {
                  setSym(v);
                  if (v) setMg((o) => [o[0], o[0], o[2], o[2]]);
                }}
                label="ขวาเท่าซ้าย ล่างเท่าบน"
              />
              ขวาเท่าซ้าย ล่างเท่าบน
            </span>
          </div>
        )}
        <div className="small se-dlgtext">
          <Phr>{`คูณตัวเลขขนาดและตำแหน่งของ ${n0(p.doc.events.length)} บรรทัดกับ ${n0(p.doc.styles.length)} สไตล์  เลิกทำได้ทีเดียว`}</Phr>
        </div>
      </div>
    </Dialog>
  );
}
