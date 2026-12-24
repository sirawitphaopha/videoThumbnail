/* ช่องตัวเลขของตารางทุกรุ่นในหน้าไฟล์ ตัวตารางอยู่ VerTable (BUGS ข้อ 1178) */
import VerTable, { Grown, type VerCol } from "../VerTable";
import { delta, fmt, signed, type Row } from "../lineCalc";
import type { LineStats } from "../lineData";
import { fmtMetric, fmtSize, picked, signedSize, sumAt, valueOf, type FileFilter, type FileStats } from "./fileCalc";

type Props = { st: LineStats; fs: FileStats; rows: Row[]; shown: Row[]; f: FileFilter };

export default function FileTable({ st, fs, rows, shown, f }: Props) {
  const ids = picked(fs, f, "files"),
    codeIds = picked(fs, f, "ratio"),
    shotIds = ids.filter((i) => fs.cls[i].role === "shot");
  const files = (at: number) => sumAt(fs, at, ids)[0],
    size = (at: number) => sumAt(fs, at, ids)[1];
  const count = (list: number[]) => (at: number, prev: number | null) => {
    const v = sumAt(fs, at, list)[0],
      d = prev == null ? null : v - sumAt(fs, prev, list)[0];
    return <Grown text={fmt(v)} diff={d == null ? null : signed(d)} tone={delta(d ?? 0)} />;
  };
  const cols: VerCol[] = [
    { key: "files", head: "ไฟล์", cell: (at) => fmt(files(at)) },
    {
      key: "grow",
      head: "เพิ่มจากรุ่นก่อน",
      tone: (at, prev) => (prev == null ? "" : delta(files(at) - files(prev))),
      cell: (at, prev) => (prev == null ? "–" : signed(files(at) - files(prev))),
    },
    { key: "code", head: "ไฟล์โค้ด", gcol: true, cell: count(codeIds) },
    ...(shotIds.length ? [{ key: "shot", head: "ภาพรายงาน", gcol: true, cell: count(shotIds) }] : []),
    {
      key: "size",
      head: "ขนาด",
      gcol: true,
      cell: (at, prev) => {
        const d = prev == null ? null : size(at) - size(prev);
        return <Grown text={fmtSize(size(at))} diff={d == null ? null : signedSize(d)} tone={delta(d ?? 0)} />;
      },
    },
    { key: "ratio", head: "บรรทัดต่อไฟล์", cell: (at) => fmtMetric(valueOf(sumAt(fs, at, codeIds), "ratio"), "ratio") },
  ];
  return <VerTable st={st} rows={rows} shown={shown} cols={cols} />;
}
