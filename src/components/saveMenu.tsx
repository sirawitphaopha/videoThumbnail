/* ข้อบันทึกภาพในเมนูคลิกขวา ตัวกลางตัวเดียวของทั้งโปรแกรม (BUGS ข้อ 203.49 "ปุ่มบึนทึกภาพนี้ ตั้งเป็นไฟล์เเยกเลย … เปลี่ยนเเล้วเปลี่ยนทุกจุดของเว็บ")
   ใช้ที่ ส่วนเลือกช่วงของหน้าเฟรม (RestPeek) ตารางเฟรมกับภาพขยายของหน้าเฟรม (GrabParts) หน้าดูหนัง (WatchMenu) หน้าคลังภาพ (GalleryPage)
   ป้ายบอกชนิดที่ตั้งไว้ ชี้แล้วกาง PNG JPG WebP HEIC TIFF · JPG กางห้าระดับคุณภาพ (BUGS ข้อ 179.11 179.14) · หนัง HDR หรือ 10 บิตมีข้อบันทึกภาพ 10 บิต (HEIC) แยก (179.20)
   เลือกแล้วจำชนิด คุณภาพ และคำตอบ HDR ของเรื่องเป็นค่าตั้งก่อนบันทึก ตัวบันทึกฝั่งโปรแกรมอ่านคุณภาพจากค่าตั้ง (ย้ายจาก RestPeek saveAs คำต่อคำ) */
import type { CtxItem } from "./CtxMenu";
import { IbSave } from "./icons";
import { FRAME_IMG_DEFAULT, type FrameImg } from "../lib/api";
import { useSettings } from "../lib/settings";
import { hdrKey } from "../lib/hdrAsk";
import { FORMATS, JPG_Q } from "../pages/framegrab/saveFormats";
import { L } from "../lib/ctxLabels";

export type SaveFormat = FrameImg["format"];

/** ค่าตั้งภาพเฟรมตอนนี้ กับตัวเตรียมค่าตั้งก่อนบันทึกเป็นชนิดที่เลือก */
export function useFrameSave() {
  const { settings, update } = useSettings();
  const fi: FrameImg = { ...FRAME_IMG_DEFAULT, ...settings?.frameImg };
  /** จำชนิด คุณภาพ และคำตอบ HDR ของเรื่องนี้ (HEIC เก็บสีเต็ม ชนิดอื่นแปลงเป็น 8 บิต) · ค่าเดิมเหมือนกันไม่เขียนซ้ำ */
  const prepare = async (movie: string, id: string | null, format: SaveFormat, q?: number) => {
    const key = hdrKey(movie, id),
      pick: "heic" | "sdr" = format === "heic" ? "heic" : "sdr";
    const want = { ...fi, format, ...(q ? { quality: q } : {}), hdrPick: { ...fi.hdrPick, [key]: pick } };
    if (want.format !== fi.format || want.quality !== fi.quality || fi.hdrPick?.[key] !== pick)
      await update({ frameImg: want });
  };
  return { fi, prepare };
}

/** ข้อบันทึกภาพของเมนูคลิกขวา · rich หนัง HDR หรือ 10 บิต ได้สองข้อ · why เหตุผลที่บันทึกไม่ได้ทั้งข้อ · fmtWhy เหตุผลรายชนิด (เช่นบันทึกเป็นชนิดนี้ไว้แล้ว) */
export function saveMenuItems(o: {
  fi: FrameImg;
  onSave: (format: SaveFormat, q?: number) => void;
  rich?: boolean;
  hint?: string;
  why?: string | null;
  fmtWhy?: (f: SaveFormat) => string | null;
  label?: string;
  id?: string;
}): CtxItem[] {
  const id = o.id ?? "save",
    label = o.label ?? "บันทึกภาพ";
  const fmtItems = (list: typeof FORMATS): CtxItem[] =>
    list.map((f) =>
      f.value === "jpg"
        ? {
            id: `${id}:jpg`,
            label: L("saveJpg"),
            hint: f.note,
            why: o.fmtWhy?.("jpg") ?? null,
            sub: JPG_Q.map(([q, note]) => ({
              id: `${id}:jpg:${q}`,
              label: L("saveJpgQ", { q }),
              hint: note,
              on: o.fi.format === "jpg" && o.fi.quality === q,
              run: () => o.onSave("jpg", q),
            })),
          }
        : {
            id: `${id}:${f.value}`,
            label: L("saveAs", { fmt: f.label }),
            hint: f.note,
            on: o.fi.format === f.value,
            why: o.fmtWhy?.(f.value) ?? null,
            run: () => o.onSave(f.value),
          },
    );
  const other = o.fi.format === "heic" ? "png" : o.fi.format;
  return o.rich
    ? [
        {
          id: `${id}Heic`,
          label: L("saveTenBit", { label }),
          tag: "HEIC",
          hint: o.hint,
          icon: <IbSave size={15} />,
          why: o.why ?? o.fmtWhy?.("heic") ?? null,
          run: () => o.onSave("heic"),
        },
        // ตั้งเป็น PNG และเปิด PNG 16 บิต ข้อนี้ได้ PNG 16 บิตเก็บสีเต็ม ป้ายบอกตรง ๆ (BUGS ข้อ 482.9)
        {
          id,
          label,
          tag: other === "png" && o.fi.png16 !== false ? "PNG 16 บิต" : other.toUpperCase(),
          hint: o.hint,
          icon: <IbSave size={15} />,
          why: o.why ?? null,
          sub: fmtItems(FORMATS.filter((f) => f.value !== "heic")),
        },
      ]
    : [
        {
          id,
          label,
          tag: o.fi.format.toUpperCase(),
          hint: o.hint,
          icon: <IbSave size={15} />,
          why: o.why ?? null,
          sub: fmtItems(FORMATS),
        },
      ];
}
