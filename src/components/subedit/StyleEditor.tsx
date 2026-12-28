/* หน้าต่างแก้สไตล์หนึ่งตัวของซับ ASS (แผนหน้าแก้ซับ ขั้น 7 · BUGS ข้อ 109) แบบ dialog_style_editor.cpp ทุกช่องของสไตล์ ตัวอย่างข้อความ
   เปลี่ยนชื่อสไตล์ถามว่าจะเปลี่ยนในบรรทัดที่ใช้อยู่ด้วยไหม (StyleRenamer) · ตัวอย่างวาดด้วย CSS ใกล้เคียงของจริง ไม่ใช่ตัววาดซับของโปรแกรมเล่น (แบ่งไฟล์ BUGS ข้อ 1294) */
import { useEffect, useRef, useState } from "react";
import type { SubDoc } from "../../lib/api";
import type { Tip } from "../../lib/codecAdv";
import { edit } from "../../lib/subEdit";
import {
  addStyle,
  findStyle,
  fmtG,
  playRes,
  renameUses,
  setStyle,
  STYLE_DEFAULT,
  styleKeys,
  styleName,
  styleUses,
  writeStyle,
  type Rgba,
  type StyleV,
} from "../../lib/subStyle";
import Dialog from "../Dialog";
import InfoTip from "../InfoTip";
import { Phr, Seg } from "../ui";
import { IbBold, IbItalic, IbStrike, IbUnderline } from "../icons";
import FontDialog from "./FontDialog";
import { tip } from "../../lib/tips";
// ช่องพิมพ์ไทยแบบวาดตัวหนังสือแยกชั้น สระบนสระล่างไม่โดนตัด (BUGS ข้อ 495.1)
import ThaiInput from "../ThaiInput";
import { NumBox } from "./NumBox";
import { useOnChange } from "../../lib/useOnChange";

