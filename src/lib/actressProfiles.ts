/* ประวัตินักแสดงที่ดึงไว้ (minnano-av) ใช้ร่วมกันระหว่างแผงนักแสดงกับตัวกรองหน้านักแสดง (BUGS ข้อ 584.94 584.106)
   ดึงหรืออ่านประวัติใหม่แล้วส่งเหตุการณ์ jav-actress-profiles-changed ทุกที่โหลดใหม่ */
import { useEffect, useState } from "react";
import { tidyProfile } from "./actressProfileFmt";
import { javApi, type ActressProfile } from "./api";
export * from "./actressProfileFmt";

export const PROFILES_CHANGED = "jav-actress-profiles-changed";

/** ชุดที่โหลดล่าสุด เปิดเรื่องถัดไปใช้ได้ทันที ชื่อไม่โผล่ตามหลัง (BUGS ข้อ 909) */
let last: Record<string, ActressProfile> = {};

export function useActressProfiles(): Record<string, ActressProfile> {
  const [all, setAll] = useState<Record<string, ActressProfile>>(last);
  useEffect(() => {
    let live = true;
    const load = () =>
      void javApi
        .actressProfiles()
        .then((m) => {
          last = Object.fromEntries(Object.entries(m).map(([n, x]) => [n, tidyProfile(x)]));
          if (live) setAll(last);
        })
        .catch(() => {});
    load();
    window.addEventListener(PROFILES_CHANGED, load);
    return () => {
      live = false;
      window.removeEventListener(PROFILES_CHANGED, load);
    };
  }, []);
  return all;
}
