/* หน้าต่างเทียบข้อมูลของเรื่องเดียวจากทุกเว็บ (BUGS ข้อ 987.5 พี่กันเลือกรวมแบบ 1 กับ 2)
   เปิดมาเป็นตารางเต็ม · กดชื่อเว็บ ตารางหดไปซ้าย หน้าเว็บที่เก็บไว้ขึ้นทางขวา · กดช่องเลือกใช้ค่าของเว็บนั้น บันทึกแล้วคลังเปลี่ยน */
import { useState } from "react";
import { IcClose, IbTick, IcRefresh } from "../icons";
import Dialog from "../Dialog";
import JavCode from "../JavCode";
import { Keep, Skel } from "../ui";
import type { Actress, SiteRec } from "../../lib/api";
import type { CastTags } from "../../lib/castTags";
import { fmtDateTime } from "../../lib/format";
import { SITE_FIELDS, cellLook, siteText, type SiteField, type SiteRow } from "../../lib/siteCompare";
import NameKanji from "../kanji/NameKanji";
import SiteCovers from "./SiteCovers";
import SitePageView from "./SitePageView";
import SiteValue, { SiteLegend } from "./SiteValue";
import { useSiteDialog, type Picks } from "./useSiteDialog";
import "../../styles/sites.css";

/** เวลาที่เก็บ · ของที่นำเข้าเก็บเวลาเป็นข้อความ ISO */
const whenOf = (at: string) => {
  const ms = Number(at) || Date.parse(at);
  return ms ? fmtDateTime(ms / 1000) : "";
};
/** หัวคอลัมน์แคบ เหลือวันกับเดือน เวลาเต็มขึ้นตอนชี้ */
const dayOf = (at: string) => whenOf(at).replace(/ \d{4} เวลา.*/, "");

export default function SiteDialog({ code, onClose }: { code: string; onClose: () => void }) {
  const d = useSiteDialog(code);
  const { row, picks, busy } = d;
  const [who, setWho] = useState<Actress | null>(null);
  const n = Object.keys(picks).length;
  const rec = d.site ? row?.book?.sites[d.site] : undefined;
  const why = busy ? "กำลังทำงานอยู่ รอสักครู่" : n === 0 ? "กดช่องของเว็บที่อยากใช้ก่อน แล้วค่อยบันทึก" : undefined;
  return (
    <Dialog
      open
      kind={n ? "work" : "menu"}
      onClose={onClose}
      title="เทียบข้อมูลจากทุกเว็บ"
      width={1800}
      height="min(100%, 920px)"
      splitActions
      actions={
        <>
          <button
            type="button"
            className={"btn " + (busy ? "btn-wait" : "btn-ghost")}
            aria-disabled={!!busy || undefined}
            title={busy ? "กำลังทำงานอยู่ รอสักครู่" : "ถามทุกเว็บใหม่ ค่าในคลังยังไม่เปลี่ยนจนกว่าจะกดบันทึก"}
            onClick={() => void d.refetch()}
            data-site-refetch
          >
            <Keep all={["กำลังดึงทุกเว็บ…"]} icon={<IcRefresh size={15} />}>
              {busy === "fetch" ? "กำลังดึงทุกเว็บ…" : "ดึงใหม่ทุกเว็บ"}
            </Keep>
          </button>
          <span className="jcmp-acts">
            <button type="button" className="btn btn-ghost" onClick={onClose} data-site-close>
              <IcClose size={14} />
              ปิด
            </button>
            <button
              type="button"
              className={"btn " + (why ? "btn-wait" : "btn-main")}
              aria-disabled={!!why || undefined}
              title={why}
              onClick={() => !why && void d.apply()}
              data-site-save
            >
              <Keep all={["บันทึกค่าที่เลือก (9)"]} icon={<IbTick size={15} />}>
                {busy === "save" ? "กำลังบันทึก…" : n ? `บันทึกค่าที่เลือก (${n})` : "บันทึกค่าที่เลือก"}
              </Keep>
            </button>
          </span>
        </>
      }
    >
      <div className="jcmp-dlg" data-site-dialog={code}>
        {d.err ? (
          <div className="jcmp-nopage">อ่านข้อมูลแยกเว็บไม่ได้ {d.err}</div>
        ) : !row ? (
          d.loading ? (
            <Skel w="100%" h={360} />
          ) : (
            <div className="jcmp-nopage">ไม่มีเรื่อง {code} ในคลังแล้ว</div>
          )
        ) : (
          <>
            <Head row={row} />
            <div className={"jcmp-two" + (rec ? " on" : "")}>
              <Table
                row={row}
                tags={d.tags}
                sites={d.sites}
                picks={picks}
                site={rec ? d.site : null}
                onPick={d.pick}
                onSite={d.setSite}
                onKanji={setWho}
              />
              {rec && <SitePageView code={code} site={d.site!} rec={rec} onClose={() => d.setSite(null)} />}
            </div>
          </>
        )}
      </div>
      {who && <NameKanji who={who} onClose={() => setWho(null)} />}
    </Dialog>
  );
}

