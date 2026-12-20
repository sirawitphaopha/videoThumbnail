/* หน้าต่างเลือกเรื่องให้แท็ก (BUGS ข้อ 584.145 พี่กัน "เพิ่มเองได้เเล้วสามารถเลือกใส่เรื่องไหนได้มั่ง เพราะบางเรื่องอาจจะมีไม่ครบ")
   รายการเรื่องในคลังหนังผู้ใหญ่ที่มีรหัส ติ๊กแล้วเป็นแท็กที่ใส่เอง ผูกกับรหัส · เรื่องที่เว็บใส่แท็กนี้อยู่แล้วติ๊กไว้จาง บอกว่ามาจากเว็บ
   บันทึกทันทีทุกครั้งที่ติ๊ก */
import JavCode from "../../components/JavCode";
import { useState } from "react";
import Dialog from "../../components/Dialog";
import ThaiInput from "../../components/ThaiInput";
import { IbTick } from "../../components/icons";
import type { JavMeta, Movie } from "../../lib/api";
import { codeKey, normTag, tagConfig, tagViews, withManual, type JavTags } from "../../lib/tagGroups";

export default function SetJavTagMovies(p: {
  tag: string;
  movies: Movie[];
  map: Record<string, JavMeta>;
  onSave: (t: JavTags) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const k = normTag(p.tag);
  const rows = p.movies
    .map((m) => ({ m, x: p.map[m.id] }))
    .filter((r): r is { m: Movie; x: JavMeta } => !!r.x?.code?.trim())
    .map((r) => {
      const v = tagViews(r.x.tags, r.x.code).find((t) => normTag(t.name) === k);
      return { ...r, code: codeKey(r.x.code), web: !!v && v.web.length > 0 && !v.off, mine: !!v?.manual };
    })
    .filter((r) => {
      const w = normTag(q);
      return !w || `${r.code} ${r.x.titleOrig} ${r.x.titleEn} ${r.m.name}`.toLowerCase().includes(w);
    })
    .sort((a, b) => Number(b.web || b.mine) - Number(a.web || a.mine) || a.code.localeCompare(b.code));
  const n = rows.filter((r) => r.web || r.mine).length;

  return (
    <Dialog
      open
      onClose={p.onClose}
      title={`เรื่องที่มีแท็ก #${p.tag} (${n})`}
      width={640}
      actions={
        <button type="button" className="btn btn-main btn-sm" onClick={p.onClose}>
          <IbTick size={14} />
          เสร็จ
        </button>
      }
    >
      <div style={{ display: "grid", gap: 10, textAlign: "left" }} data-jav-tag-movies>
        <ThaiInput label="ค้นเรื่อง" value={q} onChange={setQ} placeholder="ค้นรหัสหรือชื่อเรื่อง" autoFocus />
        <div className="javtag-pick-list" style={{ maxHeight: 420 }}>
          {rows.length === 0 && (
            <span className="small" style={{ color: "var(--txt3)" }}>
              ไม่มีเรื่องที่มีรหัสตรงกับที่ค้น
            </span>
          )}
          {rows.map((r) => (
            <label
              key={r.m.id}
              className={"javtag-pick-row" + (r.web && !r.mine ? " web" : "")}
              title={r.web && !r.mine ? "เว็บใส่แท็กนี้ให้เรื่องนี้แล้ว ซ่อนได้ที่แท็กของเรื่องในแผงรายละเอียด" : undefined}
              data-jav-tag-movie={r.code}
            >
              <input
                type="checkbox"
                checked={r.web || r.mine}
                disabled={r.web && !r.mine}
                onChange={(e) => p.onSave(withManual(tagConfig(), r.code, p.tag, e.target.checked))}
              />
              <span className="javtag-pick-name">
                <JavCode>{r.code}</JavCode>
              </span>
              {r.web && !r.mine ? (
                <span className="javtag-src">เว็บ</span>
              ) : r.mine ? (
                <span className="javtag-src mine">ใส่เอง</span>
              ) : null}
              <span
                className="javtag-pick-mean"
                data-elip
                style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {r.x.titleOrig || r.x.titleEn || r.m.name}
              </span>
            </label>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
