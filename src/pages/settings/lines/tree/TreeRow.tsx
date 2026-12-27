/* แถวหนึ่งแถวของผังไฟล์ กิ่ง เครื่องหมายพับ ไอคอน ชื่อ คำอธิบาย บรรทัด วันที่สร้าง หน้าตาตามธีม (BUGS ข้อ 1181)
   หน้า Mockup เลือกธีมใช้ตัวเดียวกันนี้ */
import { memo, type CSSProperties, type ReactNode } from "react";
import { fmt } from "../lineCalc";
import { groupColor, type GroupId } from "../lineData";
import { kindInk } from "../files/fileKinds";
import { DirIcon, FileIcon } from "./TreeIcon";
import type { Row } from "./treeCalc";
import { dayText } from "./treeData";
import type { Theme } from "./treeThemes";

type Props = {
  row: Row;
  i: number;
  /** แถวที่เลือกอยู่ แถวอื่นได้ −1 ยกเว้นธีมที่เลขแถวนับจากแถวที่เลือก */ cur: number;
  t: Theme;
  dark: boolean;
  /** คำที่ค้น ไฮไลต์ในชื่อกับคำอธิบาย */ q: string;
  fresh: boolean;
  /** ความสูงจากบนสุดของรายการ */ top?: number;
  onPick?: (i: number) => void;
};

/** สีพาสเทลของกิ่งไฟล์ ตามหน้าที่ของไฟล์ */
const roleRail = (r: Row, dark: boolean) => {
  const f = r.node.f;
  if (!f) return undefined;
  const c = ["appimg", "raw", "conf"].includes(f.role)
    ? kindInk("role", f.role, dark)
    : groupColor(f.role as GroupId, dark);
  return `color-mix(in srgb, ${c} 58%, var(--win))`;
};

function mark(text: string, q: string): ReactNode {
  const at = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + q.length)}</mark>
      {text.slice(at + q.length)}
    </>
  );
}

/** ช่องของกิ่งหนึ่งระดับ กับที่ของเส้นตั้งในช่อง */
const LEVEL = 17,
  LINE_AT = 7;
/** เส้นตั้งของทุกระดับบน วาดเป็นพื้นของชิ้นเดียว ไม่ใช่ระดับละชิ้น เลื่อนผังแล้วเบราว์เซอร์คิดน้อยลงมาก (BUGS ข้อ 1278) */
function levelLines(rails: boolean[], guide: Theme["guide"]): CSSProperties {
  const ink =
    guide === "dot"
      ? "repeating-linear-gradient(var(--ft-rail) 0 1px, transparent 1px 2px)"
      : "linear-gradient(var(--ft-rail), var(--ft-rail))";
  return {
    width: rails.length * LEVEL,
    background: rails
      .flatMap((on, k) => (on || guide === "guide" ? [`${ink} ${k * LEVEL + LINE_AT}px 0 / 1px 100% no-repeat`] : []))
      .join(", "),
  };
}

function Rails({ row, t, color }: { row: Row; t: Theme; color?: string }) {
  if (!row.depth) return null;
  const at = (k: number): CSSProperties | undefined =>
    t.levels ? { color: t.levels[k % t.levels.length] } : undefined;
  if (t.guide === "text" && !t.levels)
    return (
      <span className="ft-text" aria-hidden="true">
        {row.rails.map((on) => (on ? "│   " : "    ")).join("") + (row.last ? "└── " : "├── ")}
      </span>
    );
  if (t.guide === "text")
    return (
      <span className="ft-text" aria-hidden="true">
        {row.rails.map((on, k) => (
          <span key={k} style={at(k)}>
            {on ? "│   " : "    "}
          </span>
        ))}
        <span style={at(row.depth - 1)}>{row.last ? "└── " : "├── "}</span>
      </span>
    );
  return (
    <span className={"ft-rails g-" + t.guide} aria-hidden="true">
      {row.rails.length > 0 && <b style={levelLines(row.rails, t.guide)} />}
      <i className={row.last ? "end" : "tee"} style={color ? ({ "--g": color } as CSSProperties) : undefined} />
    </span>
  );
}

function Fold({ row, t }: { row: Row; t: Theme }) {
  if (t.fold === "none") return null;
  if (!row.node.kids) return t.fold === "chevron" && t.guide !== "line" ? <span className="ft-nofold" /> : null;
  if (t.fold === "box") return <span className="ft-box">{row.open ? "−" : "+"}</span>;
  return (
    <svg
      className={"ft-chev" + (row.open ? " open" : "")}
      width="12"
      height="12"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

function TreeRow({ row, i, cur, t, dark, q, fresh, top, onPick }: Props) {
  const { node } = row,
    dir = !!node.kids;
  const no = t.lineNo === "abs" || i === cur ? i + 1 : Math.abs(i - cur);
  return (
    <div
      className={"ft-row" + (i === cur ? " sel" : "") + (i % 2 ? " odd" : "")}
      style={top == null ? undefined : { top }}
      role="treeitem"
      aria-level={row.depth + 1}
      aria-expanded={dir ? row.open : undefined}
      aria-selected={i === cur}
      onClick={() => onPick?.(i)}
      data-tree-row={node.path || "/"}
    >
      <span className="ft-name">
        {t.lineNo && <span className={"ft-no" + (t.lineNo === "rel" && i === cur ? " me" : "")}>{no}</span>}
        <Rails row={row} t={t} color={t.byRole ? roleRail(row, dark) : undefined} />
        <Fold key={node.path} row={row} t={t} />
        {t.icon !== "none" &&
          (dir ? (
            <DirIcon open={row.open} solid={t.icon === "solid"} color={t.c.folder ?? t.c.dir} />
          ) : (
            t.files && <FileIcon name={node.name} colors={t.files} />
          ))}
        <span className={dir ? "ft-dir" : "ft-file"}>
          {mark(node.name, q)}
          {dir && t.slash ? "/" : ""}
        </span>
        {fresh && !dir && <span className="ft-new">ใหม่</span>}
      </span>
      <span className="ft-desc" title={node.desc || undefined}>
        {node.desc && t.hash ? "# " : ""}
        {mark(node.desc, q)}
      </span>
      <span className="ft-num">{dir ? `${fmt(node.files)} ไฟล์` : ""}</span>
      <span className="ft-num">{node.lines ? fmt(node.lines) : "—"}</span>
      <span className="ft-num">{dayText(node.first)}</span>
    </div>
  );
}
export default memo(TreeRow);
