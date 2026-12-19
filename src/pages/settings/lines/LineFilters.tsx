/* แถวตัวกรองของหน้าบรรทัดโค้ด แผงกรองส่วนที่นับ ซ้อนตาม แถบซูม และปุ่มคัดลอกสรุป (แยกจาก SetLines.tsx BUGS ข้อ 726) */
import ClearAllBtn, { SelectAllBtn } from "../../../components/ClearAllBtn";
import Dropdown from "../../../components/Dropdown";
import InfoTip from "../../../components/InfoTip";
import { IcCopy, IcLayers, IcLines } from "../../../components/icons";
import { Seg } from "../../../components/ui";
import { fillTip, tip } from "../../../lib/tips";
import LineFilterPop from "./LineFilterPop";
import LineZoomBar from "./LineZoomBar";
import { cntOf, fmt, thDate, type Row } from "./lineCalc";
import { KIND_NAMES, groupColor, kindColor, type GroupId, type LineStats } from "./lineData";
import { KINDS_TIP, STACK_TIP } from "./lineTips";
import type { LineFilterState, Preset } from "./useLineFilter";
import type { LineSpan } from "./useLineSpan";

type Props = { st: LineStats; cur: Row; f: LineFilterState; s: LineSpan; dark: boolean; onCopy: () => void };

