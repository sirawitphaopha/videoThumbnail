/* แถบเครื่องมือของตารางแท็ก ติดบนจอตลอด (BUGS ข้อ 719)
   แถวแรก ช่องค้นหา ตัวกรอง การเรียง สร้างแท็ก · แถวสอง ปุ่มหมวดพร้อมจำนวน กดแล้วเลื่อนไปหมวดนั้น */
import Dropdown from "../../components/Dropdown";
import SearchBox from "../../components/SearchBox";
import { IcPlus } from "../../components/icons";
import { TAG_CATS, catLabel } from "../../lib/tagGroups";
import { TAG_SHOWS, type TagShow, type TagSort, type TagView } from "../../lib/tagTable";

export type BarState = { q: string; show: TagShow; sort: TagSort };
/** หมวดทั้งหมดตามลำดับในตาราง ไม่มีหมวดไว้ท้าย */
const CATS = [...TAG_CATS.map((c) => c.label), catLabel(undefined)];
export const LOOSE = "ยังไม่จัด";

export default function JavTagBar(p: {
  v: BarState;
  set: (v: Partial<BarState>) => void;
  view: TagView;
  shows: Record<TagShow, number>;
  loose: number;
  at: string;
  go: (id: string) => void;
  onNew: () => void;
}) {
  const jump = (id: string, n: number, extra = "") => (
    <button
      key={id}
      type="button"
      className={"tagjump" + (p.at === id ? " on" : "") + extra}
      aria-current={p.at === id || undefined}
      aria-disabled={n === 0 || undefined}
      title={n === 0 ? `${id} ไม่มีแท็กที่ตรงกับที่ค้นหรือกรองอยู่` : undefined}
      onClick={() => {
        if (n) p.go(id);
      }}
      data-tag-jump={id}
    >
      {id}
      <b>{n}</b>
    </button>
  );
  return (
    <div className="tagbar" data-tag-bar>
      <div className="tagbar-row">
        <div className="tagbar-find">
          <SearchBox
            value={p.v.q}
            onChange={(q) => p.set({ q })}
            placeholder="ค้นชื่อแท็ก ความหมาย หรือคำญี่ปุ่น"
            label="ค้นหาแท็ก"
            swapLabel={p.view.swapped ? p.view.used : ""}
            width="100%"
          />
        </div>
        {/* ครอบทีละตัว รายการแบบลอยยืดไปสุดขอบขวาของกล่องที่ครอบปุ่ม อยู่ในแถวตรง ๆ แล้วยาวเต็มจอ (BUGS ข้อ 719.6) */}
        <span className="tagbar-dd">
          <Dropdown
            portal
            label="แสดงแท็กแบบไหน"
            value={p.v.show}
            onChange={(show) => p.set({ show })}
            options={TAG_SHOWS.map((x) => ({
              value: x.value,
              label: `${x.label} (${p.shows[x.value]})`,
              off: p.shows[x.value] === 0 ? "ไม่มีแท็กแบบนี้" : undefined,
            }))}
          />
        </span>
        <span className="tagbar-dd">
          <Dropdown
            portal
            label="เรียงแท็กในหมวด"
            value={p.v.sort}
            onChange={(sort) => p.set({ sort })}
            options={[
              { value: "count", label: "หนังมากไปน้อย" },
              { value: "name", label: "ชื่อ A ถึง Z" },
            ]}
          />
        </span>
        <button type="button" className="btn btn-sm btn-main tagbar-new" onClick={p.onNew} data-jav-tag-new-group>
          <IcPlus size={13} />
          สร้างแท็กใหม่
        </button>
      </div>
      <div className="tagbar-jumps" role="navigation" aria-label="ไปหมวดของแท็ก">
        {CATS.filter((c) => c !== catLabel(undefined) || p.view.per.has(c)).map((c) => jump(c, p.view.per.get(c) ?? 0))}
        {p.loose > 0 && jump(LOOSE, p.loose, " todo")}
      </div>
    </div>
  );
}
