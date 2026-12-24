/* เวลาเริ่มคิวที่ตั้งไว้ (แผน encode ชั้น 5.4) */
/** เวลาถัดไปที่นาฬิกาบอกเท่านี้ · ผ่านไปแล้ววันนี้คือพรุ่งนี้ · บวกวันด้วยปฏิทิน ไม่บวก 24 ชั่วโมง วันที่ปรับเวลาจะคลาด */
export function nextTime(hour: number, minute: number, now: Date): { at: number; tomorrow: boolean } | null {
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59)
    return null;
  const at = new Date(now);
  at.setHours(hour, minute, 0, 0);
  const tomorrow = at.getTime() <= now.getTime();
  if (tomorrow) at.setDate(at.getDate() + 1);
  return { at: at.getTime(), tomorrow };
}

/** อีกนานเท่าไร ปัดขึ้นเป็นนาที */
export function leftText(ms: number): string {
  const all = Math.max(1, Math.ceil(ms / 60_000)),
    h = Math.floor(all / 60),
    m = all % 60;
  return [h ? `${h} ชั่วโมง` : "", m ? `${m} นาที` : ""].filter(Boolean).join(" ");
}

export const clock = (at: number) => {
  const d = new Date(at),
    two = (n: number) => String(n).padStart(2, "0");
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};
