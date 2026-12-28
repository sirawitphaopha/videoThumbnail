/* ของใช้ร่วมในหน้าตรวจไฟล์ เครื่องหมายในช่องติ๊ก เวลาโดยประมาณ และข้อความเวลา (แบ่งไฟล์ BUGS ข้อ 1294) */
import { Swap } from "../../components/icons";
import { Check as LuCheck, Minus as LuMinus } from "lucide-react";
import { type CheckSpan, type Movie } from "../../lib/api/index";
import { fmtDateTime, fmtRoughMinutes } from "../../lib/format";
import { FULL_SPEED } from "../../lib/status";

export const Tick = () => (
  <Swap
    L={LuCheck}
    c={
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    }
  />
);
export const Dash = () => (
  <Swap
    L={LuMinus}
    c={
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" aria-hidden="true">
        <path d="M6 12h12" />
      </svg>
    }
  />
);

/** วันที่กับเวลาแยกกัน ตารางวางวันที่ไม่ให้ตัดกลางบรรทัด */
export function dateParts(at: number): [string, string] {
  const [d, t] = fmtDateTime(at).split(" เวลา ");
  return [d, t];
}

/** เวลาโดยประมาณ เกินชั่วโมงครึ่งบอกเป็นชั่วโมง */
function rough(minLow: number, minHigh?: number): string {
  const hi = minHigh ?? minLow;
  if (hi < 90) return fmtRoughMinutes(minLow, minHigh);
  const a = Math.max(1, Math.round(minLow / 60)),
    b = Math.max(a, Math.round(hi / 60));
  return a === b ? `ราว ${a} ชั่วโมง` : `ราว ${a}–${b} ชั่วโมง`;
}

/** ตรวจแบบเร็ว = อ่านทั้งไฟล์คิด SHA-256 · ฮาร์ดดิสก์ราว 120 MB ต่อวินาที (TECH-REVIEW · status.ts quickEstimate) */
export function quickTotal(ms: Movie[]): string {
  const sec = ms.reduce((s, m) => s + m.size, 0) / (120 * 1024 * 1024);
  if (sec < 10) return "ไม่กี่วินาที";
  return sec < 60 ? `ราว ${Math.round(sec)} วินาที` : rough(sec / 60);
}
/** ตรวจละเอียด = ถอดภาพเสียงทุกช่วง ราว 15–30 เท่าของความเร็วเล่นจริง (วัดจริงกับวิดีโอ 1080p ยาว 4 นาที 21 วินาที) */
export function fullTotal(ms: Movie[]): string {
  const min = ms.reduce((s, m) => s + (m.duration ?? 0), 0) / 60;
  if (min <= 0) return "หลายนาที";
  return rough(min / FULL_SPEED.fast, min / FULL_SPEED.slow);
}

export function elapsed(sec: number): string {
  const s = Math.max(1, Math.round(sec));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = s % 60;
  if (h) return `${h} ชั่วโมง ${m} นาที`;
  if (m) return `${m} นาที ${r} วินาที`;
  return `${r} วินาที`;
}

export const fmtT = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
};
export const spanTime = (sp: CheckSpan) =>
  fmtT(sp.from) === fmtT(sp.to) ? fmtT(sp.from) : `${fmtT(sp.from)} – ${fmtT(sp.to)}`;
