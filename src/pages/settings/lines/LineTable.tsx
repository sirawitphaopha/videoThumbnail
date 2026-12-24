/* ช่องตัวเลขของตารางทุกรุ่นในหน้าบรรทัดโค้ด ตัวตารางอยู่ VerTable (BUGS ข้อ 1178) */
import VerTable, { Grown, type VerCol } from "./VerTable";
import { cntOf, delta, filesOf, fmt, kindsOf, signed, totalOf, type Filter, type Row } from "./lineCalc";
import { KIND_NAMES, type LineStats } from "./lineData";

type Props = { st: LineStats; rows: Row[]; shown: Row[]; filter: Filter };

export default function LineTable({ st, rows, shown, filter }: Props) {
  const n = (at: number) => (at < st.points.length ? st.points[at].n : (st.now?.n ?? {}));
  const total = (at: number) => totalOf(n(at), filter);
  const cols: VerCol[] = [
    { key: "total", head: "บรรทัด", cell: (at) => fmt(total(at)) },
    {
      key: "grow",
      head: "เพิ่มจากรุ่นก่อน",
      tone: (at, prev) => (prev == null ? "" : delta(total(at) - total(prev))),
      cell: (at, prev) => (prev == null ? "–" : signed(total(at) - total(prev))),
    },
    // คอลัมน์หน้าจอกับ Rust ขึ้นเฉพาะกลุ่มที่เลือกนับอยู่ (BUGS ข้อ 215)
    ...(["ui", "rust"] as const)
      .filter((g) => filter.groups.includes(g))
      .map((g) => ({
        key: g,
        gcol: true,
        head: st.groups.find((x) => x.id === g)?.name ?? g,
        cell: (at: number, prev: number | null) => {
          const v = cntOf(n(at)[g], filter),
            d = prev == null ? null : v - cntOf(n(prev)[g], filter);
          return <Grown text={fmt(v)} diff={d == null ? null : signed(d)} tone={delta(d ?? 0)} />;
        },
      })),
    ...([0, 1, 2] as const)
      .filter((k) => filter.kinds[k])
      .map((k) => ({
        key: "k" + k,
        head: KIND_NAMES[k],
        cell: (at: number) => fmt(kindsOf(n(at), filter.groups)[k]),
      })),
    { key: "files", head: "ไฟล์", cell: (at) => fmt(filesOf(n(at), filter.groups)) },
  ];
  return <VerTable st={st} rows={rows} shown={shown} cols={cols} />;
}
