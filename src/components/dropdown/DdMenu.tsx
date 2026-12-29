/* รายการที่กางของดรอปดาวน์ ช่องค้น หัวกลุ่ม ตัวเลือก · แยกจาก Dropdown.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import { Check as LuCheck } from "lucide-react";
import type { CSSProperties } from "react";
import { dropStyle, sideStyle } from "../../lib/popupFit";
import { IcSearch, Swap } from "../icons";
// ช่องพิมพ์ไทยแบบวาดตัวหนังสือแยกชั้น สระบนสระล่างไม่โดนตัด (BUGS ข้อ 495.1)
import ThaiInput from "../ThaiInput";
import type { DdOption, DdProps } from "./types";
import type { DdState } from "./useDropdown";

type Part<T extends string> = { p: DdProps<T>; dd: DdState<T> };

/** วางตรงไหน กว้างเท่าไหร่ */
function menuStyle<T extends string>(p: DdProps<T>, { fixedPos, place: free, side }: DdState<T>): CSSProperties {
  const place = p.cap ? { ...free, max: Math.min(free.max, NAMES_TALL) } : free;
  return p.portal && fixedPos
    ? {
        position: "fixed",
        left: fixedPos.left,
        minWidth: fixedPos.width,
        maxWidth: window.innerWidth - fixedPos.left - 8,
        zIndex: "var(--z-pop)" as unknown as number,
        maxHeight: place.max,
        ...(place.up ? { bottom: window.innerHeight - fixedPos.top + 6 } : { top: fixedPos.bottom + 6 }),
      }
    : // แบบยืดเต็มช่อง รายการกว้างเท่าช่องพอดี ขอบซ้ายขวาตรงช่อง (พี่กันทัก "มันไม่เท่ากัน" สองรอบ · เดิมกว้างตามช่องค้นหาแล้วยึดขอบขวา ยื่นไม่ตรงช่อง)
      p.stretch || p.fit
      ? {
          position: "absolute",
          left: 0,
          right: 0,
          zIndex: "var(--z-menu)" as unknown as number,
          ...dropStyle(place),
        }
      : {
          position: "absolute",
          ...sideStyle(side, "right"),
          minWidth: "100%",
          // กว้างตายตัวคู่กับปุ่ม ชื่อกำลังเลื่อนหรือพิมพ์ค้นอยู่กล่องไม่หดขยาย
          width: p.cap && Math.max(p.cap, NAMES_WIDE),
          zIndex: "var(--z-menu)" as unknown as number,
          ...dropStyle(place),
        };
}

/** รายชื่อยาวหลายร้อยแถวสูงแค่นี้พอ เห็นราวสิบชื่อแล้วเลื่อนหรือพิมพ์ค้น เดิมกางเต็มจอ (BUGS ข้อ 1402) */
const NAMES_TALL = 440,
  NAMES_WIDE = 300;

export default function DdMenu<T extends string>({ p, dd }: Part<T>) {
  const { panel, searchRef, qy, search, onKey, list } = dd;
  return (
    <div ref={panel} className="menu pop-in" role="listbox" aria-label={p.label} style={menuStyle(p, dd)}>
      {p.search && (
        <div className="ddsearch" onMouseDown={(e) => e.stopPropagation()}>
          <IcSearch size={14} />
          <ThaiInput
            inputRef={searchRef}
            className="ddq"
            fontSize={13}
            value={qy}
            onChange={search}
            onKeyDown={onKey}
            placeholder={p.hint ?? "พิมพ์ค้น"}
            label={"ค้นใน" + p.label}
            inputProps={{ "data-ddsearch": "" }}
          />
        </div>
      )}
      {p.tools && (
        <div
          className="ddtools"
          onMouseDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
        >
          {p.tools}
        </div>
      )}
      {p.search && !list.length && <div className="ddempty">ไม่เจอตัวเลือกที่ตรงกับ “{qy}”</div>}
      {list.map((o, i) => (
        <DdRow key={o.value} p={p} dd={dd} o={o} i={i} />
      ))}
    </div>
  );
}

/** ตัวเลือกหนึ่งแถว หัวกลุ่มขึ้นก่อนแถวแรกของกลุ่ม */
function DdRow<T extends string>({ p, dd, o, i }: Part<T> & { o: DdOption<T>; i: number }) {
  const { list, hi, setHi, pick } = dd;
  return (
    <div style={{ display: "contents" }}>
      {o.group && o.group !== list[i - 1]?.group && (
        <div className="ddgroup" role="presentation">
          {o.group}
        </div>
      )}
      {o.sub && (o.sub !== list[i - 1]?.sub || o.group !== list[i - 1]?.group) && (
        <div className="ddsub" role="presentation">
          {o.sub}
        </div>
      )}
      <div
        role="option"
        aria-selected={o.value === p.value}
        aria-disabled={o.off ? true : undefined}
        title={o.off || o.hint}
        // กล่องชื่อเต็มวาดในหน้า title ของ Windows ทำให้ชื่อที่กำลังเลื่อนค้าง (BUGS ข้อ 257.6)
        data-htitle={!o.off && !o.hint && o.label.length > 40 ? o.label : undefined}
        className={"opt" + (o.value === p.value ? " on" : "") + (i === hi ? " hi" : "") + (o.off ? " off" : "")}
        onMouseEnter={() => setHi(i)}
        onMouseLeave={() => setHi(-1)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => pick(o.value)}
      >
        {o.icon && <span className="opt-i">{o.icon}</span>}
        {o.lead && <span className="mm-tag mm-lead">{o.lead}</span>}
        <span className="opt-t">{o.label}</span>
        {o.note && <span className="note">{o.note}</span>}
        {o.value === p.value && (
          <Swap
            L={LuCheck}
            c={
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                aria-hidden="true"
              >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            }
          />
        )}
      </div>
    </div>
  );
}
