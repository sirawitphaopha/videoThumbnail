/* ตัวจัดการสไตล์ของซับ ASS (แผนหน้าแก้ซับ ขั้น 7 · BUGS ข้อ 109) แบบ dialog_style_manager.cpp รายการสไตล์ในไฟล์ เพิ่ม แก้ คัดลอก ลบ ย้าย เรียง
   ไม่ทำคลังสไตล์ (Storage) ของ Aegisub ที่เก็บสไตล์ไว้ใช้ข้ามไฟล์ · ทุกการแก้ผ่าน edit() เลิกทำได้ทีละขั้น · หน้าต่างแก้หนึ่งสไตล์อยู่ StyleEditor (แบ่งไฟล์ BUGS ข้อ 1294) */
import { useEffect, useMemo, useRef, useState } from "react";
import type { SubDoc } from "../../lib/api";
import type { Tip } from "../../lib/codecAdv";
import { edit } from "../../lib/subEdit";
import {
  deleteStyles,
  fmtG,
  moveStyle,
  readStyle,
  sortStyles,
  STYLE_DEFAULT,
  styleName,
  styleUses,
  uniqueName,
  type StyleV,
} from "../../lib/subStyle";
import Dialog from "../Dialog";
import InfoTip from "../InfoTip";
import { Phr } from "../ui";
import { IbPencil, IbTrash, IcCopy, IcPlus } from "../icons";
import { tip } from "../../lib/tips";
import { StyleEditor } from "./StyleEditor";
import { useOnChange } from "../../lib/useOnChange";

const n0 = (n: number) => n.toLocaleString("en-US");
const MANAGER_TIP: Tip = tip("StyleDialogs.MANAGER_TIP");

