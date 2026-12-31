/* หน้าตั้งค่า หัวข้อ "เทียบข้อมูลจากเว็บ" ตารางรวมของทั้งคลัง กดแถวเปิดหน้าต่างเทียบของเรื่องนั้น
   (BUGS ข้อ 987 พี่กัน "มันเทียบทุกเรื่ออง เเละเป็นแม่แบบตารางเลย กรอง เรียง ได้ด้วย" · 987.5 เลือกรวมแบบภาพรวมกับแบบทีละช่อง) */
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import Dialog from "../../../components/Dialog";
import SearchBox from "../../../components/SearchBox";
import SiteDialog from "../../../components/sites/SiteDialog";
import { TagFilter, hasTag, useCastTags } from "../../../components/sites/NameTags";
import { SiteLegend } from "../../../components/sites/SiteValue";
import { siteName } from "../../../components/sites/useSiteDialog";
import { IcClose, IcFolder, IbSave, IbTrash } from "../../../components/icons";
import { Skel } from "../../../components/ui";
import { graphApi, javSiteApi, pickSave } from "../../../lib/api";
import { useActressProfiles } from "../../../lib/actressProfiles";
import { castTags, knownNames, tagLabel, type Seen } from "../../../lib/castTags";
import { fmtSize } from "../../../lib/format";
import { whenHandsOff } from "../../../lib/handsOff";
import { useJavMeta } from "../../../lib/javMeta";
import type { NameTag } from "../../../lib/nameTag";
import { loadSiteBooks, useSiteBooks } from "../../../lib/siteBooks";
import {
  SITE_FIELDS,
  keepRow,
  siteCsv,
  siteHay,
  siteRows,
  sortRows,
  type SiteKeep,
  type SiteRow,
  type SiteSort,
  type SiteView,
} from "../../../lib/siteCompare";
import { searchByName } from "../../../lib/thaiSearch";
import type { SetOpen } from "../setCtx";
import SitesTable from "./SitesTable";
import "../../../styles/sites.css";

const VIEWS: { id: SiteView; label: string }[] = [{ id: "all", label: "ภาพรวม" }, ...SITE_FIELDS];
const KEEPS: { id: SiteKeep; label: string }[] = [
  { id: "all", label: "ทุกเรื่อง" },
  { id: "diff", label: "ไม่ตรงกัน" },
  { id: "single", label: "มีเว็บเดียว" },
  { id: "nofanza", label: "FANZA ไม่มี" },
  { id: "empty", label: "ยังว่าง" },
  { id: "nobook", label: "ยังไม่ได้เก็บแยกเว็บ" },
];
/** ช่อง ตัวกรอง ป้ายชื่อที่กรอง การเรียง จำถึงปิดโปรแกรม */
type Look = { view: SiteView; keep: SiteKeep; tag: NameTag | null; sort: SiteSort };
let last: Look = { view: "all", keep: "all", tag: null, sort: { by: "code", down: false } };

