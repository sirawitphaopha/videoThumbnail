/* แถบที่สองของชั้นวาง กรองที่มาของปก มุมมอง ขนาดปก ปกตั้งปกนอน การแสดงผล อ่านโฟลเดอร์ใหม่ · แยกจาก ShelfPage.tsx ตอนจัดบรรทัด (BUGS ข้อ 873)
   อยู่นอกกล่องเลื่อน ใช้คอลัมน์เดียวกับแถบบน ปุ่มภาพปกกว้างเท่าแถบค้นหา ตรงแนวกันเสมอ แม้แผงขวาเปิดอยู่ (พี่กันสั่ง 8 พ.ย. 2569) */
import {
  LayoutGrid as LuLayoutGrid,
  LayoutList as LuLayoutList,
  LibraryBig as LuLibraryBig,
  RefreshCw as LuRefreshCw,
} from "lucide-react";
import Dropdown from "../../components/Dropdown";
import { IcCoverL, IcCoverM, IcCoverS, IcLink, IcTall, IcWide, Swap } from "../../components/icons";
import { useRef, type ReactNode } from "react";
import { Seg } from "../../components/ui";
import type { JavView, Settings } from "../../lib/api";
import type { CoverFilter } from "./common";
import DisplayMenu, { type OnlyPics } from "./DisplayMenu";
import { useFolderEdge } from "./useFolderEdge";
import { useWide } from "./useWide";

const RefreshIcon = () => (
  <Swap
    L={LuRefreshCw}
    c={
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        aria-hidden="true"
      >
        <path d="M4 4v6h6M20 20v-6h-6" />
        <path d="M20 10a8 8 0 00-14-4L4 10M4 14a8 8 0 0014 4l2-4" />
      </svg>
    }
  />
);
const GridIcon = () => (
  <Swap
    L={LuLayoutGrid}
    c={
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        aria-hidden="true"
      >
        <rect x="4" y="4" width="6" height="7" rx="1" />
        <rect x="14" y="4" width="6" height="7" rx="1" />
        <rect x="4" y="14" width="6" height="7" rx="1" />
        <rect x="14" y="14" width="6" height="7" rx="1" />
      </svg>
    }
  />
);
const ListIcon = () => (
  <Swap
    L={LuLayoutList}
    c={
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        aria-hidden="true"
      >
        <path d="M9 6h11M9 12h11M9 18h11" />
        <rect x="3.5" y="4.5" width="3" height="3" rx=".6" />
        <rect x="3.5" y="10.5" width="3" height="3" rx=".6" />
        <rect x="3.5" y="16.5" width="3" height="3" rx=".6" />
      </svg>
    }
  />
);

const FILTERS: [CoverFilter, string][] = [
  ["all", "ทั้งหมด"],
  ["file", "ปกในไฟล์"],
  ["linked", "ปกจับคู่"],
  ["none", "ยังไม่มีปก"],
];