export default function LineFilters({ st, cur, f, s, dark, onCopy }: Props) {
  const { filter } = f;
  const { z, month, months, pickMonth, sinceVer } = s;
  const isMonth = /^\d{4}-\d{2}$/.test(month);
  const live = st.groups
    .filter((g) => g.live)
    .map((g) => g.name)
    .join(" ");
  // ชื่อปุ่มบอกว่าใช้ทำอะไร ไม่ใช้คำในโค้ด นับไม่ครบทุกส่วนต่อท้ายว่านับบางส่วน (BUGS ข้อ 205.4.1)
  const allOn = filter.groups.length === st.groups.length && filter.kinds.every(Boolean);
  // จอใหญ่ขึ้นว่า กรองส่วนที่นับ (BUGS ข้อ 723.5) · นับบางส่วนบอกด้วยจุดสีที่ปุ่ม ชื่อไม่ยาวขึ้น แถวไม่ตกบรรทัด (BUGS ข้อ 205.4.2)
  const filterLabel = (
    <span>
      <span className="lst-wide">กรอง</span>ส่วนที่นับ
    </span>
  );
  return (
    <div className="lst-filters">
      <div className="lst-frow">
        <LineFilterPop label={filterLabel} partial={!allOn}>
          <div className="lst-fhead small">ช่วงเวลา</div>
          {/* ปุ่มช่วงเวลากับดรอปดาวน์เดือนแถวเดียวกัน (BUGS ข้อ 232.2) */}
          <div className="lst-trow">
            <Seg
              label="ช่วงเวลา"
              small
              value={isMonth ? "" : month}
              onChange={pickMonth}
              options={[
                { value: "all", label: "ทั้งหมด" },
                { value: "today", label: "วันนี้" },
                { value: "7d", label: "7 วัน" },
                { value: "30d", label: "30 วัน" },
                {
                  value: "since",
                  label: "รุ่นล่าสุด",
                  aria: sinceVer ? `ตั้งแต่รุ่นล่าสุด ${thDate(sinceVer)}` : undefined,
                },
              ]}
            />
            <span className="lst-month" data-lines-month>
              <Dropdown
                label="เดือน"
                value={isMonth ? month : "all"}
                onChange={pickMonth}
                options={[{ value: "all", label: "ทุกเดือน" }, ...months]}
              />
            </span>
          </div>
          {/* ปุ่มชุดกลุ่มย้ายเข้าแผง คอลัมน์ขวาจะเหลือสองบรรทัดพอดีการ์ด (BUGS ข้อ 205.3) */}
          <div className="lst-fhead small">
            ชุดกลุ่ม{" "}
            <InfoTip
              title="ชุดกลุ่ม"
              tip={fillTip(tip("SetLines.inline"), {
                count: st.groups.length,
                live: st.groups
                  .filter((g) => g.live)
                  .map((g) => g.name)
                  .join(" "),
                off: st.groups
                  .filter((g) => !g.live)
                  .map((g) => g.name)
                  .join(" "),
              })}
            />
          </div>
          <Seg<Preset>
            label="เลือกกลุ่มที่นับ"
            small
            value={f.preset}
            onChange={f.setPreset}
            options={[
              { value: "all", label: "ทั้งหมด" },
              { value: "live", label: "ใช้งานจริง", aria: `ใช้งานจริง ${live}` },
              { value: "dev", label: "งานเบื้องหลัง" },
              { value: "custom", label: "เลือกเอง", off: "ติ๊กกลุ่มข้างล่างเองแล้วปุ่มนี้ติดเอง" },
            ]}
          />
          <div className="lst-fhead small">
            กลุ่มที่นับ
            <span className="lst-fbtns">
              <SelectAllBtn
                onClick={() => f.setPreset("all")}
                disabled={filter.groups.length === st.groups.length}
                title={filter.groups.length === st.groups.length ? "เลือกครบทุกกลุ่มแล้ว" : "ติ๊กทุกกลุ่ม"}
                data-lines-selall
              />
              <ClearAllBtn
                kind="text"
                onClick={f.clearGroups}
                disabled={!filter.groups.length}
                title={filter.groups.length ? "เอาติ๊กออกทุกกลุ่ม แล้วเลือกใหม่ทีละกลุ่ม" : "ยังไม่ได้เลือกกลุ่ม"}
                data-lines-clear
              />
            </span>
          </div>
          <div className="lst-chips" role="group" aria-label="กลุ่มที่นับ">
            {st.groups.map((g) => {
              const on = filter.groups.includes(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  className={"lst-chip" + (on ? " on" : "")}
                  aria-pressed={on}
                  onClick={() => f.toggleGroup(g.id as GroupId)}
                  data-lines-group={g.id}
                  title={on && filter.groups.length === 1 ? "ต้องเลือกอย่างน้อยหนึ่งกลุ่ม" : undefined}
                >
                  <i style={{ background: groupColor(g.id, dark) }} />
                  {g.name}
                  <em>{fmt(cntOf(cur.n[g.id], { ...filter, groups: [g.id] }))}</em>
                </button>
              );
            })}
          </div>
          <div className="lst-fhead small">
            ชนิดบรรทัด <InfoTip title="ชนิดบรรทัด" tip={KINDS_TIP} />
          </div>
          <div className="lst-chips" role="group" aria-label="ชนิดบรรทัดที่นับ">
            {([0, 1, 2] as const).map((k) => {
              const on = filter.kinds[k];
              return (
                <button
                  key={k}
                  type="button"
                  className={"lst-chip" + (on ? " on" : "")}
                  aria-pressed={on}
                  onClick={() => f.toggleKind(k)}
                  data-lines-kind={k}
                  title={on && filter.kinds.filter(Boolean).length === 1 ? "ต้องเลือกอย่างน้อยหนึ่งชนิด" : undefined}
                >
                  <i style={{ background: kindColor(k, dark) }} />
                  {KIND_NAMES[k]}
                </button>
              );
            })}
          </div>
        </LineFilterPop>
        <span className="lst-fpair">
          <span className="lst-flab small">
            ซ้อนตาม <InfoTip title="กราฟซ้อนตามอะไร" tip={STACK_TIP} />
          </span>
          <Seg
            label="กราฟซ้อนตาม"
            small
            value={f.stack}
            onChange={f.setStack}
            options={[
              {
                value: "group",
                label: (
                  <span className="lst-ic">
                    <IcLayers size={14} />
                    กลุ่ม
                  </span>
                ),
              },
              {
                value: "kind",
                label: (
                  <span className="lst-ic">
                    <IcLines size={14} />
                    ชนิดบรรทัด
                  </span>
                ),
              },
            ]}
          />
        </span>
        <LineZoomBar z={z} where="row" />
        {/* ปุ่มคัดลอกขวาสุดของแถวตัวกรอง ชื่อสั้น คำอธิบายเต็มอยู่ตอนชี้ (BUGS ข้อ 206.2) */}
        <button
          type="button"
          className="btn btn-ghost btn-sm lst-copy"
          onClick={onCopy}
          title="เปิดข้อความสรุป ยอดรวม แยกกลุ่ม แยกชนิดบรรทัด ทุกรุ่น และจำนวน commit เลือกส่วนที่ใส่ได้ แล้วคัดลอกไปวางในแชทหรือโน้ต"
          data-lines-copy
        >
          <IcCopy size={15} />
          คัดลอกสรุป
        </button>
      </div>
    </div>
  );
}
