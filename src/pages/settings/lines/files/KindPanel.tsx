/* รายการชนิดไฟล์ใต้กราฟ บอกตัวเลขครบทุกค่า และกดเอาออกจากกราฟได้ (BUGS ข้อ 1178)
   ชี้แถวแล้วกราฟเน้นชนิดนั้น กดแถวแล้วเอาออกหรือใส่กลับ · พื้นจางหลังแถวยาวตามสัดส่วน
   ปุ่ม ⓘ บอกว่าไฟล์ชนิดนั้นคืออะไร ใช้กับอะไร และในโปรแกรมนี้ทำหน้าที่อะไร (พี่กันสั่ง "โดยเฉพาะชนิดนามสกุลต้องบอกได้ว่ามันคืออะไร ใช้กับอะไร ทำงานเกี่ยวกับอะไร") */
import ClearAllBtn, { SelectAllBtn } from "../../../../components/ClearAllBtn";
import InfoTip from "../../../../components/InfoTip";
import { tip } from "../../../../lib/tips";
import { delta, fmt, signed } from "../lineCalc";
import { fmtMetric, fmtSize, type KindRow, type Metric } from "./fileCalc";
import { EXT_TIPS, type View } from "./fileKinds";
import type { FileFilterState } from "./useFileFilter";
import Swatch from "../Swatch";

type Props = {
  ff: FileFilterState;
  list: KindRow[];
  /** อยู่ในแผงที่ลอยเหนือกราฟ ไม่ใช่ตัวที่วางใต้กราฟ */ float?: boolean;
  /** ชี้แถวไหนอยู่ ส่งชื่อชิ้นในกราฟ */ onFocus: (chart: string | null) => void;
};
const HEAD: Record<View, string> = { role: "หน้าที่", lang: "ภาษา", ext: "นามสกุล" };

function kindTip(view: View, id: string) {
  if (view === "role") return tip(`files.role.${id}`);
  if (view === "lang") return tip(`files.lang.${id}`);
  return tip(`files.ext.${EXT_TIPS.includes(id) ? id : "unknown"}`);
}

const weight = (r: KindRow, m: Metric) => (m === "size" ? r.now[1] : m === "ratio" ? (r.ratio ?? -1) : r.now[0]);

export default function KindPanel({ ff, list, float, onFocus }: Props) {
  const { f } = ff,
    off = f.off[f.view];
  const rows = [...list].sort(
    (a, b) => Number(b.plotted) - Number(a.plotted) || weight(b, f.metric) - weight(a, f.metric),
  );
  const shown = rows.filter((r) => r.plotted && !off.includes(r.id));
  // บรรทัดต่อไฟล์บวกกันไม่ได้ พื้นจางเทียบกับตัวที่มากที่สุดแทนสัดส่วนของยอดรวม
  const full =
    f.metric === "ratio"
      ? Math.max(1, ...shown.map((r) => r.ratio ?? 0))
      : shown.reduce((t, r) => t + weight(r, f.metric), 0) || 1;
  return (
    <div className={"fst-panel" + (float ? " float" : "")} data-files-kinds={f.view} onMouseLeave={() => onFocus(null)}>
      <div className="fst-phead">
        <b>{HEAD[f.view]}</b>
        <SelectAllBtn
          onClick={ff.showAll}
          disabled={!off.length}
          title={off.length ? "ใส่กลับทุกชนิด" : "เลือกครบทุกชนิดแล้ว"}
          data-lines-selall
        />
        <ClearAllBtn
          kind="text"
          onClick={() => ff.hide(rows.map((r) => r.id))}
          disabled={!shown.length}
          title={shown.length ? "เอาออกทุกชนิด แล้วเลือกใหม่ทีละชนิด" : "ยังไม่ได้เลือกชนิด"}
          data-lines-clear
        />
      </div>
      <div className="fst-prow fst-pcols small" data-peek={float ? undefined : ""}>
        <span>ชนิด</span>
        <span className={f.metric === "files" ? "on" : ""}>ไฟล์</span>
        <span className={f.metric === "size" ? "on" : ""}>ขนาด</span>
        <span className={f.metric === "ratio" ? "on" : ""}>บรรทัด/ไฟล์</span>
        <span>เพิ่มขึ้น</span>
      </div>
      <div className="fst-plist">
        {rows.map((r) => {
          const on = r.plotted && !off.includes(r.id),
            grow = r.now[0] - r.was[0];
          return (
            <div
              key={r.id}
              className={"fst-prow" + (on ? "" : " off")}
              onMouseEnter={() => onFocus(on ? r.chart : null)}
              data-files-kind={r.id}
            >
              {on && (
                <i
                  className="fst-fill"
                  style={{ width: `${(Math.max(0, weight(r, f.metric)) / full) * 100}%`, background: r.color }}
                />
              )}
              <span className="fst-name">
                <Swatch color={r.color} />
                <span className="fst-kname">{r.name}</span>
                <InfoTip title={r.name} tip={kindTip(f.view, r.id)} noAbbr />
              </span>
              <span className={f.metric === "files" ? "on" : ""}>{fmt(r.now[0])}</span>
              <span className={f.metric === "size" ? "on" : ""}>{fmtSize(r.now[1])}</span>
              <span className={f.metric === "ratio" ? "on" : ""}>{fmtMetric(r.ratio, "ratio")}</span>
              <span className={delta(grow)}>{signed(grow)}</span>
              <button
                type="button"
                className="lst-pick"
                aria-pressed={on}
                aria-label={`${on ? "เอา" : "ใส่"} ${r.name} ${on ? "ออกจาก" : "กลับใน"}กราฟ`}
                disabled={!r.plotted}
                title={!r.plotted ? "ไม่ใช่โค้ด จึงไม่อยู่ในกราฟบรรทัดต่อไฟล์" : on ? "กดเพื่อเอาออกจากกราฟ" : "กดเพื่อใส่กลับในกราฟ"}
                onClick={() => ff.toggle([r.id])}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
