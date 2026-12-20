/* ตัวอย่างหลังครอปในหน้าต่างครอป บนชั้นวาง แผงรายละเอียด ไอคอน Windows · แยกจาก CropRight.tsx (BUGS ข้อ 742) */
import { PREVIEW_K_SHORT, PREVIEW_K_TALL, PREVIEW_ROOM, PREVIEW_ROOM_SHORT, SH } from "./cropCalc";
import { Preview } from "./CropPreview";
import type { CrCtx } from "./cropCtx";

type Size = { w: number; h: number; cap: string };
const GAP = 18;
const WIDE_SIZES: Size[] = [
  { w: 128, h: 72, cap: "บนชั้นวาง" },
  { w: 160, h: 90, cap: "แผงรายละเอียด" },
  { w: 64, h: 36, cap: "ไอคอน Windows" },
];
const TALL_SIZES: Size[] = [
  { w: 72, h: 108, cap: "บนชั้นวาง" },
  { w: 110, h: 165, cap: "แผงรายละเอียด" },
  { w: 40, h: 60, cap: "ไอคอน Windows" },
];
/** ปกนอน แผงรายละเอียดใหญ่ครึ่งบน ป้ายใต้รูปแต่ละแถวสูงราวนี้ */
const WIDE_BIG = { w: 272, h: 153 },
  CAP_H = 28;

export function CropPreviews({ pg }: { pg: CrCtx }) {
  const { info, lay, mode, p, pad, room, short, view, wideSlot } = pg;
  // จองที่เท่าตัวอย่างสูงสุด สลับแบบปกแล้วแถวข้างล่างไม่ขยับ (พี่กันสั่ง 9 พ.ย. 2569 "กันที่ไว้ที มันขยับไปมาอ่ะ")
  const tall = short ? PREVIEW_ROOM_SHORT : PREVIEW_ROOM + room.stageH - SH;
  // ปกจับคู่ไม่ได้อยู่ในไฟล์ ไอคอนใน Windows ไม่เปลี่ยน (Icaros อ่านปกจากในไฟล์) จึงไม่มีตัวอย่างไอคอน
  const sizes = (wideSlot ? WIDE_SIZES : TALL_SIZES).slice(0, p.link ? 2 : 3);
  const wide = room.right - 12;
  // หน้าต่างใหญ่ ตัวอย่างใหญ่เท่าที่ที่ว่างให้ (BUGS ข้อ 742)
  const sumW = sizes.reduce((n, s) => n + s.w, 0),
    top = Math.max(...sizes.map((s) => s.h));
  const grown = Math.min((wide - GAP * sizes.length) / sumW, (tall - CAP_H) / top);
  const grownWide = Math.min(wide / WIDE_BIG.w, (tall - CAP_H * 2 - 8) / (WIDE_BIG.h + 72));
  const k = short ? PREVIEW_K_SHORT : wideSlot ? 1 : PREVIEW_K_TALL;
  const tallK = room.k > 1 ? Math.max(k, grown) : k,
    wideK = room.k > 1 ? Math.max(1, grownWide) : 1;
  const cell = (s: Size, by: number) => (
    <div key={s.cap} style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
      <Preview
        info={info}
        view={view}
        lay={lay}
        mode={mode === "free" ? "free" : wideSlot ? "crop" : mode}
        pad={pad}
        w={Math.round(s.w * by)}
        h={Math.round(s.h * by)}
      />
      <div className="small" style={{ marginTop: 6 }}>
        {s.cap}
      </div>
    </div>
  );
  // ปกนอนวางสามรูปเรียงแถวเดียวแล้วเบียด · แผงรายละเอียดใหญ่ครึ่งบน อีกสองรูปแถวล่าง ในที่ที่จองไว้เท่าเดิม
  // (พี่กันสั่ง 11 พ.ย. 2569 "ให้รูป แผงรายละเอียดอยู่ครึ่งบน เเสดงอันใหญ่ เเละอีกสองตัวอย่างอยู่ด้านล่าง") · หน้าต่างเตี้ยที่ไม่พอสูงยังเรียงแถวเดียว
  const twoRows = wideSlot && !short;
  const rest = sizes.filter((s) => s.cap !== "แผงรายละเอียด");
  return (
    <div
      style={{
        display: "flex",
        gap: GAP,
        alignItems: "flex-end",
        justifyContent: "center",
        flexWrap: "wrap",
        minHeight: tall,
      }}
      data-previews
    >
      {twoRows ? (
        <div
          style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, width: "100%" }}
          data-previews-wide
        >
          {cell({ ...WIDE_BIG, cap: "แผงรายละเอียด" }, wideK)}
          <div style={{ display: "flex", gap: 28, alignItems: "flex-end", justifyContent: "center" }}>
            {rest.map((s) => cell(s, wideK))}
          </div>
        </div>
      ) : (
        sizes.map((s) => cell(s, tallK))
      )}
    </div>
  );
}