function Head({ row }: { row: SiteRow }) {
  const diff = Object.values(row.f).filter((x) => x.kind === "diff").length;
  return (
    <div className="jcmp-top">
      <div className="ttl">
        <div>
          <span className="javpill code">
            <JavCode>{row.code}</JavCode>
          </span>{" "}
          <b className="jcmp-name">{row.name || "—"}</b>
        </div>
        <div className="small" title={row.meta.titleOrig || row.meta.titleEn}>
          {row.meta.titleOrig || row.meta.titleEn || "—"}
        </div>
      </div>
      <SiteLegend />
      <span className={"javpill " + (diff || !row.book ? "warn" : "ok")} data-site-diffs={diff}>
        {!row.book ? "ยังไม่ได้เก็บแยกเว็บ" : diff ? `ไม่ตรงกัน ${diff} ช่อง` : "ทุกเว็บตรงกัน"}
      </span>
    </div>
  );
}

type TableProps = {
  row: SiteRow;
  tags: CastTags | undefined;
  sites: string[];
  picks: Picks;
  /** เว็บที่เปิดหน้าอยู่ทางขวา */
  site: string | null;
  onPick: (f: SiteField, s: string) => void;
  onSite: (s: string | null) => void;
  onKanji: (a: Actress) => void;
};
function Table(p: TableProps) {
  const { row, sites } = p;
  const head = (s: string) => {
    const rec: SiteRec | undefined = row.book?.sites[s];
    const why = row.book?.errs[s];
    const sub = rec ? `เก็บไว้ ${dayOf(rec.at)}` : why ? "ดึงไม่ได้" : row.book ? "ไม่มีเรื่องนี้" : "ยังไม่ได้เก็บ";
    const on = p.site === s;
    return (
      <th key={s} className={"site" + (on ? " on" : "")}>
        <button
          type="button"
          aria-disabled={!rec || undefined}
          aria-pressed={on}
          title={rec ? (on ? "กลับเป็นตารางเต็ม" : `ดูหน้าของ ${s} ที่เก็บไว้เมื่อ ${whenOf(rec.at)}`) : (why ?? sub)}
          onClick={() => rec && p.onSite(on ? null : s)}
          data-site-head={s}
        >
          <span className="lk">{s}</span>
          <span className="sub">{sub}</span>
        </button>
      </th>
    );
  };
  const cell = (f: SiteField, s: string) => {
    const look = cellLook(row, s, f, p.picks[f]);
    const inner = (
      <SiteValue
        meta={row.book?.sites[s]?.meta}
        field={f}
        tags={f === "actresses" ? p.tags?.[s] : undefined}
        onKanji={p.onKanji}
      />
    );
    if (look === "none")
      return (
        <td key={s} className="none">
          {inner}
        </td>
      );
    const press = () => p.onPick(f, s);
    return (
      <td
        key={s}
        className={"pick " + look}
        role="button"
        tabIndex={0}
        aria-pressed={look === "use"}
        title={look === "use" ? "ใช้ค่านี้อยู่" : `กดเพื่อใช้ค่าของ ${s}`}
        onClick={press}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          press();
        }}
        data-site-cell={`${f}|${s}`}
      >
        {inner}
      </td>
    );
  };
  return (
    <div className="jcmp-wrap">
      <table className="jcmp-t jcmp-p" data-site-table>
        <colgroup>
          <col className="jcmp-cf" />
          {sites.map((s) => (
            <col key={s} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th>ช่องข้อมูล</th>
            {sites.map(head)}
          </tr>
        </thead>
        <tbody>
          {SITE_FIELDS.map(({ id, label }) => (
            <tr key={id}>
              <td className="f">
                {label}
                {row.f[id].own && !p.picks[id] && (
                  <div className="own" title={`ค่าในคลังไม่ตรงกับเว็บไหน ${siteText(row.meta, id)}`} data-site-own={id}>
                    แก้เอง
                  </div>
                )}
              </td>
              {sites.map((s) => cell(id, s))}
            </tr>
          ))}
          <tr>
            <td className="f">แท็ก</td>
            {sites.map((s) => {
              const tags = row.book?.sites[s]?.meta.tags ?? [];
              return (
                <td key={s} className={tags.length ? "" : "none"}>
                  {tags.length === 0 ? (
                    "—"
                  ) : (
                    <>
                      <div className="clamp" title={tags.join(", ")}>
                        {tags.join(", ")}
                      </div>
                      <div className="yomi">ทั้งหมด {tags.length} แท็ก</div>
                    </>
                  )}
                </td>
              );
            })}
          </tr>
          <SiteCovers row={row} sites={sites} />
        </tbody>
      </table>
    </div>
  );
}
