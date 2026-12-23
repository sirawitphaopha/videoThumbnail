/* สองแถบบนของชั้นไฟล์ที่แปลง ยอดรวม ค้นหา เรียง กรอง และมุมมอง (BUGS ข้อ 1105)
   ใช้คอลัมน์เดียวกับแถบของชั้นวาง (.topbar) ของบนกับล่างจึงตรงแนวกัน */
import Dropdown from "../../../components/Dropdown";
import {
  IbFont,
  IbRows,
  IbTable,
  IcAdult,
  IcClock,
  IcCoverL,
  IcCoverM,
  IcCoverS,
  IcLayers,
  IcShelf,
  IcTall,
  IcWide,
} from "../../../components/icons";
import { IcCap, IcDrive, IcFilmRoll, IcNothing, IcWarn } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import SearchBox from "../../../components/SearchBox";
import { ENCODED_SORTS, type EncodedFilter, type EncodedSort } from "../../../lib/encode/shelf";
import type { ShelfLook } from "../../../lib/encode/shelfLook";
import { fmtSize } from "../../../lib/format";
import { tip } from "../../../lib/tips";
import type { MadeShelf } from "./useMadeShelf";

const SORT_MARK: Record<string, React.ReactNode> = {
  date: <IcClock size={14} />,
  name: <IbFont size={14} />,
  saved: <IcCap size={14} />,
  size: <IcDrive size={14} />,
};
const sortMark = (sort: EncodedSort) => SORT_MARK[sort.split("-")[0] ?? ""];
const SORTS = ENCODED_SORTS.map((s) => ({ ...s, icon: sortMark(s.value) }));

const filterMark = (f: EncodedFilter, adult: boolean) =>
  ({
    all: <IcLayers size={14} />,
    on: adult ? <IcAdult size={14} /> : <IcShelf size={14} />,
    off: <IcNothing size={14} />,
    lost: <IcWarn size={14} />,
  })[f];

export default function MadeBars({ sh }: { sh: MadeShelf }) {
  const { look, setLook, query, setQuery, filter, setFilter, counts, list, adult, known } = sh;
  const narrowed = known && (!!query.trim() || filter !== "all");
  return (
    <>
      <div className="topbar es-top">
        <Totals sh={sh} />
        <div className="es-search" data-es-search>
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder="ค้นหาชื่อเรื่อง"
            label="ค้นหาไฟล์ที่แปลง"
            swapLabel={sh.swapped ? sh.used : ""}
            width="100%"
          />
        </div>
        <div data-es-sort>
          <Dropdown
            stretch
            label="เรียงตาม"
            icon={sortMark(look.sort)}
            value={look.sort}
            options={SORTS}
            onChange={(sort) => setLook({ sort })}
          />
        </div>
      </div>
      <div className="topbar es-bar">
        <div className="es-narrow">
          <div data-es-filter>
            <Dropdown
              label="กรอง"
              icon={filterMark(filter, adult)}
              value={filter}
              options={counts.map((c) => ({
                value: c.value,
                label: known ? `${c.label} ${c.count}` : c.label,
                icon: filterMark(c.value, adult),
              }))}
              onChange={setFilter}
            />
          </div>
          {narrowed && (
            <span className="enc-iconed es-found" data-es-found>
              <IbRows size={14} />
              เจอ {list.length} จาก {sh.total} เรื่อง
            </span>
          )}
        </div>
        <Views look={look} setLook={setLook} />
      </div>
    </>
  );
}

function Totals({ sh }: { sh: MadeShelf }) {
  const { adult, known, total, saved } = sh;
  return (
    <div className="es-sum">
      <b className="enc-iconed">
        {adult ? <IcAdult size={16} /> : <IcFilmRoll size={16} />}
        ไฟล์ที่แปลง {adult ? "ผู้ใหญ่" : "ทั่วไป"}
      </b>
      {known && (
        <>
          <span data-es-total>{total} เรื่อง</span>
          <span className={saved < 0 ? "grew" : "saved"} data-es-saved>
            {saved < 0 ? `ใหญ่ขึ้นรวม ${fmtSize(-saved)}` : `ประหยัดไป ${fmtSize(saved)}`}
            <InfoTip title="ประหยัดไปเท่าไหร่" tip={tip("encode.shelf.saved")} />
          </span>
        </>
      )}
    </div>
  );
}

type Choice<T> = { value: T; label: string; icon: React.ReactNode };
const VIEWS: Choice<ShelfLook["view"]>[] = [
  { value: "grid", label: "ภาพปก", icon: <IcCoverM /> },
  { value: "table", label: "ตาราง", icon: <IbTable size={15} /> },
];
const SIZES: Choice<ShelfLook["size"]>[] = [
  { value: "s", label: "เล็ก", icon: <IcCoverS /> },
  { value: "m", label: "กลาง", icon: <IcCoverM /> },
  { value: "l", label: "ใหญ่", icon: <IcCoverL /> },
];
const ORIENTS: Choice<ShelfLook["orient"]>[] = [
  { value: "tall", label: "ปกตั้ง", icon: <IcTall /> },
  { value: "wide", label: "ปกนอน", icon: <IcWide /> },
];

/** ปุ่มเลือกหนึ่งในหลายอย่าง แต่ละปุ่มมีป้ายของตัวเองให้ตัวตรวจหา */
function PickOne<T extends string>({
  mark,
  label,
  value,
  choices,
  onPick,
}: {
  mark: `data-es-${string}`;
  label: string;
  value: T;
  choices: Choice<T>[];
  onPick: (v: T) => void;
}) {
  return (
    <div className="seg sm" role="group" aria-label={label}>
      {choices.map((c) => (
        <button
          key={c.value}
          type="button"
          className={value === c.value ? "on" : ""}
          aria-pressed={value === c.value}
          onClick={() => onPick(c.value)}
          {...{ [mark]: c.value }}
        >
          {c.icon}
          {c.label}
        </button>
      ))}
    </div>
  );
}
const Views = ({ look, setLook }: Pick<MadeShelf, "look" | "setLook">) => (
  <>
    <PickOne mark="data-es-view" label="มุมมอง" value={look.view} choices={VIEWS} onPick={(view) => setLook({ view })} />
    <PickOne
      mark="data-es-size"
      label="ขนาดปก"
      value={look.size}
      choices={SIZES}
      onPick={(size) => setLook({ size })}
    />
    <PickOne
      mark="data-es-orient"
      label="ดูปก"
      value={look.orient}
      choices={ORIENTS}
      onPick={(orient) => setLook({ orient })}
    />
  </>
);
