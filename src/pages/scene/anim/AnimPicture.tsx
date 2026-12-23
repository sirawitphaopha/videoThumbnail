/* ตัดขอบ ปรับสี ฝังซับ และตัวกรองอื่น เปิดหน้าต่างปรับภาพของหน้า encode ตรงหมวดที่กด (BUGS ข้อ 1113 1074) */
import { useState } from "react";
import { useToast } from "../../../components/Toasts";
import { IbCrop, IbUndo, IcPalette, IcSubtitle } from "../../../components/icons";
import { IcAdjust, IcGray } from "../../../components/icons/encode";
import { adjusted, draftOf, tabOn, type PicTab } from "../../../lib/encode/filters";
import { FILTERS_OFF, filtersOf } from "../../../lib/encode/filtersOff";
import { firstLook } from "../../../lib/scene/animSpec";
import PictureDialog from "../../encode/picture/PictureDialog";
import { hostActs } from "../make/hostActs";
import { AnFlag } from "./AnFld";
import { pictureHost } from "./pictureHost";
import type { AnimPg } from "./useAnim";

const DOORS: { tab: PicTab; label: string; Mark: (p: { size?: number }) => React.ReactElement; also: PicTab[] }[] = [
  { tab: "crop", label: "ตัดขอบ", Mark: IbCrop, also: [] },
  { tab: "color", label: "ปรับสี", Mark: IcPalette, also: [] },
  { tab: "text", label: "ฝังซับ", Mark: IcSubtitle, also: [] },
  { tab: "size", label: "อื่น ๆ", Mark: IcAdjust, also: ["scan", "clean", "sharp"] },
];

export default function AnimPicture({ pg }: { pg: AnimPg }) {
  const { spec, movie, change } = pg,
    toast = useToast(),
    [tab, setTab] = useState<PicTab | null>(null),
    { film, source } = movie,
    filters = filtersOf(spec.picture),
    draft = draftOf(spec.picture, spec),
    // ขยายเกินต้นฉบับกับขาวดำมีสวิตช์ของตัวเองในแผงนี้
    list = adjusted(draft),
    why = source && film ? null : movie.readingSource ? "กำลังอ่านไฟล์หนัง" : "อ่านข้อมูลของไฟล์หนังไม่ได้";
  return (
    <>
      <div className="an-doors" data-an-f="picture">
        {DOORS.map(({ tab: t, label, Mark, also }) => {
          const lit = [t, ...also].some((x) => tabOn(draft, x));
          return (
            <button
              key={t}
              type="button"
              className={"btn btn-ghost btn-sm" + (why ? " an-off" : "") + (lit ? " on" : "")}
              aria-disabled={!!why || undefined}
              title={why ?? (lit ? `${label} ตั้งไว้แล้ว กดเพื่อแก้` : `เปิดหน้าต่างปรับภาพที่หมวดนี้ เห็นก่อนกับหลังทันที`)}
              onClick={() => !why && setTab(t)}
              data-an-door={t}
            >
              <Mark size={14} />
              {label}
            </button>
          );
        })}
      </div>
      <AnFlag
        f="gray"
        icon={<IcGray size={14} />}
        label="ขาวดำ"
        on={filters.color.gray}
        onChange={(gray) =>
          change({ picture: { ...spec.picture, filters: { ...filters, color: { ...filters.color, gray } } } })
        }
      />
      <div className="an-sum" data-an-sum>
        <span data-elip title={list.join(", ") || undefined}>
          {list.length ? list.join(", ") : "ยังไม่ได้ปรับอะไร"}
        </span>
        <button
          type="button"
          className={"enc-link" + (list.length ? "" : " off")}
          aria-disabled={!list.length || undefined}
          title={list.length ? "ภาพกลับเป็นแบบในหนัง" : "ยังไม่ได้ปรับอะไร"}
          onClick={() => {
            const { picture, crop, burn } = firstLook(0, 0);
            const { enlarge } = filters;
            if (list.length) change({ picture: { ...picture, filters: { ...FILTERS_OFF, enlarge } }, crop, burn });
          }}
          data-an-plain
        >
          <IbUndo size={13} />
          คืนค่า
        </button>
      </div>
      {tab && film && source && (
        <div className="an-pic">
          <PictureDialog
            pg={pictureHost({ spec, film, source, title: pg.req.title, acts: hostActs(toast) }, change, () =>
              setTab(null),
            )}
            first={tab}
          />
        </div>
      )}
    </>
  );
}