export function StyleManager(p: { open: boolean; onClose: () => void; doc: SubDoc; playRes: [number, number] | null }) {
  const [selId, setSelId] = useState<number | null>(null);
  const [editing, setEditing] = useState<{ id: number | null; v: StyleV } | null>(null);
  const [askDel, setAskDel] = useState(false);
  const d = p.doc;
  const uses = useMemo(() => new Map(d.styles.map((s) => [s.id, styleUses(d, styleName(s))])), [d]);
  const sel = d.styles.find((s) => s.id === selId) ?? null;
  useOnChange([p.open, d.styles], () => {
    if (p.open && !d.styles.some((s) => s.id === selId)) setSelId(d.styles[0]?.id ?? null);
  });
  const at = sel ? d.styles.indexOf(sel) : -1;
  const noSel = sel ? undefined : "เลือกสไตล์ก่อน";
  const run = (label: string, fn: (x: SubDoc) => SubDoc) => edit(label, fn);
  // เปิดแล้วโฟกัสสไตล์ที่เลือก ไม่ใช่ปุ่ม ⓘ
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!p.open) return;
    const t = setTimeout(() => list.current?.querySelector<HTMLElement>(".on")?.focus(), 0);
    return () => clearTimeout(t);
  }, [p.open]);
  return (
    <>
      <Dialog
        open={p.open}
        onClose={p.onClose}
        kind="work"
        title="สไตล์ของซับ"
        width={640}
        actions={
          <button type="button" className="btn btn-main" onClick={p.onClose} data-style-close>
            เสร็จ
          </button>
        }
      >
        <div className="se-stylemgr" data-style-mgr>
          <div className="small se-dlgtext">
            <Phr>{`ไฟล์นี้มี ${n0(d.styles.length)} สไตล์  กดสไตล์แล้วเลือกคำสั่งทางขวา`}</Phr>{" "}
            <InfoTip title="สไตล์" tip={MANAGER_TIP} />
          </div>
          <div className="se-stylebody">
            <div ref={list} className="se-stylelist" role="listbox" aria-label="สไตล์ในไฟล์" data-style-list>
              {d.styles.length === 0 ? (
                <div className="small" style={{ padding: 10 }}>
                  ไฟล์นี้ยังไม่มีสไตล์
                </div>
              ) : (
                d.styles.map((s) => {
                  const v = readStyle(d, s);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="option"
                      aria-selected={s.id === selId}
                      className={s.id === selId ? "on" : ""}
                      onClick={() => setSelId(s.id)}
                      onDoubleClick={() => setEditing({ id: s.id, v })}
                      data-style-row={styleName(s)}
                    >
                      <span className="se-stname">{styleName(s)}</span>
                      <span className="small se-stmeta">{`${v.font} ${fmtG(v.size)}`}</span>
                      <span className="small se-stuse">
                        {uses.get(s.id) ? `ใช้ ${n0(uses.get(s.id)!)} บรรทัด` : "ยังไม่มีบรรทัดใช้"}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
            <div className="se-stylebtns">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditing({ id: null, v: { ...STYLE_DEFAULT, name: uniqueName(d, "Default") } })}
                data-style-new
              >
                <IcPlus size={14} />
                เพิ่มสไตล์ใหม่
              </button>
              <button
                type="button"
                className={"btn btn-ghost btn-sm" + (noSel ? " btn-wait" : "")}
                aria-disabled={!!noSel || undefined}
                title={noSel}
                onClick={() => sel && setEditing({ id: sel.id, v: readStyle(d, sel) })}
                data-style-edit
              >
                <IbPencil size={14} />
                แก้
              </button>
              <button
                type="button"
                className={"btn btn-ghost btn-sm" + (noSel ? " btn-wait" : "")}
                aria-disabled={!!noSel || undefined}
                title={noSel}
                onClick={() =>
                  sel && setEditing({ id: null, v: { ...readStyle(d, sel), name: uniqueName(d, styleName(sel)) } })
                }
                data-style-copy
              >
                <IcCopy size={14} />
                คัดลอก
              </button>
              <button
                type="button"
                className={"btn btn-ghost btn-sm" + (noSel ? " btn-wait" : "")}
                aria-disabled={!!noSel || undefined}
                title={noSel}
                onClick={() => sel && setAskDel(true)}
                data-style-del
              >
                <IbTrash size={14} />
                ลบ
              </button>
              <span className="se-stsep" />
              <button
                type="button"
                className={"btn btn-ghost btn-sm" + (at <= 0 ? " btn-wait" : "")}
                aria-disabled={at <= 0 || undefined}
                title={at <= 0 ? (noSel ?? "อยู่บนสุดแล้ว") : undefined}
                onClick={() => sel && at > 0 && run("ย้ายสไตล์ขึ้น", (x) => moveStyle(x, sel.id, at - 1))}
                data-style-up
              >
                ย้ายขึ้น
              </button>
              <button
                type="button"
                className={"btn btn-ghost btn-sm" + (at < 0 || at >= d.styles.length - 1 ? " btn-wait" : "")}
                aria-disabled={at < 0 || at >= d.styles.length - 1 || undefined}
                title={at < 0 ? noSel : at >= d.styles.length - 1 ? "อยู่ล่างสุดแล้ว" : undefined}
                onClick={() => sel && at < d.styles.length - 1 && run("ย้ายสไตล์ลง", (x) => moveStyle(x, sel.id, at + 1))}
                data-style-down
              >
                ย้ายลง
              </button>
              <button
                type="button"
                className={"btn btn-ghost btn-sm" + (d.styles.length < 2 ? " btn-wait" : "")}
                aria-disabled={d.styles.length < 2 || undefined}
                title={d.styles.length < 2 ? "มีสไตล์เดียว" : undefined}
                onClick={() => d.styles.length > 1 && run("เรียงสไตล์ตามชื่อ", sortStyles)}
                data-style-sort
              >
                เรียงตามชื่อ
              </button>
            </div>
          </div>
        </div>
      </Dialog>
      <Dialog
        open={askDel && !!sel}
        onClose={() => setAskDel(false)}
        kind="work"
        confirm
        title="ลบสไตล์"
        width={520}
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setAskDel(false)}>
              ยกเลิก
            </button>
            <button
              type="button"
              className="btn btn-bad"
              onClick={() => {
                if (sel) {
                  const next = d.styles[at + 1] ?? d.styles[at - 1];
                  run(`ลบสไตล์ ${styleName(sel)}`, (x) => deleteStyles(x, new Set([sel.id])));
                  setSelId(next?.id ?? null);
                }
                setAskDel(false);
              }}
              data-style-del-ok
            >
              ลบสไตล์
            </button>
          </>
        }
      >
        {sel && (
          <div className="se-dlgtext">
            <Phr>
              {uses.get(sel.id)
                ? `${styleName(sel)} มี ${n0(uses.get(sel.id)!)} บรรทัดใช้อยู่  ลบแล้วบรรทัดเหล่านั้นจะแสดงด้วยหน้าตาตั้งต้นของโปรแกรมเล่น  เลิกทำได้`
                : `ลบ ${styleName(sel)} ออกจากไฟล์  ยังไม่มีบรรทัดใช้สไตล์นี้  เลิกทำได้`}
            </Phr>
          </div>
        )}
      </Dialog>
      <StyleEditor
        open={!!editing}
        init={editing}
        doc={d}
        playRes={p.playRes}
        onClose={() => setEditing(null)}
        onSaved={(id) => setSelId(id)}
      />
    </>
  );
}
