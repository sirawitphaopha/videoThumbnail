/* ห้องลองค่าที่เปิดจากหัวข้อคุณภาพ ลอง crf บิตเรต หรือขนาดไฟล์ตามวิธีคุมที่ใช้อยู่ (แผน encode ชั้น 4.2)
   ลองกับเรื่องแรกที่ตั้งค่านี้อยู่ กดใช้แล้วค่าลงทุกเรื่องที่กำลังตั้ง แบบเดียวกับเลื่อนแถบคุณภาพ */
import { useState } from "react";
import type { EncodeItem, EncodeRate } from "../../../lib/api";
import { advRows, readField, writeField } from "../../../lib/encode/advFields";
import { codecIn } from "../../../lib/encode/describe";
import type { EncodePg } from "../useEncodePage";
import LabOpen from "./LabOpen";
import LabRoom from "./LabRoom";

type Pg = Pick<EncodePg, "target" | "table" | "setSpec">;

/** ช่องของวิธีคุมนี้ · Lossless กับแบบที่ขนาดมากับชนิดไม่มีอะไรให้ลอง */
const BIND: Partial<Record<EncodeRate["mode"], string>> = {
  crf: "rate.crf",
  bitrate: "rate.kbps",
  size: "rate.sizeMb",
};
const fieldOf = ({ table, target }: Pg, bind: string) => {
  const codec = codecIn(table, target.chosen.spec.video.encoder);
  return codec && advRows(codec, null).find((r) => r.field.bind === bind)?.field;
};
const usable = (x: EncodeItem) => !!x.source && !x.bad;

export function QualityLabLink({ pg, onOpen }: { pg: Pg; onOpen: (bind: string) => void }) {
  const { items, chosen } = pg.target,
    bind = BIND[chosen.spec.video.rate.mode],
    field = bind && fieldOf(pg, bind);
  if (!bind || !field) return null;
  const off = items.some(usable)
    ? null
    : !items.length
      ? "เพิ่มไฟล์เข้าคิวก่อน จึงลองค่าได้"
      : items.some((x) => !x.source && !x.bad)
        ? "กำลังอ่านไฟล์ อ่านเสร็จแล้วลองค่าได้"
        : "อ่านไฟล์ของเรื่องนี้ไม่ได้ จึงลองค่าไม่ได้";
  return (
    <div className="enc-links">
      <LabOpen field={bind} name={field.label ?? field.name} off={off} onOpen={() => onOpen(bind)}>
        ลองหลายค่าแล้วเทียบภาพ
      </LabOpen>
    </div>
  );
}

export default function QualityLab({ pg, bind, onClose }: { pg: Pg; bind: string; onClose: () => void }) {
  // จำไว้ตั้งแต่เปิด คิวเดินต่อข้างหลังแล้วเรื่องที่กำลังลองต้องไม่เปลี่ยน
  const [{ item, field }] = useState(() => ({ item: pg.target.items.find(usable), field: fieldOf(pg, bind) }));
  if (!item || !field) return null;
  return (
    <LabRoom
      what={{ kind: "field", field }}
      now={readField(item.job.spec.video, field)}
      item={item}
      job={item.job}
      onUse={(value) => pg.setSpec((s) => ({ ...s, video: writeField(s.video, field, value) }))}
      onClose={onClose}
    />
  );
}
