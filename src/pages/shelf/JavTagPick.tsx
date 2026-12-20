/* หน้าต่างเลือกแท็กของเรื่อง (BUGS ข้อ 584.145 584.149)
   ติ๊กออกแท็กของเว็บ = ซ่อนเฉพาะเรื่องนี้ ข้อมูลเว็บยังเก็บ (พี่กัน "ซ่อนไว้เป็นข้อมูลแหละ") · ติ๊กออกแท็กที่ใส่เอง = เอาออก
   ค้นแล้วกดแท็กที่มีอยู่เพื่อใส่ หรือพิมพ์ชื่อใหม่แล้วกด Enter · บันทึกทันทีทุกครั้งที่กด ผูกกับรหัสหนัง ดึงข้อมูลทับแล้วไม่หาย */
import JavCode from "../../components/JavCode";
import { useState } from "react";
import Dialog from "../../components/Dialog";
import ThaiInput from "../../components/ThaiInput";
import { IbTick, IcPlus } from "../../components/icons";
import type { JavMeta } from "../../lib/api";
import { useSettings } from "../../lib/settings";
import { catLabel, catOrder, normTag, tagConfig, tagViews, withHiddenFor, withManual } from "../../lib/tagGroups";

export default function JavTagPick(p: { meta: JavMeta; code: string; onClose: () => void }) {
  const { update } = useSettings();
  const [q, setQ] = useState("");
  const views = tagViews(p.meta.tags, p.code);
  const have = new Set(views.filter((v) => !v.off).map((v) => normTag(v.name)));
  const save = (fn: typeof withManual, name: string, on: boolean) =>
    void update({ javTags: fn(tagConfig(), p.code, name, on) });
  const toggle = (name: string, manual: boolean, on: boolean) =>
    manual ? save(withManual, name, on) : save(withHiddenFor, name, !on);
  const words = normTag(q).split(" ").filter(Boolean);
  const pool = tagConfig()
    .groups.filter(
      (g) =>
        !have.has(normTag(g.name)) &&
        (!words.length || words.every((w) => `${g.name} ${g.meaning} ${g.words.join(" ")}`.toLowerCase().includes(w))),
    )
    .sort((a, b) => catOrder(a.cat) - catOrder(b.cat) || a.name.localeCompare(b.name));
  const isNew = !!q.trim() && !tagConfig().groups.some((g) => normTag(g.name) === normTag(q)) && !have.has(normTag(q));
  const add = (name: string) => {
    save(withManual, name, true);
    setQ("");
  };

  return (
    <Dialog
      open
      onClose={p.onClose}
      title={
        <>
          แท็กของ <JavCode>{p.code}</JavCode>
        </>
      }
      width={560}
      actions={
        <button type="button" className="btn btn-main btn-sm" onClick={p.onClose}>
          <IbTick size={14} />
          เสร็จ
        </button>
      }
    >
      <div style={{ display: "grid", gap: 12, textAlign: "left" }} data-jav-tag-pick>
        <div>
          <div className="small" style={{ color: "var(--txt2)", marginBottom: 6 }}>
            แท็กของเรื่องนี้ ติ๊กออกแท็กของเว็บเพื่อซ่อนเฉพาะเรื่องนี้ ข้อมูลเว็บยังเก็บไว้
          </div>
          <div className="javtag-pick-list">
            {views.length === 0 && (
              <span className="small" style={{ color: "var(--txt3)" }}>
                ยังไม่มีแท็ก
              </span>
            )}
            {views.map((v) => (
              <label
                key={v.name}
                className={"javtag-pick-row" + (v.off ? " off" : "")}
                title={[v.meaning, v.manual ? "ใส่เอง" : `จากเว็บ ${v.web.join(", ")}`].filter(Boolean).join("\n")}
                data-jav-tag-pick-row={v.name}
              >
                <input type="checkbox" checked={!v.off} onChange={(e) => toggle(v.name, v.manual, e.target.checked)} />
                <span className="javtag-pick-name">#{v.name}</span>
                <span className={"javtag-src" + (v.manual ? " mine" : "")}>{v.manual ? "ใส่เอง" : "เว็บ"}</span>
                {v.meaning && <span className="javtag-pick-mean">{v.meaning}</span>}
              </label>
            ))}
          </div>
        </div>
        <div>
          <ThaiInput
            label="ค้นหรือพิมพ์แท็กใหม่"
            value={q}
            onChange={setQ}
            placeholder="ค้นชื่อ ความหมาย หรือพิมพ์แท็กใหม่แล้วกด Enter"
            onKeyDown={(e) => {
              if (e.key === "Enter" && q.trim()) {
                e.preventDefault();
                add(pool[0] && words.length ? pool[0].name : q.trim());
              }
            }}
          />
          <div className="javtag-pool" data-jav-tag-pool>
            {isNew && (
              <button type="button" className="javchip mine" onClick={() => add(q.trim())} data-jav-tag-new>
                <IcPlus size={11} />
                ใส่แท็กใหม่ #{q.trim()}
              </button>
            )}
            {/* แท็กกลางแบ่งตามหมวด หัวหมวดขึ้นตอนหมวดเปลี่ยน (BUGS ข้อ 584.158) */}
            {pool.map((g, i) => (
              <span key={g.name} style={{ display: "contents" }}>
                {(i === 0 || pool[i - 1].cat !== g.cat) && (
                  <span className="javtag-cat" data-jav-tag-cat={catLabel(g.cat)}>
                    {catLabel(g.cat)}
                  </span>
                )}
                <button
                  type="button"
                  className={"javchip" + (g.hidden ? " dim" : "")}
                  title={g.meaning || undefined}
                  onClick={() => add(g.name)}
                  data-jav-tag-pool-item={g.name}
                >
                  + {g.name}
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
