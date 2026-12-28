/* หน้าย่อยตารางแท็กในหน้าตั้งค่าคลังหนังผู้ใหญ่ เปิดจากปุ่มบนหัวหัวข้อ SetAdultPages.tsx (BUGS ข้อ 715.2 · BUGS ข้อ 584.145 584.149 · แผน docs/PLAN-2026-12-15-รวมแท็ก.md หัวข้อ 3)
   ตารางแท็กกลาง ชื่อ ความหมาย คำที่รวม จำนวนเรื่อง ซ่อน · แท็กในคลังที่ยังไม่อยู่กลุ่มไหน กดรวมหรือตั้งเป็นแท็ก
   สร้างแท็กใหม่ เลือกเรื่องให้แท็ก · ข้อมูลเว็บไม่เปลี่ยน ทุกอย่างเก็บในค่าตั้ง */
import { Fragment, memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import Dialog from "../../components/Dialog";
import { Switch } from "../../components/ui";
import { IbPencil, IbSelect, IbTrash, IcClose, IcHide, IcPlus, IcShow } from "../../components/icons";
import JumpBtns from "../../components/JumpBtns";
import type { Movie } from "../../lib/api";
import { useJavMeta } from "../../lib/javMeta";
import { nearHeight, useNearRows } from "../../lib/nearRows";
import { usePageActive } from "../../lib/pageActive";
import { useSettings } from "../../lib/settings";
import {
  catLabel,
  codesWith,
  groupOf,
  normTag,
  shownTags,
  tagConfig,
  withGroup,
  withoutGroup,
  withWord,
  type JavTags,
  type TagGroup,
} from "../../lib/tagGroups";
import { TAG_SHOWS, viewTags, type TagCount, type TagShow } from "../../lib/tagTable";
import { highlightParts, searchByName } from "../../lib/thaiSearch";
import { JavTagMerge } from "../shelf/JavTagChips";
import JavTagBar, { LOOSE, type BarState } from "./JavTagBar";
import SetJavTagEdit from "./SetJavTagEdit";
import SetJavTagMovies from "./SetJavTagMovies";
import { useTagSpy } from "./useTagSpy";
import { useLatestRef } from "../../lib/useLatestRef";

/** คำที่ตรงกับที่ค้นระบายสี */
const Hit = ({ t, used }: { t: string; used: string }) => (
  <>
    {highlightParts(t, used).map((x, i) =>
      x.hit ? (
        <span key={i} className="hl">
          {x.text}
        </span>
      ) : (
        x.text
      ),
    )}
  </>
);

type Act = "movies" | "edit" | "del" | "hide";
/** หนึ่งแท็ก พิมพ์ค้นแล้วคิดใหม่เฉพาะแถวที่เปลี่ยน */
const TagRow = memo(function TagRow({
  g,
  n,
  mine,
  used,
  act,
}: {
  g: TagGroup;
  n: number;
  mine: number;
  used: string;
  act: (a: Act, g: TagGroup) => void;
}) {
  const eye = g.hidden ? `เลิกซ่อน #${g.name} ให้กลับมาอยู่ในตัวกรอง` : `ซ่อน #${g.name} จากตัวกรอง ข้อมูลยังเก็บ`;
  return (
    <tr className={g.hidden ? "dim" : ""} data-jav-tag-row={g.name}>
      <td className="tagname">
        <b>
          #<Hit t={g.name} used={used} />
        </b>
        {g.hidden && <span className="javtag-src">ซ่อน</span>}
      </td>
      <td>
        <Hit t={g.meaning} used={used} />
      </td>
      <td className="javtags-words">
        {/* คำละป้าย คำที่มีจุลภาคในตัว (3P, 4P) ไม่ปนกับคำอื่น (เจอในภาพ BUGS ข้อ 584.145) */}
        {g.words
          .filter((w) => normTag(w) !== normTag(g.name))
          .map((w) => (
            <span key={w} className="javtag-word">
              <Hit t={w} used={used} />
            </span>
          ))}
        {(g.hints ?? []).map((w) => (
          <span key={"h" + w} className="javtag-word hint" title="คำในชื่อเรื่องญี่ปุ่นที่ใช้แนะนำแท็กนี้">
            <Hit t={w} used={used} />
          </span>
        ))}
      </td>
      <td className="num" title={mine ? `ใส่เอง ${mine} เรื่อง` : undefined}>
        {n}
      </td>
      <td>
        <div className="javtags-acts">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            title="เลือกเรื่องที่มีแท็กนี้ ใส่ให้เรื่องที่เว็บใส่ไม่ครบ"
            onClick={() => act("movies", g)}
            data-jav-tag-pick-movies={g.name}
          >
            <IbSelect size={13} />
            เลือกเรื่อง
          </button>
          <button
            type="button"
            className={"btn btn-ghost btn-sm tagact" + (g.hidden ? " on" : "")}
            title={eye}
            aria-label={eye}
            aria-pressed={g.hidden}
            onClick={() => act("hide", g)}
            data-jav-tag-hide={g.name}
          >
            {g.hidden ? <IcHide size={14} /> : <IcShow size={14} />}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm tagact"
            title="แก้ชื่อ หมวด ความหมาย คำที่รวม"
            aria-label={`แก้แท็ก ${g.name}`}
            onClick={() => act("edit", g)}
            data-jav-tag-edit-open={g.name}
          >
            <IbPencil size={13} />
            <span className="tagact-t">แก้</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm tagact"
            title="ลบแท็กนี้ คำที่เคยรวมกลับเป็นแท็กเดิมของเว็บ แท็กที่ใส่เองยังอยู่"
            aria-label={`ลบแท็ก ${g.name}`}
            onClick={() => act("del", g)}
            data-jav-tag-del={g.name}
          >
            <IbTrash size={13} />
            <span className="tagact-t">ลบ</span>
          </button>
        </div>
      </td>
    </tr>
  );
});

/** คำค้น ตัวกรอง การเรียง จำถึงปิดโปรแกรม ไปแก้อย่างอื่นแล้วกลับมาทำต่อได้ */
let bar: BarState = { q: "", show: "all", sort: "count" };

export default function SetJavTags(p: { movies: Movie[]; tabs: React.ReactNode }) {
  const { settings, update } = useSettings();
  const { map } = useJavMeta();
  const [edit, setEdit] = useState<TagGroup | "new" | null>(null);
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [mergeWord, setMergeWord] = useState<string | null>(null);
  const [del, setDel] = useState<TagGroup | null>(null);
  const [v, setV] = useState(bar);
  const set = (x: Partial<BarState>) => setV((o) => (bar = { ...o, ...x }));
  const save = (t: JavTags) => void update({ javTags: t });
  const tags = settings?.javTags; // วาดใหม่เมื่อค่าตั้งแท็กเปลี่ยน
  const t = tagConfig();

  // จำนวนเรื่องต่อแท็ก นับแบบตัวกรอง (รวมใส่เอง ไม่นับที่ซ่อนเฉพาะเรื่อง) · พิมพ์ค้นไม่นับใหม่
  const { c, loose } = useMemo(() => {
    const count = new Map<string, number>(),
      loose = new Map<string, number>();
    for (const m of p.movies) {
      const x = map[m.id];
      if (!x) continue;
      for (const name of new Set(shownTags(x.tags, x.code)))
        count.set(normTag(name), (count.get(normTag(name)) ?? 0) + 1);
      for (const raw of new Set(x.tags)) if (!groupOf(raw)) loose.set(raw.trim(), (loose.get(raw.trim()) ?? 0) + 1);
    }
    const mine = new Map(tagConfig().groups.map((g) => [g.name, codesWith(tagConfig(), g.name).length]));
    const c: TagCount = { n: (g) => count.get(normTag(g.name)) ?? 0, mine: (g) => mine.get(g.name) ?? 0 };
    return { c, loose: [...loose.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) };
  }, [p.movies, map, tags]); // eslint-disable-line react-hooks/exhaustive-deps
  const view = useMemo(() => viewTags(t.groups, v, c), [t.groups, v, c]);
  const shows = useMemo(
    () =>
      Object.fromEntries(TAG_SHOWS.map((s) => [s.value, t.groups.filter((g) => s.pass(g, c)).length])) as Record<
        TagShow,
        number
      >,
    [t.groups, c],
  );
  const looseFound = useMemo(() => searchByName(loose, v.q, (x) => x[0]), [loose, v.q]);

  const root = useRef<HTMLDivElement>(null);
  const spy = useTagSpy(root, usePageActive(), view);
  // หัวตารางตรึงต่อจากหัวหัวข้อกับแถบเครื่องมือ ซึ่งสูงขึ้นเมื่อปุ่มหมวดตกแถว
  useLayoutEffect(() => {
    const el = root.current,
      h = el?.querySelector<HTMLElement>(":scope > h3"),
      b = el?.querySelector<HTMLElement>("[data-tag-bar]");
    if (!el || !h || !b) return;
    const fit = () => {
      el.style.setProperty("--tag-h3", h.offsetHeight + "px");
      el.style.setProperty("--tag-bar", b.offsetHeight + "px");
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(h);
    ro.observe(b);
    return () => ro.disconnect();
  }, []);
  // วาดของในแถวเฉพาะแถวที่เห็นกับแถวใกล้จอ สลับแท็บมาแล้วไม่ต้องจัดวางใหม่ทั้ง 182 แถว (BUGS ข้อ 719.7) · at ลำดับในตารางนับหัวหมวดด้วย
  const at = useMemo(() => {
    let k = -1,
      cat: string | undefined | null = null;
    return view.list.map((g) => {
      if (cat === null || cat !== g.cat) {
        k++;
        cat = g.cat;
      }
      return ++k;
    });
  }, [view.list]);
  const [a, b] = useNearRows(
    root,
    (at.at(-1) ?? -1) + 1,
    Math.ceil(window.innerHeight / 43) + 1,
    (r) => r.querySelector("[data-jav-tags-table] tbody")?.children ?? [],
  );
  useLayoutEffect(() => {
    nearHeight(root.current, root.current?.querySelector("[data-jav-tags-table] tbody")?.children);
  }, [view.list]);
  const live = useLatestRef(save);
  const act = useCallback(
    (a: Act, g: TagGroup) => {
      if (a === "movies") setPickFor(g.name);
      else if (a === "edit") setEdit(g);
      else if (a === "del") setDel(g);
      else live.current(withGroup(tagConfig(), g.name, { ...g, hidden: !g.hidden }));
    },
    [live],
  );
  /** คำที่ค้นไม่เจอ เอาไปตั้งเป็นแท็กใหม่ได้เลย */
  const fresh = (name: string): TagGroup => ({ name, meaning: "", words: [], hidden: false, hints: [] });
  const empty = view.list.length === 0 && looseFound.items.length === 0;

  return (
    <div ref={root} className="setcard" data-jav-tags>
      <h3>
        <span>แท็ก</span>
        <span className="small tagsum" data-tag-sum>
          {view.list.length === t.groups.length
            ? `${t.groups.length} แท็ก`
            : `เจอ ${view.list.length} จาก ${t.groups.length} แท็ก`}
        </span>
        {p.tabs}
      </h3>
      <div className="small" style={{ margin: "-3px 0 6px" }}>
        แต่ละเว็บเขียนแท็กไม่เหมือนกัน รวมคำที่ความหมายเดียวกันเป็นแท็กเดียว ใส่ความหมาย ซ่อนแท็กที่ไม่ใช่เนื้อหาจากตัวกรอง
        และเลือกใส่แท็กให้เรื่องที่เว็บใส่ไม่ครบ ข้อมูลที่ดึงจากเว็บไม่เปลี่ยน ไฟล์ .nfo ที่ส่งออกใช้ชื่อแท็กตามนี้
      </div>
      {/* แท็กเรื่องคุณภาพในแผงรายละเอียดหนัง ค่าเริ่มต้นซ่อน แผงรายละเอียดกดดูชั่วคราวได้ (BUGS ข้อ 584.172) */}
      {/* สวิตช์อยู่ติดข้อความ จอกว้างแล้วปุ่มไปอยู่ขวาสุด ดูไม่ออกว่าเป็นของบรรทัดนี้ (BUGS ข้อ 719.8) */}
      <div
        className="setrow"
        style={{ padding: "5px 0 2px", justifyContent: "flex-start", gap: 18 }}
        data-jav-tag-quality-switch
      >
        <div className="lbl">
          <span>ซ่อนแท็กเรื่องคุณภาพในแผงรายละเอียดหนัง</span>
          <span className="small">เช่น Hi-Def, 4K และ Featured Actress ซึ่งยังกดดูได้จากแผงรายละเอียด</span>
        </div>
        <Switch
          on={!t.qualityShown}
          onChange={(on) => save({ ...t, qualityShown: !on })}
          label="ซ่อนแท็กเรื่องคุณภาพในแผงรายละเอียดหนัง"
        />
      </div>
      <JavTagBar
        v={v}
        set={set}
        view={view}
        shows={shows}
        loose={looseFound.items.length}
        at={spy.at}
        go={spy.go}
        onNew={() => setEdit("new")}
      />
      {empty ? (
        <div className="empty-search" data-tag-empty>
          <div style={{ fontSize: 14 }}>{v.q.trim() ? `ไม่เจอแท็กที่ตรงกับ ${v.q.trim()}` : "ไม่มีแท็กแบบนี้"}</div>
          <div className="minirow">
            {(v.q || v.show !== "all") && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => set({ q: "", show: "all" })}
                data-tag-clear
              >
                <IcClose size={12} />
                ล้างการค้นและตัวกรอง
              </button>
            )}
            {v.q.trim() && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEdit(fresh(v.q.trim()))}
                data-tag-make
              >
                <IcPlus size={13} />
                สร้างแท็ก #{v.q.trim()}
              </button>
            )}
          </div>
        </div>
      ) : (
        view.list.length > 0 && (
          <table className="sitehealth-table javtags-table" data-jav-tags-table>
            <thead>
              <tr>
                <th className="c-tag">แท็ก</th>
                <th className="c-mean">ความหมาย</th>
                <th>คำที่นับเป็นแท็กนี้</th>
                <th className="num c-n">เรื่อง</th>
                <th className="c-act" />
              </tr>
            </thead>
            <tbody>
              {view.list.map((g, i) => (
                <Fragment key={g.name}>
                  {(i === 0 || view.list[i - 1].cat !== g.cat) && (
                    <tr className="javtags-cat" data-jav-tags-cat={catLabel(g.cat)} data-tag-anchor={catLabel(g.cat)}>
                      <td colSpan={5}>
                        {catLabel(g.cat)} ({view.per.get(catLabel(g.cat))})
                      </td>
                    </tr>
                  )}
                  {at[i] >= a && at[i] < b ? (
                    <TagRow g={g} n={c.n(g)} mine={c.mine(g)} used={view.used} act={act} />
                  ) : (
                    <tr data-far data-jav-tag-far={g.name}>
                      <td colSpan={5} />
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )
      )}
      {/* แท็กของเว็บที่ยังไม่อยู่แท็กกลาง กดแล้วรวมเข้าแท็กที่มี หรือตั้งเป็นแท็กใหม่ (แผนข้อ 3.2) */}
      {!empty && (
        <>
          <div
            className="small"
            style={{ color: "var(--txt2)", margin: "14px 0 6px" }}
            data-tag-anchor={looseFound.items.length ? LOOSE : undefined}
          >
            แท็กในคลังที่ยังไม่อยู่แท็กกลาง ({looseFound.items.length}) กดเพื่อรวมเข้าแท็กที่มี หรือตั้งเป็นแท็กใหม่
          </div>
          <div className="javtag-pool" style={{ maxHeight: "none" }} data-jav-tags-loose>
            {looseFound.items.length === 0 && (
              <span className="small" style={{ color: "var(--txt3)" }}>
                {loose.length ? "ไม่มีแท็กที่ยังไม่จัดตรงกับที่ค้น" : "ทุกแท็กในคลังอยู่แท็กกลางแล้ว"}
              </span>
            )}
            {looseFound.items.map(([w, n]) => (
              <button
                key={w}
                type="button"
                className="javchip"
                onClick={() => setMergeWord(w)}
                title="กดเพื่อรวมเข้าแท็กที่มี หรือตั้งเป็นแท็กใหม่"
                data-jav-tag-loose={w}
              >
                #<Hit t={w} used={looseFound.used} />
                <span className="javtag-pick-mean" style={{ marginLeft: 5 }}>
                  {n}
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {edit && (
        <SetJavTagEdit
          group={edit === "new" ? null : edit}
          fresh={edit !== "new" && !t.groups.some((x) => normTag(x.name) === normTag(edit.name))}
          onClose={() => setEdit(null)}
          onSave={(old, g) => {
            save(withGroup(t, old || g.name, g));
            setEdit(null);
          }}
        />
      )}
      {/* ลบแท็กถามก่อน ความหมายที่เขียนไว้หายไปด้วย (เจอในภาพ BUGS ข้อ 584.145) */}
      <Dialog
        open={!!del}
        onClose={() => setDel(null)}
        title={`ลบแท็ก #${del?.name ?? ""} ไหม`}
        splitActions
        width={400}
        actions={
          <>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                if (del) save(withoutGroup(t, del.name));
                setDel(null);
              }}
              data-jav-tag-del-yes
            >
              <IbTrash size={14} />
              ลบแท็ก
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDel(null)}>
              <IcClose size={12} />
              ยกเลิก
            </button>
          </>
        }
      >
        <div style={{ fontSize: 13.5, lineHeight: 1.65, textAlign: "left" }} data-jav-tag-del-txt>
          <div>คำที่เคยรวมไว้กลับเป็นแท็กเดิมของเว็บ</div>
          <div>ความหมายที่เขียนไว้หายไปด้วย</div>
          <div>แท็กที่ใส่เองให้เรื่องต่าง ๆ ยังอยู่</div>
        </div>
      </Dialog>
      {pickFor && (
        <SetJavTagMovies tag={pickFor} movies={p.movies} map={map} onSave={save} onClose={() => setPickFor(null)} />
      )}
      {mergeWord && (
        <JavTagMerge
          v={{ name: mergeWord, meaning: "", hidden: false, manual: false, off: false, web: [mergeWord] }}
          onClose={() => setMergeWord(null)}
          newGroup={() => {
            setEdit({ name: mergeWord, meaning: "", words: [mergeWord], hidden: false, hints: [] });
            setMergeWord(null);
          }}
          onPick={(to) => {
            save(withWord(t, mergeWord, to));
            setMergeWord(null);
          }}
        />
      )}
      <JumpBtns target="[data-settingsscroll]" />
    </div>
  );
}
