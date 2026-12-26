/* ไฟล์ที่ไม่มีแล้ว เห็นเฉพาะตอนย้อนเวลาในผัง บอกว่าเกิดกับหายไปเมื่อไหร่ และเคยยาวแค่ไหน (BUGS ข้อ 1181 1225.7)
   ไฟล์ที่ยังอยู่ใช้กล่องเต็ม card/FileCard.tsx */
import { copyText } from "../../../../components/CtxMenu";
import Dialog from "../../../../components/Dialog";
import { IcClose, IcCopy } from "../../../../components/icons";
import { useToast } from "../../../../components/Toasts";
import { KINDS, kindInk } from "../files/fileKinds";
import { fmt } from "../lineCalc";
import Swatch from "../Swatch";
import { linesOn } from "./treeCalc";
import { dayText, type TreeFile } from "./treeData";

const W = 480,
  H = 74;

/** เส้นจำนวนบรรทัดรายวัน ตั้งแต่วันที่เกิดถึงวันก่อนหายไป */
function Growth({ f, end }: { f: TreeFile; end: number }) {
  const from = f.run[0] ?? 0,
    vals = Array.from({ length: end - from + 1 }, (_, i) => Math.max(0, linesOn(f.run, from + i))),
    top = Math.max(...vals, 1);
  if (vals.length < 2 || top <= 1) return null;
  const line = vals
    .map(
      (v, i) =>
        `${i ? "L" : "M"}${((i / (vals.length - 1)) * W).toFixed(1)},${(H - 4 - (v / top) * (H - 14)).toFixed(1)}`,
    )
    .join("");
  return (
    <figure className="tree-grow">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`จำนวนบรรทัดรายวัน มากสุด ${fmt(top)} บรรทัด`}>
        <path d={`${line}L${W},${H}L0,${H}Z`} className="fill" />
        <path d={line} className="line" />
      </svg>
      <figcaption className="small">
        <span>{dayText(f.day)}</span>
        <span>ยาวสุด {fmt(top)} บรรทัด</span>
        <span>{dayText(f.gone)}</span>
      </figcaption>
    </figure>
  );
}

type Props = { f: TreeFile; dark: boolean; onClose: () => void };
export default function GoneInfo({ f, dark, onClose }: Props) {
  const toast = useToast();
  const role = KINDS.role.find((k) => k.id === f.role)?.name ?? f.role,
    end = (f.run.at(-2) ?? 1) - 1;
  const copy = () =>
    copyText(f.p)
      .then(() => toast({ kind: "ok", title: "คัดลอกที่อยู่ไฟล์แล้ว", detail: f.p }))
      .catch((e: unknown) => toast({ kind: "bad", title: "คัดลอกไม่สำเร็จ", detail: String(e) }));
  const rows = [
    ["สร้าง", dayText(f.day)],
    ["ไม่มีแล้ว", dayText(f.gone)],
    ["ก่อนหายไป", `${fmt(Math.max(0, linesOn(f.run, end)))} บรรทัด`],
  ];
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
        <dl>
          <div>
            <dt>หน้าที่</dt>
            <dd>
              <span className="tree-role">
                <Swatch color={kindInk("role", f.role, dark)} />
                {role}
              </span>
            </dd>
          </div>
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <Growth f={f} end={end} />
      </div>
    </Dialog>
  );
}
