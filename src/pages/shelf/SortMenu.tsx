/* ปุ่มเรียงและกรองดาวของชั้นวาง รวมทุกดาวกับเรียงตามเป็นปุ่มเดียวบนแถบชื่อโปรแกรม (BUGS ข้อ 178.4 พี่กันสั่ง "รวมปุ่ม ทุกดาว กับเรียง เอาไว้อันเดียวกันเพราะมันคือการเรียง
   เเต่พอดรอปดาวน์เเล้วมันจะกดเลือกย่อยได้เหมือนตามรูป") กดแล้วกางเมนู ข้อเรียงตามกับกรองดาว ชี้แล้วกางเมนูย่อยด้านข้าง เครื่องหมายถูกตรงที่เลือกอยู่
   ใช้ตัวเมนูกลาง CtxMenu ตัวเดียวกับเมนูคลิกขวา (เมนูย่อย ลูกศร Esc กดข้างนอกปิด) */
import { Swap } from "../../components/icons";
import { ChevronDown as LuChevronDown } from "lucide-react";
import { useRef, useState } from "react";
import CtxMenu from "../../components/CtxMenu";
import { SORTS, STAR_FILTERS, type StarFilter } from "./common";
import { L } from "../../lib/ctxLabels";

/** extra ตัวเรียงเพิ่มของหน้านั้น ต่อท้ายรายการเดิม เช่น วันออกของคลังหนังผู้ใหญ่ (BUGS ข้อ 471.6) */
export default function SortMenu({
  sort,
  onSort,
  star,
  onStar,
  showStar,
  extra,
}: {
  sort: string;
  onSort: (v: string) => void;
  star: StarFilter;
  onStar: (v: StarFilter) => void;
  showStar: boolean;
  extra?: { value: string; label: string }[];
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<{ x: number; y: number; w: number } | null>(null);
  /** เวลาที่เมนูปิดเพราะกดข้างนอก กดปุ่มเดิมเพื่อปิดแล้วเมนูไม่เปิดกลับมา */
  const closedAt = useRef(0);
  const sorts = extra ? [...SORTS, ...extra] : SORTS;
  // ค่าเรียงจำร่วมกันทั้งสองชั้นวาง เลือกวันออกไว้ในคลังหนังผู้ใหญ่แล้วมาชั้นวางปกติ ชั้นเรียงตามชื่อ ปุ่มจึงบอกตามชื่อให้ตรงกับที่เห็น
  const sortLabel = (sorts.find((o) => o.value === sort) ?? SORTS[0]).label;
  const starLabel = STAR_FILTERS.find((o) => o.value === star)?.label ?? "";
  const text =
    `เรียงตาม${sortLabel}` +
    (showStar && star !== "all" ? ` และ${/^[0-9]/.test(starLabel) ? " " : ""}${starLabel}` : "");
  // ปุ่มกว้างเท่าปุ่มขนาดปก กรองดาวอยู่แสดงเป็นป้ายสั้น ชี้แล้วขึ้นข้อความเต็ม (BUGS ข้อ 178.5)
  const badge =
    !showStar || star === "all"
      ? ""
      : star === "likes"
        ? "♥"
        : star === "none"
          ? "☆"
          : star === "5"
            ? "★5"
            : `★${star}+`;
  const open = () => {
    if (at || performance.now() - closedAt.current < 250) return;
    const r = btn.current!.getBoundingClientRect();
    setAt({ x: Math.round(r.left), y: Math.round(r.bottom + 4), w: Math.round(r.width) });
  };
  const close = () => {
    closedAt.current = performance.now();
    setAt(null);
  };
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={"dd shelfsort" + (at ? " open" : "")}
        aria-haspopup="menu"
        aria-expanded={!!at}
        onClick={open}
        title={text}
        data-shelfsort
      >
        <span className="shelfsort-t">เรียงตาม{sortLabel}</span>
        {badge && (
          <span className="ssbadge" data-ssbadge>
            {badge}
          </span>
        )}
        <Swap
          L={LuChevronDown}
          c={
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          }
        />
      </button>
      {at && (
        <CtxMenu
          menu="shelfSort"
          title="เรียงและกรอง"
          x={at.x}
          y={at.y}
          width={at.w}
          onClose={close}
          attrs={{ "data-shelfsortmenu": "1" }}
          groups={[
            [
              {
                id: "sort",
                label: L("sort"),
                sub: sorts.map((o) => ({
                  id: `sort:${o.value}`,
                  label: o.label,
                  on: o.value === sort || (o === SORTS[0] && !sorts.some((x) => x.value === sort)),
                  run: () => {
                    close();
                    onSort(o.value);
                  },
                })),
              },
              ...(showStar
                ? [
                    {
                      id: "star",
                      label: L("star"),
                      sub: STAR_FILTERS.map((o) => ({
                        id: `star:${o.value}`,
                        label: o.label,
                        on: o.value === star,
                        run: () => {
                          close();
                          onStar(o.value);
                        },
                      })),
                    },
                  ]
                : []),
            ],
          ]}
        />
      )}
    </>
  );
}
