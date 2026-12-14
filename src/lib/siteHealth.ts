/* ทดสอบเว็บดึงข้อมูลวันละครั้งเบื้องหลัง (BUGS ข้อ 584.130) · ผลอยู่หน้าตั้งค่า SetSiteHealth.tsx */
import { useEffect } from "react";
import { javApi } from "./api";
import { useSettings } from "./settings";

export const SITE_HEALTH_DONE = "jav-site-health-done";
export const STATUS_LABEL = { ok: "ได้ข้อมูล", notfound: "ไม่มีเรื่องนี้", blocked: "เว็บกันเครื่องเรา", down: "เว็บล่มหรือเน็ตมีปัญหา", skip: "ข้าม", none: "ไม่ได้ลอง" } as const;

/** วันนี้ปปปป-ดด-วว ตามเวลาเครื่อง */
const todayYmd = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** เปิดโปรแกรมแล้วยังไม่ได้ลองวันนี้ และเปิดการออกเน็ตไว้ ลองให้เองหลังเปิดหนึ่งนาที ไม่แย่งงานตอนเปิดโปรแกรม */
export function useDailySiteHealth() {
  const { settings } = useSettings();
  const online = !!settings?.javOnlineEnabled;
  useEffect(() => {
    if (!online) return;
    let live = true;
    const t = setTimeout(() => {
      void javApi.siteHealthGet().then((log) => {
        if (!live || log.days[todayYmd()]) return;
        return javApi.siteHealthRun().then(() => window.dispatchEvent(new Event(SITE_HEALTH_DONE)));
      }).catch(() => {});
    }, 60_000);
    return () => { live = false; clearTimeout(t); };
  }, [online]);
}
