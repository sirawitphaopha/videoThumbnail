/* การ์ดแท็กในหน้าตั้งค่าคลังหนังผู้ใหญ่ (BUGS ข้อ 584.145 584.149 · แผน docs/PLAN-2026-12-15-รวมแท็ก.md หัวข้อ 3)
   ตารางแท็กกลาง ชื่อ ความหมาย คำที่รวม จำนวนเรื่อง ซ่อน · แท็กในคลังที่ยังไม่อยู่กลุ่มไหน กดรวมหรือตั้งเป็นแท็ก
   สร้างแท็กใหม่ เลือกเรื่องให้แท็ก · ข้อมูลเว็บไม่เปลี่ยน ทุกอย่างเก็บในค่าตั้ง */
import { memo, Fragment, useState } from "react";
import Dialog from "../../components/Dialog";
import { Switch } from "../../components/ui";
import { IbPencil, IbSelect, IbTrash, IcClose, IcPlus } from "../../components/icons";
import type { Movie } from "../../lib/api";
import { useJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import { catLabel, catOrder, codesWith, groupOf, normTag, shownTags, tagConfig, withGroup, withoutGroup, withWord, type JavTags, type TagGroup } from "../../lib/tagGroups";
import { JavTagMerge } from "../shelf/JavTagChips";
import SetJavTagEdit from "./SetJavTagEdit";
import SetJavTagMovies from "./SetJavTagMovies";

/** ตารางแท็กร้อยกว่าแถว รายชื่อหนังกับค่าตั้งไม่เปลี่ยนไม่คิดใหม่ (BUGS ข้อ 693.2) */
export default memo(SetJavTags);
function SetJavTags(p: { movies: Movie[] }) {
  const { settings, update } = useSettings();
  const { map } = useJavMeta();
  const [edit, setEdit] = useState<TagGroup | "new" | null>(null);
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [mergeWord, setMergeWord] = useState<string | null>(null);
  const [del, setDel] = useState<TagGroup | null>(null);
  const save = (t: JavTags) => void update({ javTags: t });
  void settings?.javTags; // วาดใหม่เมื่อค่าตั้งแท็กเปลี่ยน
  const t = tagConfig();

  // จำนวนเรื่องต่อแท็ก นับแบบตัวกรอง (รวมใส่เอง ไม่นับที่ซ่อนเฉพาะเรื่อง) · แท็กที่ซ่อนทั้งคลังนับแยก
  const count = new Map<string, number>();
  const loose = new Map<string, number>();
  for (const m of p.movies) {
    const x = map[m.id];
    if (!x) continue;
    for (const name of new Set(shownTags(x.tags, x.code))) count.set(normTag(name), (count.get(normTag(name)) ?? 0) + 1);
    for (const raw of new Set(x.tags)) if (!groupOf(raw)) loose.set(raw.trim(), (loose.get(raw.trim()) ?? 0) + 1);
  }
  const n = (g: TagGroup) => count.get(normTag(g.name)) ?? 0;
  const mine = (g: TagGroup) => codesWith(t, g.name).length;
  // เรียงตามหมวด ในหมวดเรียงตามจำนวนเรื่อง (BUGS ข้อ 584.158)
  const groups = [...t.groups].sort((a, b) => catOrder(a.cat) - catOrder(b.cat) || n(b) - n(a) || a.name.localeCompare(b.name));
  const looseList = [...loose.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  return (
    <div className="setcard" data-jav-tags>
      <h3>แท็ก</h3>
      <div className="small" style={{ marginBottom: 10 }}>
        แต่ละเว็บเขียนแท็กไม่เหมือนกัน รวมคำที่ความหมายเดียวกันเป็นแท็กเดียว ใส่ความหมาย ซ่อนแท็กที่ไม่ใช่เนื้อหาจากตัวกรอง และเลือกใส่แท็กให้เรื่องที่เว็บใส่ไม่ครบ ข้อมูลที่ดึงจากเว็บไม่เปลี่ยน ไฟล์ .nfo ที่ส่งออกใช้ชื่อแท็กตามนี้
      </div>
      {/* แท็กเรื่องคุณภาพในแผงรายละเอียดหนัง ค่าเริ่มต้นซ่อน แผงรายละเอียดกดดูชั่วคราวได้ (BUGS ข้อ 584.172) */}
      <div style={{ marginBottom: 10 }} data-jav-tag-quality-switch>
        <Switch on={!t.qualityShown} onChange={(v) => save({ ...t, qualityShown: !v })} label="ซ่อนแท็กเรื่องคุณภาพในแผงรายละเอียดหนัง (Hi-Def 4K Featured Actress) กดดูได้ที่แผงรายละเอียด" />
      </div>
      <div className="sitehealth-bar">
        <button type="button" className="btn btn-sm btn-main" onClick={() => setEdit("new")} data-jav-tag-new-group><IcPlus size={13} />สร้างแท็กใหม่</button>
        <span className="small" style={{ color: "var(--txt3)" }}>แท็กกลาง {t.groups.length} แท็ก ซ่อน {t.groups.filter((g) => g.hidden).length}</span>
      </div>
      <table className="sitehealth-table javtags-table" data-jav-tags-table>
        <thead><tr><th>แท็ก</th><th>ความหมาย</th><th>คำที่นับเป็นแท็กนี้</th><th className="num">เรื่อง</th><th /></tr></thead>
        <tbody>
          {groups.map((g, i) => (
            <Fragment key={g.name}>
            {(i === 0 || groups[i - 1].cat !== g.cat) && <tr className="javtags-cat" data-jav-tags-cat={catLabel(g.cat)}><td colSpan={5}>{catLabel(g.cat)} ({groups.filter((x) => x.cat === g.cat).length})</td></tr>}
            <tr className={g.hidden ? "dim" : ""} data-jav-tag-row={g.name}>
              <td className="nw"><b>#{g.name}</b>{g.hidden && <span className="javtag-src" style={{ marginLeft: 6 }}>ซ่อน</span>}</td>
              <td>{g.meaning}</td>
              <td className="javtags-words">
                {/* คำละป้าย คำที่มีจุลภาคในตัว (3P, 4P) ไม่ปนกับคำอื่น (เจอในภาพ BUGS ข้อ 584.145) */}
                {g.words.filter((w) => normTag(w) !== normTag(g.name)).map((w) => <span key={w} className="javtag-word">{w}</span>)}
                {(g.hints ?? []).map((w) => <span key={"h" + w} className="javtag-word hint" title="คำในชื่อเรื่องญี่ปุ่นที่ใช้แนะนำแท็กนี้">{w}</span>)}
              </td>
              <td className="num" title={mine(g) ? `ใส่เอง ${mine(g)} เรื่อง` : undefined}>{n(g)}</td>
              <td className="nw javtags-acts">
                <button type="button" className="btn btn-ghost btn-sm" title="เลือกเรื่องที่มีแท็กนี้ ใส่ให้เรื่องที่เว็บใส่ไม่ครบ" onClick={() => setPickFor(g.name)} data-jav-tag-pick-movies={g.name}><IbSelect size={13} />เลือกเรื่อง</button>
                <button type="button" className="btn btn-ghost btn-sm" title="แก้ชื่อ ความหมาย คำที่รวม ซ่อน" onClick={() => setEdit(g)} data-jav-tag-edit-open={g.name}><IbPencil size={13} />แก้</button>
                <button type="button" className="btn btn-ghost btn-sm" title="ลบแท็กนี้ คำที่เคยรวมกลับเป็นแท็กเดิมของเว็บ แท็กที่ใส่เองยังอยู่" onClick={() => setDel(g)} data-jav-tag-del={g.name}><IbTrash size={13} />ลบ</button>
              </td>
            </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
      {/* แท็กของเว็บที่ยังไม่อยู่แท็กกลาง กดแล้วรวมเข้าแท็กที่มี หรือตั้งเป็นแท็กใหม่ (แผนข้อ 3.2) */}
      <div className="small" style={{ color: "var(--txt2)", margin: "14px 0 6px" }}>แท็กในคลังที่ยังไม่อยู่แท็กกลาง ({looseList.length}) กดเพื่อรวมเข้าแท็กที่มี หรือตั้งเป็นแท็กใหม่</div>
      <div className="javtag-pool" style={{ maxHeight: "none" }} data-jav-tags-loose>
        {looseList.length === 0 && <span className="small" style={{ color: "var(--txt3)" }}>ทุกแท็กในคลังอยู่แท็กกลางแล้ว</span>}
        {looseList.map(([w, c]) => (
          <button key={w} type="button" className="javchip" onClick={() => setMergeWord(w)} title="กดเพื่อรวมเข้าแท็กที่มี หรือตั้งเป็นแท็กใหม่" data-jav-tag-loose={w}>#{w}<span className="javtag-pick-mean" style={{ marginLeft: 5 }}>{c}</span></button>
        ))}
      </div>

      {edit && <SetJavTagEdit group={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSave={(old, g) => { save(withGroup(t, old || g.name, g)); setEdit(null); }} />}
      {/* ลบแท็กถามก่อน ความหมายที่เขียนไว้หายไปด้วย (เจอในภาพ BUGS ข้อ 584.145) */}
      <Dialog open={!!del} onClose={() => setDel(null)} title={`ลบแท็ก #${del?.name ?? ""} ไหม`} splitActions width={400}
        actions={<><button type="button" className="btn btn-danger btn-sm" onClick={() => { if (del) save(withoutGroup(t, del.name)); setDel(null); }} data-jav-tag-del-yes><IbTrash size={14} />ลบแท็ก</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDel(null)}><IcClose size={12} />ยกเลิก</button></>}>
        <div style={{ fontSize: 13.5, lineHeight: 1.65, textAlign: "left" }} data-jav-tag-del-txt>
          <div>คำที่เคยรวมไว้กลับเป็นแท็กเดิมของเว็บ</div>
          <div>ความหมายที่เขียนไว้หายไปด้วย</div>
          <div>แท็กที่ใส่เองให้เรื่องต่าง ๆ ยังอยู่</div>
        </div>
      </Dialog>
      {pickFor && <SetJavTagMovies tag={pickFor} movies={p.movies} map={map} onSave={save} onClose={() => setPickFor(null)} />}
      {mergeWord && (
        <JavTagMerge v={{ name: mergeWord, meaning: "", hidden: false, manual: false, off: false, web: [mergeWord] }} onClose={() => setMergeWord(null)}
          newGroup={() => { setEdit({ name: mergeWord, meaning: "", words: [mergeWord], hidden: false, hints: [] }); setMergeWord(null); }}
          onPick={(to) => { save(withWord(t, mergeWord, to)); setMergeWord(null); }} />
      )}
    </div>
  );
}