export default function ShelfHead({
  adult,
  view,
  onView,
  size,
  orient,
  onSet,
  filter,
  onFilter,
  counts,
  scanning,
  onScan,
  filters,
  only,
  looks,
}: {
  /** คลังหนังผู้ใหญ่มีมุมมองสันกล่องเพิ่ม */
  adult: boolean;
  view: JavView;
  onView: (v: JavView) => void;
  size: "s" | "m" | "l";
  orient: "tall" | "wide";
  onSet: (patch: Partial<Settings>) => void;
  filter: CoverFilter;
  onFilter: (v: CoverFilter) => void;
  /** จำนวนเรื่องของแต่ละที่มา · ชั้นว่างไม่ขึ้นปุ่มกรอง */
  counts: Record<CoverFilter, number> | null;
  scanning: boolean;
  onScan: () => void;
  /** แถบกรองของคลังหนังผู้ใหญ่ มาอยู่แถวนี้เมื่อจอใหญ่ หน้าตาไม่มีกรอบเหมือนปุ่มอื่นในแถว (BUGS ข้อ 1409 1409.1) */
  filters?: ReactNode;
  /** ดูแค่รูป เฉพาะคลังหนังผู้ใหญ่ */
  only?: OnlyPics;
  /** ปุ่มหน้าตาชั้นของมุมมองสันกล่อง จอใหญ่อยู่แทนปุ่มปกตั้งปกนอนซึ่งใช้กับสันกล่องไม่ได้ (BUGS ข้อ 1411) */
  looks?: ReactNode;
}) {
  const tabs = useRef<HTMLDivElement>(null);
  useFolderEdge(tabs, useWide() && !!counts);
  return (
    <div className={"topbar shelfhead solo" + (adult ? " three" : "") + (filters ? " merged" : "")}>
      <div className="shelfhead-main">
        {counts ? (
          // แคบจนตัวหนังสือชนกัน (ปลดล็อกแล้วย่อหน้าต่างเล็กกว่า 1,280) เปลี่ยนเป็นดรอปดาวน์ ทั้งสองแบบอยู่ในกล่องเดียว สลับด้วย @container (BUGS ข้อ 1067)
          <div className="shelffilterbox">
            <div
              ref={tabs}
              className="seg sm shelffilter"
              role="tablist"
              aria-label="กรองตามที่มาของปก"
              data-shelf-filter
            >
              {FILTERS.map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={filter === v}
                  className={filter === v ? "on" : ""}
                  data-shelf-tab={v}
                  onClick={() => onFilter(v)}
                >
                  {v === "linked" && <IcLink size={13} />}
                  {label} <b className="cnt">{counts[v]}</b>
                </button>
              ))}
            </div>
            <div className="shelffilter-dd" data-shelf-filter-dd>
              <Dropdown
                label="กรองตามที่มาของปก"
                value={filter}
                onChange={onFilter}
                options={FILTERS.map(([value, label]) => ({ value, label: `${label} ${counts[value]}` }))}
              />
            </div>
          </div>
        ) : (
          !filters && <div />
        )}
        {filters}
      </div>
      <Seg<JavView>
        small
        label="มุมมอง"
        value={view}
        onChange={onView}
        options={[
          {
            value: "grid",
            label: (
              <>
                <GridIcon />
                ภาพปก
              </>
            ),
          },
          ...(adult
            ? [
                {
                  value: "spine" as const,
                  label: (
                    <>
                      <LuLibraryBig size={15} strokeWidth={2.2} aria-hidden />
                      สันกล่อง
                    </>
                  ),
                },
              ]
            : []),
          {
            value: "table",
            label: (
              <>
                <ListIcon />
                ตาราง
              </>
            ),
          },
        ]}
      />
      <Seg
        small
        label="ขนาดปก"
        value={size}
        onChange={(v) => onSet({ coverSize: v })}
        options={[
          {
            value: "s",
            label: (
              <>
                <IcCoverS />
                เล็ก
              </>
            ),
          },
          {
            value: "m",
            label: (
              <>
                <IcCoverM />
                กลาง
              </>
            ),
          },
          {
            value: "l",
            label: (
              <>
                <IcCoverL />
                ใหญ่
              </>
            ),
          },
        ]}
      />
      <div className="tborient">
        {looks ?? (
          <Seg
            small
            label="ดูปก"
            disabledReason={view === "spine" ? "ใช้ได้ตอนดูแบบภาพปกหรือตาราง" : undefined}
            value={orient}
            onChange={(v) => onSet({ coverOrient: v })}
            options={[
              {
                value: "tall",
                label: (
                  <>
                    <IcTall />
                    ปกตั้ง
                  </>
                ),
              },
              {
                value: "wide",
                label: (
                  <>
                    <IcWide />
                    ปกนอน
                  </>
                ),
              },
            ]}
          />
        )}
        <DisplayMenu spine={view === "spine"} only={only} />
        {/* อ่านโฟลเดอร์ใหม่อยู่ข้างปุ่มการแสดงผล ท้ายแถวล่าง (BUGS ข้อ 178.16 "เอาไปไว้ปุ่มตั้งค่า") */}
        {scanning ? (
          <button
            type="button"
            className="btn btn-ghost btn-icon shelf-reload"
            aria-disabled="true"
            aria-label="กำลังอ่านโฟลเดอร์"
            title="กำลังอ่านโฟลเดอร์อยู่ รอให้เสร็จก่อน"
            data-shelf-reload
          >
            <span className="spinner" />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-ghost btn-icon shelf-reload"
            onClick={onScan}
            aria-label="อ่านโฟลเดอร์ใหม่"
            title="อ่านโฟลเดอร์ใหม่"
            data-shelf-reload
          >
            <RefreshIcon />
          </button>
        )}
      </div>
    </div>
  );
}