export default function SetSites({ pg }: { pg: SetOpen }) {
  const on = pg.sec === "sites";
  const { map } = useJavMeta();
  const { books, err } = useSiteBooks(on);
  const [look, setLook] = useState(last);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const put = (x: Partial<Look>) => setLook((o) => (last = { ...o, ...x }));
  const { view, keep, sort } = look;
  const tag = view === "actresses" ? look.tag : null;

  const all = useMemo(() => (books ? siteRows(Object.values(map), books, siteName) : null), [map, books]);
  // ภาพรวมไม่ใช้ป้ายชื่อ ตารางขึ้นก่อน แล้วค่อยคิดตอนมือหยุด กดช่องนักแสดงก่อนนั้นคิดทันที (BUGS ข้อ 1489)
  const [ahead, setAhead] = useState(false),
    drawn = on && !!all;
  useEffect(() => {
    if (drawn && !ahead) return whenHandsOff(300, () => setAhead(true));
  }, [drawn, ahead]);
  const tags = useCastTags(ahead || view === "actresses" ? all : null);
  const hay = useMemo(() => new Map((all ?? []).map((r) => [r.code, siteHay(r)])), [all]);
  const counts = useMemo(
    () => Object.fromEntries(KEEPS.map((k) => [k.id, (all ?? []).filter((r) => keepRow(r, k.id, view)).length])),
    [all, view],
  );
  const query = useDeferredValue(q);
  const found = useMemo(() => searchByName(all ?? [], query, (r) => hay.get(r.code) ?? ""), [all, query, hay]);
  const rows = useMemo(
    () =>
      sortRows(
        found.items.filter((r) => keepRow(r, keep, view) && (!tag || hasTag(tags.get(r.code), tag))),
        sort,
        view,
      ),
    [found, keep, sort, view, tag, tags],
  );
  // most ข้อความยาวสุดที่ปุ่มนี้จะเป็นได้ จองความกว้างไว้แบบตัวหนา กดหรือจำนวนเปลี่ยนแล้วแถบไม่ขยับ (BUGS ข้อ 1010)
  const chip = (
    id: string,
    label: string,
    sel: boolean,
    click: () => void,
    mark: Record<string, string>,
    most = label,
  ) => (
    <button
      key={id}
      type="button"
      className={"tabchip" + (sel ? " on" : "")}
      aria-pressed={sel}
      onClick={click}
      data-most={most}
      {...mark}
    >
      {label}
    </button>
  );

  return (
    <div className="setcard jcmp-card" data-setcard="sites">
      <div className="jcmp">
        <h3>
          <span>เทียบข้อมูลจากเว็บ</span>
          <span className="jcmp-acts">
            <button
              type="button"
              className="btn btn-ghost"
              title="เปิดโฟลเดอร์ที่โปรแกรมเก็บข้อมูลของแต่ละเว็บไว้"
              onClick={() =>
                void javSiteApi
                  .openDir()
                  .catch((e) => pg.toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) }))
              }
              data-site-open-dir
            >
              <IcFolder size={15} />
              เปิดโฟลเดอร์ที่เก็บ
            </button>
            <CsvButton rows={rows} toast={pg.toast} />
          </span>
        </h3>
        <div className="jcmp-tools">
          <div className="tabs jcmp-views" role="group" aria-label="ช่องข้อมูลที่ดู">
            {VIEWS.map((x) =>
              chip(
                x.id,
                x.label,
                view === x.id,
                // หัวคอลัมน์ของสองแบบไม่เหมือนกัน เรียงตามเว็บอยู่แล้วไปภาพรวม กลับมาเรียงตามรหัส
                () => put({ view: x.id, sort: { by: "code", down: false } }),
                { "data-site-view": x.id },
              ),
            )}
          </div>
          <div className="jcmp-bar">
            <div className="tabs" role="group" aria-label="กรองเรื่อง">
              {KEEPS.map((k) =>
                chip(
                  k.id,
                  `${k.label} (${(counts[k.id] ?? 0).toLocaleString()})`,
                  keep === k.id,
                  () => put({ keep: k.id }),
                  { "data-site-keep": k.id },
                  `${k.label} (${(all?.length ?? 0).toLocaleString()})`,
                ),
              )}
            </div>
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder="ค้นรหัส ชื่อหนัง นักแสดง"
              label="ค้นรหัส ชื่อหนัง หรือนักแสดง"
              swapLabel={found.swapped ? found.used : ""}
              width={214}
            />
          </div>
        </div>
        <SiteLegend overview={view === "all"} />
        {view === "actresses" && all && <TagFilter all={tags} on={tag} pick={(t) => put({ tag: t })} />}
        {err ? (
          <div className="jcmp-wrap jcmp-nopage">
            อ่านข้อมูลแยกเว็บไม่ได้ {err}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void loadSiteBooks()}>
              อ่านใหม่
            </button>
          </div>
        ) : !all ? (
          <div className="jcmp-wrap jcmp-skel" aria-busy="true">
            {Array.from({ length: 9 }, (_, i) => (
              <Skel key={i} w="100%" h={34} />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="jcmp-wrap jcmp-nopage">
            {all.length === 0 ? "ยังไม่มีเรื่องที่ดึงข้อมูลไว้ ดึงข้อมูลจากรหัสในคลังหนังผู้ใหญ่ก่อน" : "ไม่มีเรื่องที่ตรงกับที่ค้นและกรองอยู่"}
          </div>
        ) : (
          <SitesTable
            rows={rows}
            view={view}
            tags={tags}
            sort={sort}
            onSort={(by) => put({ sort: { by, down: sort.by === by && !sort.down } })}
            open={setOpen}
          />
        )}
        <Foot shown={rows.length} all={all ?? []} toast={pg.toast} />
      </div>
      {open && <SiteDialog code={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function CsvButton({ rows, toast }: { rows: SiteRow[]; toast: SetOpen["toast"] }) {
  const profiles = useActressProfiles();
  const save = async () => {
    const where = await pickSave("เทียบข้อมูลจากเว็บ.csv", "csv", "ตาราง CSV");
    if (!where) return;
    const known = knownNames(profiles),
      seen: Seen = new Map(),
      tags = new Map(rows.map((r) => [r.code, castTags(r.book, known, seen)])),
      tagOf = (code: string, site: string) =>
        (tags.get(code)?.[site] ?? []).flatMap((t) => (t ? [tagLabel(t)] : [])).join(" ");
    try {
      const saved = await graphApi.save(where, null, siteCsv(rows, tagOf), true);
      toast({ kind: "ok", title: `บันทึกตาราง ${rows.length.toLocaleString()} เรื่องแล้ว`, detail: saved });
    } catch (e) {
      toast({ kind: "bad", title: "บันทึกตารางไม่ได้", detail: String(e) });
    }
  };
  const why = rows.length ? undefined : "ไม่มีเรื่องในตาราง";
  return (
    <button
      type="button"
      className={"btn " + (why ? "btn-wait" : "btn-ghost")}
      aria-disabled={!!why || undefined}
      title={why ?? "บันทึกเรื่องที่เห็นในตารางตอนนี้ ครบทุกช่องของทุกเว็บ"}
      onClick={() => !why && void save()}
      data-site-csv
    >
      <IbSave size={15} />
      บันทึกเป็น csv
    </button>
  );
}

/** แถวล่าง จำนวนเรื่องที่เห็น กับขนาดหน้าเว็บที่เก็บไว้ */
function Foot({ shown, all, toast }: { shown: number; all: SiteRow[]; toast: SetOpen["toast"] }) {
  const [ask, setAsk] = useState(false);
  const bytes = all.reduce((n, r) => n + Object.values(r.book?.sites ?? {}).reduce((k, x) => k + x.pageBytes, 0), 0);
  const clear = async () => {
    setAsk(false);
    try {
      const n = await javSiteApi.clearPages();
      toast({ kind: "ok", title: `ลบหน้าเว็บที่เก็บไว้ ${n.toLocaleString()} หน้าแล้ว` });
    } catch (e) {
      toast({ kind: "bad", title: "ลบหน้าเว็บที่เก็บไว้ไม่ครบ", detail: String(e) });
    }
    await loadSiteBooks();
  };
  return (
    <div className="jcmp-foot" data-site-foot>
      <span>
        แสดง {shown.toLocaleString()} จาก {all.length.toLocaleString()} เรื่อง กดที่แถวเพื่อเทียบเรื่องนั้น
      </span>
      {bytes > 0 && (
        <span className="pages">
          หน้าเว็บที่เก็บไว้ {fmtSize(bytes)}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsk(true)} data-site-clear>
            <IbTrash size={13} />
            ลบ
          </button>
        </span>
      )}
      <Dialog
        open={ask}
        onClose={() => setAsk(false)}
        title="ลบหน้าเว็บที่เก็บไว้ทั้งหมด"
        confirm
        splitActions
        actions={
          <>
            <button type="button" className="btn btn-danger btn-sm" onClick={() => void clear()} data-site-clear-yes>
              <IbTrash size={14} />
              ลบ {fmtSize(bytes)}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsk(false)}>
              <IcClose size={12} />
              ยกเลิก
            </button>
          </>
        }
      >
        <div className="small">ตารางกับค่าของแต่ละเว็บยังอยู่ครบ แต่กดชื่อเว็บแล้วจะไม่เห็นหน้าเดิม จนกว่าจะดึงเรื่องนั้นใหม่</div>
      </Dialog>
    </div>
  );
}
