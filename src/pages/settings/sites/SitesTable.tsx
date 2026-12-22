/* ตารางเทียบข้อมูลของทั้งคลัง (BUGS ข้อ 987.5) · ภาพรวม ช่องละสี ชื่อในช่องคือเว็บที่ใช้อยู่ · ทีละช่อง เห็นค่าจริงของทุกเว็บ
   วาดของในแถวเฉพาะแถวที่เห็นกับแถวใกล้จอ คลังเก้าร้อยกว่าเรื่องเลื่อนได้ลื่น */
import { memo, useLayoutEffect, useRef } from "react";
import JavCode from "../../../components/JavCode";
import SiteValue from "../../../components/sites/SiteValue";
import { SortArrow } from "../../../components/ui";
import { heaviest, type CastTags } from "../../../lib/castTags";
import { nearHeight, useNearRows } from "../../../lib/nearRows";
import {
  MAIN_SITES,
  SITE_FIELDS,
  cellLook,
  sitesOf,
  type SiteField,
  type SiteRow,
  type SiteSort,
  type SiteView,
} from "../../../lib/siteCompare";

type Open = (code: string) => void;
/** เว็บนอกห้าคอลัมน์หลัก เช่น MGStage FC2 */
const others = (r: SiteRow) => sitesOf(r.book).filter((s) => !MAIN_SITES.includes(s));

const Row = memo(function Row({
  row,
  view,
  tags,
  extra,
  open,
}: {
  row: SiteRow;
  tags: CastTags | undefined;
  view: SiteView;
  extra: boolean;
  open: Open;
}) {
  return (
    <tr onClick={() => open(row.code)} data-site-row={row.code}>
      <td>
        <button type="button" className="code" onClick={() => open(row.code)}>
          <JavCode>{row.code}</JavCode>
        </button>
      </td>
      {(view === "all" || view === "actresses") && (
        <td>
          <span className="rom jcmp-name">{row.name || "—"}</span>
        </td>
      )}
      {view === "all" ? (
        SITE_FIELDS.map(({ id }) => <Mark key={id} row={row} field={id} />)
      ) : (
        <>
          {MAIN_SITES.map((s) => (
            <td key={s} className={tagLook(cellLook(row, s, view), view, tags?.[s])}>
              <SiteValue meta={row.book?.sites[s]?.meta} field={view} tags={tags?.[s]} />
            </td>
          ))}
          {extra && <Others row={row} field={view} />}
        </>
      )}
    </tr>
  );
});

/** ช่องนักแสดงที่มีป้าย ใช้สีของป้ายหนักสุด · เว็บที่ใช้อยู่ยังเป็นสีเดิม */
function tagLook(look: string, view: SiteView, tags: CastTags[string] | undefined) {
  const top = view === "actresses" ? heaviest(tags) : null;
  return top && look !== "use" ? `t-${top}` : look;
}

/** ช่องสีในภาพรวม */
function Mark({ row, field }: { row: SiteRow; field: SiteField }) {
  const x = row.f[field];
  const text = x.kind === "empty" ? "—" : (x.used ?? (x.own ? "แก้เอง" : "ไม่รู้เว็บ"));
  // ชื่อเว็บยาวตัดในช่องได้ ชี้แล้วเห็นชื่อเต็ม
  const why = x.diffs.length ? `ใช้ ${text} อยู่ แต่ ${x.diffs.join(", ")} ให้ไม่ตรงกัน` : (x.used ?? undefined);
  return (
    <td>
      <span className={"jcmp-c " + (row.book || x.kind === "empty" ? x.kind : "nobook")} title={why}>
        {text}
      </span>
    </td>
  );
}

function Others({ row, field }: { row: SiteRow; field: SiteField }) {
  const list = others(row).filter((s) => cellLook(row, s, field) !== "none");
  if (!list.length) return <td className="none">—</td>;
  const looks = list.map((s) => cellLook(row, s, field));
  return (
    <td className={looks.includes("use") ? "use" : looks.includes("diff") ? "diff" : "plain"}>
      {list.map((s) => (
        <div key={s}>
          <div className="yomi">{s}</div>
          <SiteValue meta={row.book?.sites[s]?.meta} field={field} />
        </div>
      ))}
    </td>
  );
}

export default function SitesTable(p: {
  rows: SiteRow[];
  view: SiteView;
  tags: Map<string, CastTags>;
  sort: SiteSort;
  onSort: (by: string) => void;
  open: Open;
}) {
  const { rows, view, sort } = p;
  const all = view === "all";
  const named = all || view === "actresses";
  const extra = rows.some((r) => others(r).length > 0);
  // ชี้ที่ตาราง ไม่ใช่กล่องเลื่อน ตัววาดแถวใกล้จอหากล่องเลื่อนจากชั้นที่ครอบอยู่ ชี้กล่องเลื่อนเองแล้วแถวล่างว่าง
  const root = useRef<HTMLTableElement>(null);
  const body = (r: HTMLElement | null) => r?.querySelector("tbody")?.children;
  const [a, b] = useNearRows(root, rows.length, Math.ceil(window.innerHeight / 40) + 1, (r) => body(r) ?? []);
  useLayoutEffect(() => {
    nearHeight(root.current, body(root.current));
  }, [rows, view]);
  // เปลี่ยนช่อง ตัวกรอง หรือการเรียง เริ่มดูจากแถวแรก
  useLayoutEffect(() => {
    root.current?.parentElement?.scrollTo(0, 0);
  }, [rows, view]);
  const cols = (named ? 2 : 1) + (all ? SITE_FIELDS.length : MAIN_SITES.length + Number(extra));
  const head = (by: string, label: string) => {
    const on = sort.by === by;
    return (
      <th key={by} aria-sort={on ? (sort.down ? "descending" : "ascending") : "none"}>
        <button type="button" className="thsort" onClick={() => p.onSort(by)} data-site-sort={by}>
          {label}
          <SortArrow dir={on ? (sort.down ? -1 : 1) : 0} />
        </button>
      </th>
    );
  };
  return (
    <div className="jcmp-wrap" data-sites-table={view}>
      <table ref={root} className={"jcmp-t" + (all ? " jcmp-m" : "")}>
        <colgroup>
          <col className="jcmp-cc" />
          {named && <col className="jcmp-cn" />}
        </colgroup>
        <thead>
          <tr>
            {head("code", "รหัส")}
            {named && head("name", "ชื่อที่แสดง")}
            {all ? SITE_FIELDS.map((f) => <th key={f.id}>{f.short}</th>) : MAIN_SITES.map((s) => head(s, s))}
            {!all && extra && <th>เว็บอื่น</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) =>
            i >= a && i < b ? (
              <Row key={r.code} row={r} view={view} tags={p.tags.get(r.code)} extra={extra} open={p.open} />
            ) : (
              <tr key={r.code} data-far>
                <td colSpan={cols} />
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}
