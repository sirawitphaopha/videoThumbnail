/* หน้าครอปของแถวในตารางตรวจผล สลับช่องปกตั้งปกนอน เปลี่ยนรูป จำค่าครอปลงแถว (แยกจาก ReviewTable.tsx BUGS ข้อ 856) */
import type { Dispatch, SetStateAction } from "react";
import CropDialog, { type CropChoice } from "../../components/CropDialog";
import { linkApi, posterApi, type PosterInfo } from "../../lib/api/index";
import { cropKind, cropStart } from "../../lib/cropStart";
import { getLinkJob } from "../../lib/linkJob";
import { useSettings } from "../../lib/settings";

type Orient = "tall" | "wide";
export type CropJob = {
  id: string;
  orient: "tall" | "wide";
  info: PosterInfo;
  start: CropChoice | null;
  pending: string | null;
  /** ค่าที่แก้ค้างของอีกช่อง ตอนใช้รูปใหม่ที่ยังไม่ผูก */ drafts?: Partial<Record<"tall" | "wide", CropChoice>>;
};

export default function ReviewCrop(p: {
  crop: CropJob;
  setCrop: Dispatch<SetStateAction<CropJob | null>>;
  title: string;
  /** คืน false เมื่อไม่สำเร็จ */ act: (fn: () => Promise<unknown>, title: string) => Promise<boolean>;
  reopen: (id: string, orient: Orient) => Promise<void>;
  onPick: (id: string, orient: Orient, path: string) => Promise<void>;
  setCropping: Dispatch<SetStateAction<string[]>>;
}) {
  const { crop, setCrop, act, setCropping } = p;
  const { settings } = useSettings();
  const kind = cropKind(null, settings);
  return (
    <CropDialog
      key={crop.id + crop.info.path}
      info={crop.info}
      movie={crop.id}
      start={crop.start}
      target="link"
      defaultFormat={kind.format}
      defaultQuality={kind.quality}
      link={{
        movie: p.title,
        orient: crop.orient,
        onOrient: async (o, keep) => {
          if (crop.pending) {
            const drafts = { ...crop.drafts, ...(keep ? { [crop.orient]: keep } : {}) };
            setCrop((cur) => (cur ? { ...cur, orient: o, start: drafts[o] ?? null, drafts } : cur));
            return;
          }
          if (
            keep &&
            !(await act(
              () => linkApi.setCrop(crop.id, crop.orient, keep.geo, keep.format, keep.quality),
              "จำค่าครอปไม่สำเร็จ",
            ))
          )
            return;
          const row = getLinkJob().reply.rows.find((x) => x.id === crop.id);
          const own = o === "wide" ? row?.wide : row?.tall,
            pick = own ?? row?.tall ?? row?.wide;
          // รูปเดียวกันไม่เปิดใหม่ ใส่ค่าครอปของช่องนั้นเข้าหน้าต่างเดิม (BUGS ข้อ 646 709)
          if (pick && pick.path === crop.info.path) {
            setCrop((cur) => (cur ? { ...cur, orient: o, start: cropStart(own, settings) } : cur));
            return;
          }
          await p.reopen(crop.id, o);
        },
      }}
      onCancel={() => {
        setCrop(null);
        posterApi.clear("link").catch(() => {});
      }}
      onPickImage={async (f) => {
        await p.onPick(crop.id, crop.orient, f);
      }}
      onUse={async (c) => {
        const { id, orient, pending } = crop;
        setCrop(null);
        posterApi.clear("link").catch(() => {});
        // รอจำค่าครอปให้เสร็จ ระหว่างนั้นปุ่มยืนยันของแถวนี้กดไม่ได้ (AUDIT 12 พ.ย. 2569 ข้อ 9 · เดิมกดยืนยันแซงได้ ปกที่เขียนเป็นแบบก่อนครอป)
        setCropping((s) => [...s, id]);
        try {
          // ผูกรูปไม่ผ่านหยุดตรงนี้ ไม่งั้นค่าครอปของรูปใหม่ไปลงรูปเดิม (BUGS ข้อ 709)
          if (pending && !(await act(() => linkApi.pair(id, [pending], "board"), "ใช้รูปนี้ไม่ได้"))) return;
          await act(() => linkApi.setCrop(id, orient, c.geo, c.format, c.quality), "จำค่าครอปไม่สำเร็จ");
        } finally {
          setCropping((s) => s.filter((x) => x !== id));
        }
      }}
    />
  );
}
