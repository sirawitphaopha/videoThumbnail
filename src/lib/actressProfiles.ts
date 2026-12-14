/* ประวัตินักแสดงที่ดึงไว้ (minnano-av) ใช้ร่วมกันระหว่างแผงนักแสดงกับตัวกรองหน้านักแสดง (BUGS ข้อ 584.94 584.106)
   ดึงหรืออ่านประวัติใหม่แล้วส่งเหตุการณ์ jav-actress-profiles-changed ทุกที่โหลดใหม่ */
import { useEffect, useState } from "react";
import { javApi, type ActressProfile } from "./api";
export * from "./actressProfileFmt";

export const PROFILES_CHANGED = "jav-actress-profiles-changed";

export function useActressProfiles(): Record<string, ActressProfile> {
  const [all, setAll] = useState<Record<string, ActressProfile>>({});
  useEffect(() => {
    let live = true;
    const load = () => void javApi.actressProfiles().then((m) => { if (live) setAll(m); }).catch(() => {});
    load();
    window.addEventListener(PROFILES_CHANGED, load);
    return () => { live = false; window.removeEventListener(PROFILES_CHANGED, load); };
  }, []);
  return all;
}

