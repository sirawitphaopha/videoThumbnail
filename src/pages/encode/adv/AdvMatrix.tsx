/* หน้าต่างแก้ตาราง quant ทีละช่อง (BUGS ข้อ 1075 · รายงานข้อ 8.1.2) · แก้ในสำเนา กดใช้ตารางนี้จึงลงช่อง */
import { useState } from "react";
import Dialog from "../../../components/Dialog";
import { IbCross, IbTable, IbTick } from "../../../components/icons";
import { IcBands, IcSteady } from "../../../components/icons/encode";
import { CardIcon, Phr } from "../../../components/ui";
import type { AdvField } from "../../../lib/encode/advFields";
import { matrixFill, matrixFills, type MatrixFill } from "../../../lib/encode/matrixFill";
import { titled } from "../marks";

const FILL: Record<MatrixFill, { name: string; title: string }> = {
  flat: { name: "flat", title: "ทุกช่องเป็น 16 เก็บทุกความถี่เท่ากัน" },
  intra: { name: "jvt intra", title: "ตารางมาตรฐานของบล็อกในเฟรม" },
  inter: { name: "jvt inter", title: "ตารางมาตรฐานของบล็อกที่ทำนายจากเฟรมอื่น" },
};
const fine = (text: string) => /^\d+$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= 255;

type Props = { field: AdvField; text: string; onUse: (text: string) => void; onClose: () => void };
export default function AdvMatrix({ field, text, onUse, onClose }: Props) {
  const size = field.size ?? 16,
    side = Math.sqrt(size),
    fills = matrixFills(field.name);
  const [cells, setCells] = useState(() => (text ? text.split(",") : matrixFill("flat", size).map(String)));
  const bad = cells.filter((c) => !fine(c)).length,
    why = bad ? `แต่ละช่องรับเลขตั้งแต่ 1 ถึง 255 ยังผิดอยู่ ${bad} ช่อง` : null;
  /** วางเลขจากที่อื่นมาได้ทั้งตาราง คั่นด้วยอะไรก็ได้ */
  const paste = (e: React.ClipboardEvent) => {
    const got = e.clipboardData.getData("text").match(/\d+/g) ?? [];
    if (got.length !== size) return;
    e.preventDefault();
    setCells([...got]);
  };
  return (
    <Dialog
      open
      onClose={onClose}
      width={side === 4 ? 460 : 640}
      title={titled(<IbTable size={17} />, `ตาราง ${field.name}`)}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <IbCross size={14} />
            ยกเลิก
          </button>
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={() => !why && onUse(cells.map((c) => String(Number(c))).join(","))}
            data-adv-matrix-ok
          >
            <IbTick size={15} />
            ใช้ตารางนี้
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="adv-matrix">
        <p>
          <Phr>{`${field.what}  เลขมากทิ้งรายละเอียดมาก มุมซ้ายบนคือส่วนที่เปลี่ยนช้า มุมขวาล่างคือลายละเอียด`}</Phr>
        </p>
        <div className="adv-fills">
          <span>เติมทั้งตาราง</span>
          {fills.map((k) => (
            <button
              key={k}
              type="button"
              className="btn btn-ghost btn-sm"
              title={FILL[k].title}
              onClick={() => setCells(matrixFill(k, size).map(String))}
              data-adv-fill={k}
            >
              {k === "flat" ? <IcSteady size={14} /> : <IcBands size={14} />}
              {FILL[k].name}
            </button>
          ))}
        </div>
        <div
          className={`adv-grid s${side}`}
          role="group"
          aria-label={`ตาราง ${side} × ${side}`}
          onPaste={paste}
          data-adv-matrix
        >
          {cells.map((c, i) => (
            <input
              key={i}
              className={fine(c) ? undefined : "err"}
              value={c}
              inputMode="numeric"
              data-digits=""
              aria-label={`แถว ${Math.floor(i / side) + 1} ช่อง ${(i % side) + 1}`}
              aria-invalid={!fine(c) || undefined}
              onChange={(e) => setCells((all) => all.map((x, j) => (j === i ? e.target.value : x)))}
            />
          ))}
        </div>
        <span className={"adv-why " + (why ? "bad" : "off")} role="status">
          {why ? (
            <>
              <CardIcon kind="bad" />
              {why}
            </>
          ) : (
            `วางเลข ${size} ตัวจากที่อื่นลงช่องไหนก็ได้ จะเติมให้ทั้งตาราง`
          )}
        </span>
      </div>
    </Dialog>
  );
}