const n0 = (n: number) => n.toLocaleString("en-US");
const css = (c: Rgba) => `rgba(${c.r}, ${c.g}, ${c.b}, ${((255 - c.a) / 255).toFixed(3)})`;
const hex = (c: Rgba) => `#${[c.r, c.g, c.b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
const fromHex = (h: string, a: number): Rgba => ({
  r: parseInt(h.slice(1, 3), 16),
  g: parseInt(h.slice(3, 5), 16),
  b: parseInt(h.slice(5, 7), 16),
  a,
});

const TIPS: Record<string, Tip> = {
  color: tip("StyleDialogs.TIPS.color"),
  border: tip("StyleDialogs.TIPS.border"),
  size: tip("StyleDialogs.TIPS.size"),
  align: tip("StyleDialogs.TIPS.align"),
  margin: tip("StyleDialogs.TIPS.margin"),
  misc: tip("StyleDialogs.TIPS.misc"),
};
type Ask = { k: "rename"; v: StyleV; from: string; n: number } | null;

export function StyleEditor(p: {
  open: boolean;
  init: { id: number | null; v: StyleV } | null;
  doc: SubDoc;
  playRes: [number, number] | null;
  onClose: () => void;
  onSaved: (id: number) => void;
}) {
  const [v, setV] = useState<StyleV>(STYLE_DEFAULT);
  const [err, setErr] = useState<string | null>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const [font, setFont] = useState(false);
  const [sample, setSample] = useState(() => {
    try {
      return localStorage.getItem("se-style-sample") || "ตัวอย่างข้อความ สวัสดีค่ะ ABC 123";
    } catch {
      return "ตัวอย่างข้อความ สวัสดีค่ะ ABC 123";
    }
  });
  const [bg, setBg] = useState<"dark" | "light" | "check">("dark");
  const first = useRef<HTMLInputElement>(null);
  const d = p.doc;
  const keys = new Set(styleKeys(d));
  const has = (k: keyof StyleV) => keys.has(k);
  useOnChange([p.open], () => {
    if (!p.open || !p.init) return;
    setV(p.init.v);
    setErr(null);
    setAsk(null);
  });
  useEffect(() => {
    if (!p.open) return;
    const t = setTimeout(() => first.current?.select(), 0);
    return () => clearTimeout(t);
  }, [p.open]);
  const set = <K extends keyof StyleV>(k: K, x: StyleV[K]) => {
    setV((o) => ({ ...o, [k]: x }));
    setErr(null);
  };
  const numIn = (k: keyof StyleV, label: string, unit = "", w = 64) =>
    has(k) && (
      <label className="se-f se-pin">
        {label}
        <NumBox value={v[k] as number} onChange={(x) => set(k, x as never)} width={w} data={k} />
        {unit}
      </label>
    );
  const [W, H] = p.playRes ?? playRes(d);
  // ตัวอย่างวาดในกรอบสูง 150 จุด ขนาดตัวอักษรเทียบสัดส่วนกับความสูงภาพของซับ
  const k = (150 / Math.max(1, H)) * 1.6;
  const save = (v2: StyleV, renameRefs: boolean | null) => {
    const name = v2.name.trim();
    if (!name) {
      setErr("ใส่ชื่อสไตล์ก่อน");
      return;
    }
    const clash = findStyle(d, name);
    const id = p.init?.id ?? null;
    if (clash && clash.id !== id) {
      setErr("มีสไตล์ชื่อนี้อยู่แล้ว ตั้งชื่ออื่น");
      return;
    }
    const old = id != null ? d.styles.find((s) => s.id === id) : null;
    const from = old ? styleName(old) : "";
    if (old && from !== name && renameRefs == null) {
      const n = styleUses(d, from);
      if (n) {
        setAsk({ k: "rename", v: { ...v2, name }, from, n });
        return;
      }
    }
    const v3 = { ...v2, name };
    // กดบันทึกโดยไม่ได้แก้อะไร ไม่เพิ่มขั้นเลิกทำ
    if (old && JSON.stringify(writeStyle(d, v3, old)) === JSON.stringify(old.fields)) {
      p.onClose();
      return;
    }
    if (id == null) {
      let nid = 0;
      edit(`เพิ่มสไตล์ ${name}`, (x) => {
        const r = addStyle(x, v3);
        nid = r.id;
        return r.doc;
      });
      p.onSaved(nid);
    } else {
      edit(from !== name ? `เปลี่ยนสไตล์ ${from} เป็น ${name}` : `แก้สไตล์ ${name}`, (x) => {
        const y = setStyle(x, id, v3);
        return renameRefs ? renameUses(y, from, name) : y;
      });
      p.onSaved(id);
    }
    try {
      localStorage.setItem("se-style-sample", sample);
    } catch {
      /* ไม่มีที่เก็บ */
    }
    p.onClose();
  };
  const sw = (k2: "primary" | "secondary" | "outline" | "shadow", label: string) =>
    has(k2) && (
      <span className="se-stcolor" data-style-color={k2}>
        <label className="se-dswatch" title={`${label} กดเพื่อเลือกสี`}>
          <span style={{ background: css(v[k2]) }} />
          <input
            type="color"
            value={hex(v[k2])}
            onChange={(e) => set(k2, fromHex(e.target.value, v[k2].a))}
            aria-label={label}
          />
        </label>
        <span className="se-stclbl">{label}</span>
        <label className="se-f se-pin" title="ความโปร่ง 0 ทึบ 255 มองไม่เห็น">
          โปร่ง
          <NumBox
            value={v[k2].a}
            onChange={(x) => set(k2, { ...v[k2], a: Math.max(0, Math.min(255, Math.round(x))) })}
            width={52}
            data={`${k2}-a`}
          />
        </label>
      </span>
    );
  const tog = (k2: "bold" | "italic" | "underline" | "strike", label: string, icon: React.ReactNode) =>
    has(k2) && (
      <button
        type="button"
        className={"btn btn-ghost btn-sm se-sttog" + (v[k2] ? " pressed" : "")}
        aria-pressed={v[k2]}
        onClick={() => set(k2, !v[k2])}
        title={label}
        data-style-tog={k2}
      >
        {icon}
        {label}
      </button>
    );
  const preview = {
    fontFamily: `"${v.font}"`,
    fontSize: Math.max(6, Math.min(80, v.size * k)),
    fontWeight: v.bold ? 700 : 400,
    fontStyle: v.italic ? "italic" : "normal",
    textDecoration: [v.underline && "underline", v.strike && "line-through"].filter(Boolean).join(" ") || "none",
    color: css(v.primary),
    letterSpacing: v.spacing * k,
    transform: `rotate(${-v.angle}deg) scale(${v.scaleX / 100}, ${v.scaleY / 100})`,
    ...(v.border === 3
      ? { background: css(v.outline), padding: `${v.outlineW * k}px` }
      : { WebkitTextStroke: `${v.outlineW * k * 2}px ${css(v.outline)}`, paintOrder: "stroke fill" }),
    textShadow: v.shadowW ? `${v.shadowW * k}px ${v.shadowW * k}px 0 ${css(v.shadow)}` : "none",
  } as React.CSSProperties;
  const al = v.align;
  return (
    <>
      <Dialog
        open={p.open}
        onClose={p.onClose}
        kind="work"
        title={p.init?.id == null ? "สไตล์ใหม่" : `แก้สไตล์ ${p.init.v.name}`}
        width={760}
        actions={
          <>
            <span className="small se-dlgmsg bad" role={err ? "alert" : undefined} data-style-err>
              {err ?? ""}
            </span>
            <span style={{ flex: 1 }} />
            <button type="button" className="btn btn-ghost" onClick={p.onClose}>
              ยกเลิก
            </button>
            <button type="button" className="btn btn-main" onClick={() => save(v, null)} data-style-save>
              บันทึกสไตล์
            </button>
          </>
        }
      >
        <div className="se-dummy se-cdlg se-styleed" data-style-editor>
          <div className="se-drow">
            <span className="se-dlbl">ชื่อสไตล์</span>
            <ThaiInput
              inputRef={first}
              className="se-dwide"
              value={v.name}
              onChange={(t) => set("name", t)}
              label="ชื่อสไตล์"
              inputProps={{ "data-style-name": "" }}
            />
          </div>
          <div className="se-drow">
            <span className="se-dlbl">ฟอนต์</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm se-stfont"
              onClick={() => setFont(true)}
              title="เลือกฟอนต์จากฟอนต์ที่ลงในเครื่อง"
              data-style-font
              style={{ fontFamily: `"${v.font}"` }}
            >
              {v.font || "เลือกฟอนต์"}
            </button>
            {numIn("size", "ขนาด")}
            <span className="se-sttogs">
              {tog("bold", "หนา", <IbBold size={14} />)}
              {tog("italic", "เอียง", <IbItalic size={14} />)}
              {tog("underline", "ขีดเส้นใต้", <IbUnderline size={14} />)}
              {tog("strike", "ขีดฆ่า", <IbStrike size={14} />)}
            </span>
          </div>
          <div className="se-drow">
            <span className="se-dlbl">
              สี
              <InfoTip title="สีของสไตล์" tip={TIPS.color} />
            </span>
            <span className="se-stcolors">
              {sw("primary", "สีหลัก")}
              {sw("secondary", "สีรอง")}
              {sw("outline", "สีขอบ")}
              {sw("shadow", "สีเงา")}
            </span>
          </div>
          <div className="se-drow">
            <span className="se-dlbl">
              ขอบ
              <InfoTip title="แบบขอบ" tip={TIPS.border} />
            </span>
            {has("border") && (
              <Seg
                small
                label="แบบขอบ"
                value={v.border === 3 ? "3" : "1"}
                onChange={(x) => set("border", Number(x))}
                options={[
                  { value: "1", label: "ขอบปกติ" },
                  { value: "3", label: "กล่องทึบ" },
                ]}
              />
            )}
            {numIn("outlineW", "หนา")}
            {numIn("shadowW", "เงา")}
            <InfoTip title="ความหนาขอบกับระยะเงา" tip={TIPS.size} />
          </div>
          <div className="se-drow se-sttop">
            <span className="se-dlbl">
              ตำแหน่ง
              <InfoTip title="ตำแหน่ง" tip={TIPS.align} />
            </span>
            {has("align") &&
              (d.kind === "ass" ? (
                <span className="se-stpad" role="group" aria-label="ตำแหน่งบนภาพ">
                  {[7, 8, 9, 4, 5, 6, 1, 2, 3].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={al === n ? "on" : ""}
                      aria-pressed={al === n}
                      onClick={() => set("align", n)}
                      data-style-align={n}
                    >
                      {n}
                    </button>
                  ))}
                </span>
              ) : (
                <label className="se-f se-pin">
                  ค่า
                  <NumBox value={v.align} onChange={(x) => set("align", Math.round(x))} width={52} data="align" />
                </label>
              ))}
            <span className="se-stcol">
              <span className="se-dlbl2">
                ระยะขอบ
                <InfoTip title="ระยะขอบ" tip={TIPS.margin} />
              </span>
              <span className="se-strow">
                {numIn("mL", "ซ้าย")}
                {numIn("mR", "ขวา")}
                {numIn("mV", "บนล่าง")}
              </span>
            </span>
          </div>
          {(has("scaleX") || has("angle") || has("spacing") || has("enc")) && (
            <div className="se-drow">
              <span className="se-dlbl">
                อื่น ๆ<InfoTip title="ตั้งค่าอื่น" tip={TIPS.misc} />
              </span>
              {numIn("scaleX", "กว้าง", "%", 56)}
              {numIn("scaleY", "สูง", "%", 56)}
              {numIn("angle", "หมุน", "°", 56)}
              {numIn("spacing", "ระยะตัวอักษร", "", 52)}
              {numIn("enc", "Encoding", "", 44)}
            </div>
          )}
          <div className="se-drow">
            <span className="se-dlbl">ตัวอย่าง</span>
            <ThaiInput
              className="se-dwide"
              value={sample}
              onChange={setSample}
              label="ข้อความตัวอย่าง"
              inputProps={{ "data-style-sample": "" }}
            />
            <Seg
              small
              label="พื้นหลังตัวอย่าง"
              value={bg}
              onChange={setBg}
              options={[
                { value: "dark", label: "มืด" },
                { value: "light", label: "สว่าง" },
                { value: "check", label: "ตาราง" },
              ]}
            />
          </div>
          <div className={`se-stprev se-stprev-${bg}`} data-style-preview>
            <span style={preview}>{sample}</span>
          </div>
          <div className="small se-dlgtext">
            <Phr>{`ตัวอย่างวาดเทียบขนาดภาพของซับ ${W} × ${H}  หน้าตาจริงขึ้นกับโปรแกรมเล่น`}</Phr>
          </div>
        </div>
      </Dialog>
      <FontDialog
        open={font}
        current={{ name: v.font, size: fmtG(v.size) }}
        sample={sample}
        onClose={() => setFont(false)}
        onApply={() => {}}
        onPick={(name, size) => setV((o) => ({ ...o, font: name, size: parseFloat(size) || o.size }))}
      />
      <Dialog
        open={ask?.k === "rename"}
        onClose={() => setAsk(null)}
        kind="work"
        title="เปลี่ยนชื่อสไตล์ในบรรทัดด้วยไหม"
        width={560}
        actions={
          ask ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setAsk(null)}>
                ยกเลิก
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  const a = ask;
                  setAsk(null);
                  save(a.v, false);
                }}
                data-style-rename-no
              >
                ไม่เปลี่ยน
              </button>
              <button
                type="button"
                className="btn btn-main"
                onClick={() => {
                  const a = ask;
                  setAsk(null);
                  save(a.v, true);
                }}
                data-style-rename-yes
              >
                เปลี่ยนด้วย
              </button>
            </>
          ) : null
        }
      >
        {ask && (
          <div className="se-dlgtext">
            <Phr>{`มี ${n0(ask.n)} บรรทัดใช้สไตล์ ${ask.from} อยู่  เปลี่ยนเป็น ${ask.v.name} ด้วย หน้าตาบรรทัดเหล่านั้นเหมือนเดิม  ถ้าไม่เปลี่ยน บรรทัดเหล่านั้นจะไม่มีสไตล์ที่ชื่อตรง`}</Phr>
          </div>
        )}
      </Dialog>
    </>
  );
}
