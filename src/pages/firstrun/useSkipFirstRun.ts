/* ข้ามหน้าเลือกโฟลเดอร์ครั้งแรก · แยกจาก App.tsx ตอนจัดบรรทัด (BUGS ข้อ 872) */
import { useEffect, useState } from "react";
import type { Settings } from "../../lib/api";

export function useSkipFirstRun(settings: Settings | null) {
  // ปุ่มข้างเลือกโฟลเดอร์หนัง กดแล้วเข้าโปรแกรมก่อนได้ จำไว้ในเครื่อง (BUGS ข้อ 617)
  const [skipFirstRun, setSkipFirstRun] = useState(() => {
    try {
      return localStorage.getItem("ms.skipFirstRun") === "1";
    } catch {
      return false;
    }
  });
  const skipFirstRunToApp = () => {
    try {
      localStorage.setItem("ms.skipFirstRun", "1");
    } catch {
      /* จำไม่ได้ ใช้รอบนี้ไปก่อน */
    }
    setSkipFirstRun(true);
  };
  // เลือกโฟลเดอร์แล้ว เลิกจำว่าข้าม ลบโฟลเดอร์หมดเมื่อไหร่หน้าเลือกโฟลเดอร์กลับมา
  const hasFolder = !!settings && (settings.folders.length > 0 || (settings.adultFolders?.length ?? 0) > 0);
  if (hasFolder && skipFirstRun) setSkipFirstRun(false);
  useEffect(() => {
    if (!hasFolder) return;
    try {
      localStorage.removeItem("ms.skipFirstRun");
    } catch {
      /* ไม่มีที่เก็บ */
    }
  }, [hasFolder]);
  return { skipFirstRun, skipFirstRunToApp };
}
