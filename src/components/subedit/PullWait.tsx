/* รอดึงซับออกจากหนังใหญ่ในหน้าแก้ซับ บอกว่าอ่านไปกี่เปอร์เซ็นต์และกดหยุดได้ (BUGS ข้อ 1526)
   ไฟล์ซับหรือหนังเล็กเปิดเสร็จก่อนเหตุการณ์แรก แถบนี้จึงไม่ทันขึ้น */
import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { inApp, subApi } from "../../lib/api";
import { SimgProgress } from "../subviewer/SimgBars";

export default function PullWait({ path, ff }: { path: string; ff: number }) {
  const [at, setAt] = useState<{ pct: number; since: number } | null>(null);
  useEffect(() => {
    if (!inApp) return;
    const off = listen<{ path: string; ff: number; percent: number }>("subimg-progress", ({ payload }) => {
      if (payload.path !== path || payload.ff !== ff) return;
      setAt((was) => ({ pct: payload.percent, since: was?.since ?? Date.now() }));
    });
    return () => void off.then((stop) => stop());
  }, [path, ff]);
  return (
    at && (
      <SimgProgress
        pct={at.pct}
        since={at.since}
        doing="กำลังดึงซับจากหนัง"
        onCancel={() => void subApi.cancelImages(path, ff)}
      />
    )
  );
}
