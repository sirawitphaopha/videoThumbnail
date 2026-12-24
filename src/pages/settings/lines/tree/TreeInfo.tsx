/* รายละเอียดของไฟล์ในผัง เปิดตอนกดที่ชื่อไฟล์ เกิดวันไหน แก้ล่าสุดวันไหน แก้กี่ครั้ง และยาวขึ้นแค่ไหนในแต่ละวัน (BUGS ข้อ 1181) */
import type { ReactNode } from "react";
import { copyText } from "../../../../components/CtxMenu";
import Dialog from "../../../../components/Dialog";
import { IcClose, IcCopy } from "../../../../components/icons";
import { useToast } from "../../../../components/Toasts";
import { KINDS, kindInk } from "../files/fileKinds";
import { fmt } from "../lineCalc";
import { STATS } from "../lineData";
import { linesOn } from "./treeCalc";
import { dayText, type TreeFile } from "./treeData";
import Swatch from "../Swatch";

type Props = {
  f: TreeFile | null;
  days: string[];
  dark: boolean;
  /** ไฟล์ต้นทางที่แยกออกมา ถ้ายังอยู่และมีชื่อเดียว */ parent: TreeFile | null;
  onGo: (f: TreeFile) => void;
  onClose: () => void;
};

/** ข้อความ commit ยาวไม่เกินสองบรรทัด ชี้แล้วเห็นเต็ม */
const COMMIT_CHARS = 100;
const W = 480,
  H = 74;

/** เส้นจำนวนบรรทัดรายวัน ตั้งแต่วันที่ไฟล์เกิด */
function Growth({ f, days }: { f: TreeFile; days: string[] }) {
  const from = f.run[0] ?? 0,
    end = f.gone ? f.run[f.run.length - 2] - 1 : days.length - 1;
  const vals = Array.from({ length: end - from + 1 }, (_, i) => Math.max(0, linesOn(f.run, from + i)));
  const top = Math.max(...vals, 1);
  if (vals.length < 2 || top <= 1) return null;
  const x = (i: number) => (i / (vals.length - 1)) * W,
    y = (v: number) => H - 4 - (v / top) * (H - 14);
  const line = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  return (
    <figure className="tree-grow">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`จำนวนบรรทัดรายวัน มากสุด ${fmt(top)} บรรทัด`}>
        <path d={`${line}L${W},${H}L0,${H}Z`} className="fill" />
        <path d={line} className="line" />
      </svg>
      <figcaption className="small">
        <span>{dayText(days[from])}</span>
        <span>ยาวสุด {fmt(top)} บรรทัด</span>
        <span>{f.gone ? dayText(days[end]) : "ตอนนี้"}</span>
      </figcaption>
    </figure>
  );
}

function When({ i, day }: { i: number; day: string }) {
  const p = STATS?.points[i];
  if (!p) return <>ยังไม่ได้ commit</>;
  return (
    <>
      {dayText(day)} {p.d.slice(11, 16)} น.{p.v ? ` รุ่น ${p.v}` : ""}
      <span className="small tree-commit" title={p.s}>
        {p.h} {p.s.length > COMMIT_CHARS ? p.s.slice(0, COMMIT_CHARS).trimEnd() + "…" : p.s}
      </span>
    </>
  );
}

export default function TreeInfo({ f, days, dark, parent, onGo, onClose }: Props) {
  const toast = useToast();
  if (!f) return null;
  const role = KINDS.role.find((k) => k.id === f.role),
    lines = Math.max(0, linesOn(f.run, (f.gone ? f.run[f.run.length - 2] : days.length) - 1));
  const rows: [string, ReactNode][] = [
    [
      "หน้าที่",
      <span key="r" className="tree-role">
        <Swatch color={kindInk("role", f.role, dark)} />
        {role?.name ?? f.role}
      </span>,
    ],
  ];
  if (f.gone) rows.push(["สร้าง", dayText(f.day)], ["ไม่มีแล้ว", dayText(f.gone)], ["ก่อนหายไป", `${fmt(lines)} บรรทัด`]);
  else
    rows.push(
      ["สร้าง", <When key="b" i={f.born} day={f.day} />],
      ["แก้ล่าสุด", <When key="l" i={f.last} day={STATS?.points[f.last]?.d.slice(0, 10) ?? ""} />],
      ["แก้มาแล้ว", f.edits ? `${fmt(f.edits)} commit` : "—"],
      ["ขนาด", `${lines ? `${fmt(lines)} บรรทัด ` : ""}${fmt(Math.max(1, Math.round(f.size / 1024)))} KB`],
    );
  if (f.from)
    rows.push([
      "แยกมาจาก",
      parent ? (
        <button key="p" type="button" className="tree-link" onClick={() => onGo(parent)} title={`ไปที่ ${parent.p}`}>
          {parent.p}
        </button>
      ) : (
        f.from
      ),
    ]);
  // หัวไฟล์ทั้งก้อน จุดกลางที่ใช้คั่นในความเห็นขึ้นบรรทัดใหม่แทน
  const all = f.full.replace(/ · /g, "\n").split("\n"),
    more = all[0].startsWith(f.short) ? all.slice(1) : all;
  const copy = () =>
    copyText(f.p)
      .then(() => toast({ kind: "ok", title: "คัดลอกที่อยู่ไฟล์แล้ว", detail: f.p }))
      .catch((e) => toast({ kind: "bad", title: "คัดลอกไม่สำเร็จ", detail: String(e) }));
  return (
    <Dialog
      open
      kind="menu"
      width={560}
      title={f.name}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => void copy()}>
            <IcCopy size={15} />
            คัดลอกที่อยู่
          </button>
          <button type="button" className="btn btn-main" onClick={onClose}>
            <IcClose size={15} />
            ปิด
          </button>
        </>
      }
    >
      <div className="tree-info" data-tree-info={f.p} data-keepcolor>
        <div className="small tree-path">{f.p}</div>
        {f.short && <p className="tree-lead">{f.short}</p>}
        <dl>
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <Growth f={f} days={days} />
        {more.length > 0 && (
          <div className="tree-full">
            {more.map((x, i) => (
              <p key={i}>{x}</p>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}
