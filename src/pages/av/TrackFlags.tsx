/* ป้ายของแทร็กที่โปรแกรมเล่นใช้เลือกเสียงกับซับ ซับบังคับ คนหูหนวก คนตาบอด เสียงบรรยาย ภาษาต้นฉบับ (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 165)
   เดิมป้ายที่ติดมากับไฟล์เก็บไว้ครบแต่แก้ไม่ได้ ซับที่ลากมาเพิ่มจึงไม่มีป้ายเลย */
import type { MergeTrack } from "../../lib/api";
import type { AvTrack } from "../../lib/avJob";
import { IbTick } from "../../components/icons";
import InfoTip from "../../components/InfoTip";
import { Phr } from "../../components/ui";
import { kb } from "../../lib/popup";
import { tip } from "../../lib/tips";
import { patch } from "./trackOps";

export type FlagKey = "forced" | "hearingImpaired" | "visualImpaired" | "commentary" | "original";
type Flag = { key: FlagKey; kinds: MergeTrack["kind"][]; label: string; pill: string; mkvOnly?: boolean };

export const FLAGS: Flag[] = [
  { key: "forced", kinds: ["subtitle"], label: "ซับบังคับ ขึ้นแม้ปิดซับอยู่", pill: "ซับบังคับ" },
  { key: "hearingImpaired", kinds: ["subtitle"], label: "ซับสำหรับคนหูหนวก (SDH)", pill: "SDH" },
  { key: "visualImpaired", kinds: ["audio"], label: "เสียงบรรยายภาพสำหรับคนตาบอด", pill: "บรรยายภาพ" },
  { key: "commentary", kinds: ["audio", "subtitle"], label: "คำบรรยายของผู้สร้าง (Commentary)", pill: "Commentary" },
  { key: "original", kinds: ["audio"], label: "เสียงภาษาต้นฉบับ", pill: "ภาษาต้นฉบับ", mkvOnly: true },
];

export const flagsOf = (t: MergeTrack) => FLAGS.filter((f) => f.kinds.includes(t.kind));
export const flagsChanged = (t: AvTrack) => FLAGS.some((f) => !!t[f.key] !== !!t.base[f.key]);

/** ช่องติ๊กในส่วนตั้งค่าแทร็ก · why คือเหตุที่แก้ไม่ได้ตอนนี้ */
export function TrackFlags({ t, output, why }: { t: AvTrack; output: "mkv" | "mp4"; why?: string }) {
  const list = flagsOf(t);
  if (!list.length) return null;
  return (
    <div className="avfield" data-flags>
      <span className="avlbl">
        ป้ายของแทร็ก <InfoTip title="ป้ายของแทร็กคืออะไร" tip={tip("TrackFlags.TIP")} />
      </span>
      {list.map((f) => {
        const off = why ?? (f.mkvOnly && output === "mp4" ? "MP4 เก็บป้ายนี้ไม่ได้ เลือกไฟล์ที่ได้เป็น MKV" : undefined);
        const on = !!t[f.key];
        return (
          <div
            key={f.key}
            className={"chk" + (off ? " off" : "")}
            {...kb(() => {
              if (!off) patch(t.key, { [f.key]: !on });
            })}
            role="checkbox"
            aria-checked={on}
            aria-disabled={!!off || undefined}
            title={off}
            data-flag={f.key}
          >
            <span className={"cbx " + (on ? "on" : "off")}>{on && <IbTick size={11} stroke="#fff" />}</span>
            <span>
              <Phr>{f.label}</Phr>
            </span>
          </div>
        );
      })}
    </div>
  );
}
