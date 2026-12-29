/* ปุ่มเพิ่มเติมบนแถบกรองคลังหนังผู้ใหญ่ รวมตัวกรองที่ใช้ไม่บ่อยกับงานทั้งคลังไว้ที่เดียว (BUGS ข้อ 1404)
   บนแถบเหลือเฉพาะที่ใช้บ่อย · ตัวกรองข้างในใช้อยู่กี่ช่อง มีเลขบนปุ่ม ไม่ลืมว่ากรองค้าง */
import { Bookmark } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import Dropdown from "../../components/Dropdown";
import { IcCalendar, IcChevronDown, IcFilter, IcInfo, IcLayers, IcLike, LIKE_PINK } from "../../components/icons";
import { favPeople } from "../../lib/actressAlias";
import { useClickOutside, useEscClose } from "../../lib/popup";
import { dropStyle, sideStyle, useDropPlacement, useSideFit } from "../../lib/popupFit";
import { setByDay, useByDay } from "../../lib/shelfDays";
import { NAME_W, type JavBarProps, type JavFilter } from "./JavFilterBar";
import type { useJavFilterOpts } from "./useJavFilterOpts";

const stOpts: { value: JavFilter["state"]; label: string }[] = [
  { value: "all", label: "ข้อมูลทั้งหมด" },
  { value: "has", label: "มีข้อมูลแล้ว" },
  { value: "none", label: "ยังไม่มีข้อมูล" },
  { value: "sample", label: "ตัวอย่างหนัง" },
];

/** acts ปุ่มงานทั้งคลัง จอใหญ่อยู่แถบบนแล้วไม่ส่งมา · onAct กดงานแล้วแผงปิด */
export default function JavMore({
  p,
  favs,
  opts,
  sortTools,
  acts,
}: {
  p: JavBarProps;
  /** นักแสดงที่กดหัวใจไว้ */
  favs: string[];
  opts: ReturnType<typeof useJavFilterOpts>;
  sortTools: ReactNode;
  acts?: ReactNode;
}) {
  const { lblOpts, serOpts, yearOpts } = opts,
    byDay = useByDay(),
    [open, setOpen] = useState(false),
    wrap = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLDivElement>(null),
    place = useDropPlacement(open, wrap, panel),
    side = useSideFit(open, wrap, panel, "right");
  useEscClose(open, () => setOpen(false));
  useClickOutside(open, wrap, () => setOpen(false));
  const { filter: f } = p,
    used = [f.label, f.series, f.year, f.state !== "all", f.favOnly].filter(Boolean).length;
  return (
    <div ref={wrap} className="jav-more">
      <button
        type="button"
        className={"dd pf-btn" + (used ? " on" : "")}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={acts ? "ตัวกรองอื่นกับงานทั้งคลัง" : "ตัวกรองอื่นกับการแบ่งตามวันขาย"}
        onClick={() => setOpen(!open)}
        data-jav-more
      >
        <IcFilter size={15} />
        <span>เพิ่มเติม{used ? ` (${used})` : ""}</span>
        <IcChevronDown />
      </button>
      {open && (
        <div
          ref={panel}
          className="menu pop-in jav-more-box"
          role="dialog"
          aria-label="ตัวกรองและงานเพิ่มเติม"
          // รายการของช่องกรองกางเลยขอบแผงได้ · ลอยไปวางนอกแผงไม่ได้ กดเลือกแล้วนับว่ากดข้างนอก แผงปิดก่อนได้เลือก (BUGS ข้อ 1404.3)
          style={{ ...sideStyle(side, "right"), ...dropStyle(place), maxHeight: "none", overflow: "visible" }}
        >
          <div className="setrow">
            <div className="lbl">ป้าย</div>
            <Dropdown
              label="กรองป้าย"
              icon={<Bookmark size={15} />}
              search
              cap={NAME_W}
              fit
              hint="ค้นชื่อป้าย (Label)"
              tools={sortTools}
              value={p.filter.label}
              onChange={(v) => p.onChange({ ...p.filter, label: v })}
              options={lblOpts}
            />
          </div>
          <div className="setrow">
            <div className="lbl">ซีรีส์</div>
            <Dropdown
              label="กรองซีรีส์"
              icon={<IcLayers size={15} />}
              search
              cap={NAME_W}
              fit
              hint="ค้นชื่อซีรีส์"
              tools={sortTools}
              value={p.filter.series}
              onChange={(v) => p.onChange({ ...p.filter, series: v })}
              options={serOpts}
            />
          </div>
          <div className="setrow">
            <div className="lbl">ปีที่วางขาย</div>
            <Dropdown
              label="กรองปี"
              icon={<IcCalendar size={15} />}
              stretch
              value={p.filter.year}
              onChange={(v) => p.onChange({ ...p.filter, year: v })}
              options={yearOpts}
            />
          </div>
          <div className="setrow">
            <div className="lbl">สถานะข้อมูล</div>
            <Dropdown
              label="สถานะข้อมูล"
              icon={<IcInfo size={15} />}
              stretch
              value={p.filter.state}
              onChange={(v) => p.onChange({ ...p.filter, state: v })}
              options={stOpts}
            />
          </div>
          <div className="jav-more-acts">
            <button
              type="button"
              className={p.filter.favOnly ? "btn btn-main btn-sm" : "btn btn-ghost btn-sm"}
              aria-pressed={p.filter.favOnly}
              title="แสดงเฉพาะเรื่องที่มีนักแสดงที่กดหัวใจไว้"
              onClick={() => p.onChange({ ...p.filter, favOnly: !p.filter.favOnly })}
            >
              <IcLike
                size={14}
                fill={p.filter.favOnly || favs.length > 0}
                stroke={p.filter.favOnly ? "#fff" : LIKE_PINK}
              />
              นักแสดงที่ชอบ{favs.length > 0 ? ` (${favPeople(favs)})` : ""}
            </button>
            {/* แบ่งคลังเป็นช่วงตามวันวางขาย ค่าเดียวกับสวิตช์ในหน้าตั้งค่า (BUGS ข้อ 1024) */}
            <button
              type="button"
              className={"btn btn-sm " + (!p.grid ? "btn-wait" : byDay ? "btn-main" : "btn-ghost")}
              aria-pressed={byDay}
              aria-disabled={!p.grid || undefined}
              title={
                !p.grid ? "ใช้ได้ในมุมมองภาพปก" : byDay ? "กดเพื่อเลิกแบ่งตามวัน กลับไปเรียงต่อกันทั้งคลัง" : "แบ่งคลังเป็นช่วงตามวันวางขาย"
              }
              onClick={() => {
                if (p.grid) setByDay(!byDay);
              }}
              data-jav-byday
            >
              <IcCalendar size={14} />
              แยกตามวันขาย
            </button>
          </div>
          {acts && (
            <div className="jav-more-acts" onClick={() => setOpen(false)}>
              {acts}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
