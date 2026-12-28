/* หัวข้อหมายเหตุในหน้าตั้งค่า (BUGS ข้อ 490 แผน docs/PLAN-2026-12-13-จัดการหมายเหตุ.md)
   พี่กันสั่ง 13 ธ.ค. 2569 "หน้านี้ในตั้งค่า เสมือนห้องสมุดเก็บหน้าหมายเหตุทั้งหมด เพื่อที่จะเอาไว้ดู เอาไว้เกลา เอาไว้ปรับ … คิดซะว่ามันคือแผนที่ของปุ่มหมายเหตุ"
   ซ้าย รายการกล่อง ⓘ ทุกกล่องจากทะเบียน src/lib/tips เรียงตามหน้า บอกว่าอยู่จุดไหน · ขวา กล่องตัวอย่างกับช่องแก้
   กล่องตัวอย่างใช้ TipBody ตัวเดียวกับกล่องจริง ชั้นสไตล์ infotip กว้างเท่ากัน ตัดบรรทัดเหมือนกัน (พี่กันสั่ง "มันต้องคืออันเดียวกันนะ แบบ 1:1 ถ้าหน้าหมายเหตุเดิมเบี้ยว อันในตัวตั้งค่าก็ต้องเบี้ยว")
   แก้ได้เฉพาะโหมดพัฒนา ตัวติดตั้งของจริงดูได้อย่างเดียว เหมือนหน้าเมนูคลิกขวา */
import SecCard from "../SecCard";
import { useState, useSyncExternalStore } from "react";
import Dropdown from "../../../components/Dropdown";
import InfoTip, { TipBody } from "../../../components/InfoTip";
import SearchBox from "../../../components/SearchBox";
import { Phr } from "../../../components/ui";
import { onTipsChange, tip, tipsVersion, type TipEntry } from "../../../lib/tips";
import type { SetOpen } from "../setCtx";
import TipEditor from "./TipEditor";
import { allTips, filterTips, groupTips, titleOf } from "./tipsList";

/** แก้ได้เฉพาะโหมดพัฒนา (vite dev) ตัวติดตั้งของจริงสร้างแบบ production ไม่มีคำสั่งเขียนไฟล์ · ตัวตรวจตั้ง window.__tipsReadOnly ลองแบบตัวติดตั้งได้ */
const canEdit = () => import.meta.env.DEV && !(window as { __tipsReadOnly?: boolean }).__tipsReadOnly;

export default function SetTips({ pg }: { pg: SetOpen }) {
  const { sec } = pg;
  useSyncExternalStore(onTipsChange, tipsVersion);
  const [q, setQ] = useState("");
  const [page, setPage] = useState("all");
  const [sel, setSel] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, TipEntry>>({});
  const all = allTips();
  const list = filterTips(all, q, page);
  const groups = groupTips(list);
  const pages = groupTips(all).map((g) => ({ value: g.page, label: `${g.page} (${g.rows.length})` }));
  const cur = list.find((r) => r.id === sel) ?? list[0] ?? null;
  const edit = canEdit();
  const shown: TipEntry | null = cur ? (drafts[cur.id] ?? cur.e) : null;
  const setDraft = (e: TipEntry | null) => {
    if (!cur) return;
    setDrafts((d) => {
      const n = { ...d };
      if (e) n[cur.id] = e;
      else delete n[cur.id];
      return n;
    });
  };

  return (
    <SecCard id="tips" sec={sec}>
      <h3>
        หมายเหตุ <InfoTip title="หน้าหมายเหตุ" tip={tip("SetTips.page")} />
      </h3>
      <div className="small" style={{ marginBottom: 10 }}>
        <Phr>{`รวมกล่อง ⓘ ทุกกล่องในโปรแกรม ${all.length} กล่อง บอกว่าอยู่หน้าไหนจุดไหน ${edit ? "แก้ข้อความที่นี่แล้วกล่องจริงทุกหน้าเปลี่ยนตาม" : "ตัวติดตั้งดูได้อย่างเดียว แก้ได้ในโหมดพัฒนา"}`}</Phr>
      </div>
      <div className="tips-top">
        <SearchBox value={q} onChange={setQ} placeholder="ค้นข้อความในกล่อง" label="ค้นหมายเหตุ" width={260} />
        <Dropdown
          label="หน้าที่มีกล่อง"
          value={page}
          onChange={setPage}
          options={[{ value: "all", label: `ทุกหน้า (${all.length})` }, ...pages]}
        />
        <span className="small" data-tips-count>{`${list.length} กล่อง`}</span>
        <span className={"tips-mode " + (edit ? "on" : "")} data-tips-mode={edit ? "edit" : "view"}>
          {edit ? "แก้ได้ โหมดพัฒนา" : "ดูได้อย่างเดียว"}
        </span>
      </div>
      {/* วาดเนื้อเฉพาะตอนเปิดหัวข้อนี้ กล่องตัวอย่างใช้ชั้น infotip เดียวกับกล่องจริง ซ่อนไว้ทั้งที่อยู่ในหน้าแล้วตัวตรวจอื่นที่หา .infotip จะเจอผิดตัว */}
      {sec !== "tips" ? null : !list.length ? (
        <div className="small" data-tips-none>{`ไม่มีกล่องที่ตรงกับคำว่า ${q.trim()}`}</div>
      ) : (
        <div className="tips-body">
          <div className="tips-list" data-tips-list>
            {groups.map((g) => (
              <section key={g.page} data-tips-page={g.page}>
                <h4 className="imghead tips-ph">
                  {g.page}
                  <span className="small">{`${g.rows.length} กล่อง`}</span>
                </h4>
                {g.rows.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={"tips-row" + (r.id === cur?.id ? " on" : "")}
                    aria-pressed={r.id === cur?.id}
                    onClick={() => setSel(r.id)}
                    data-tips-row={r.id}
                  >
                    <span className="tips-rt">
                      {titleOf(drafts[r.id] ?? r.e)}
                      {drafts[r.id] && (
                        <span className="tips-dirty" data-tips-dirty>
                          {" "}
                          ยังไม่บันทึก
                        </span>
                      )}
                    </span>
                    {r.e.where !== titleOf(drafts[r.id] ?? r.e) && <span className="small tips-rw">{r.e.where}</span>}
                  </button>
                ))}
              </section>
            ))}
          </div>
          {cur && shown && (
            <div className="tips-side" data-tips-side={cur.id}>
              <div
                className={"infotip tipprev" + (cur.e.plain ? " plain" : "")}
                role="note"
                aria-label={`ตัวอย่างกล่อง ${titleOf(shown)}`}
                data-tipprev={cur.id}
              >
                <TipBody title={shown.title ?? shown.sample ?? cur.e.where} tip={shown} noAbbr={cur.e.noAbbr} />
              </div>
              <div className="small tips-where" data-tips-where>
                <Phr>{`อยู่ที่ ${cur.e.page} ${cur.e.where}`}</Phr>
              </div>
              <div
                className="small tips-file"
                data-tips-file
              >{`รหัส ${cur.id} ในไฟล์ src/lib/tips/${cur.file}.json`}</div>
              {edit && <TipEditor row={cur} draft={shown} setDraft={setDraft} />}
            </div>
          )}
        </div>
      )}
    </SecCard>
  );
}
