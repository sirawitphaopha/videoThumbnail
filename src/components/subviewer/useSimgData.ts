/* ภาพของหน้าที่ดูอยู่ รายการเวลาทั้งไฟล์ ความคืบหน้า และการยกเลิก ของตัวดูซับรูป (แยกจาก ImageView.tsx BUGS ข้อ 729.2)
   ผลที่จำไว้แล้วหยิบมาใช้ตั้งแต่วาด ไม่รอรอบคำตอบ ไม่ขึ้นโครงจาง (ข้อ 346.1 ① ③) */
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { isImgCancelled, subApi, type SubImg, type SubImgTime } from "../../lib/api";

type Page = { first: number; per: number; total: number; items: SubImg[]; broken: number; cut: boolean };
/** at คือหน้าที่ผิดพลาด เปลี่ยนหน้าแล้วข้อความหายเอง · null คือกดยกเลิก ค้างไว้จนกดเปิดใหม่ */
type Fail = { file: string; at: string | null; text: string };

// window.__simgHold ให้ตัวตรวจค้างหน้ากำลังอ่านไว้วัดแถบความคืบหน้า (รุ่นทดสอบเท่านั้น)
const hold = () => import.meta.env.DEV && !!(window as unknown as { __simgHold?: boolean }).__simgHold;

export function useSimgData(path: string, ff: number, start: number, per: number) {
  const file = `${path}|${ff}`,
    at = `${start}|${per}`;
  const peek = () => (hold() ? undefined : subApi.peekImages(path, ff, start / per, per));
  const [data, setData] = useState<Page | null>(null);
  const hit = peek();
  if (hit && !(data?.items === hit.items && data.first === start && data.per === per))
    setData({ ...hit, first: start, per });
  const [times, setTimes] = useState<SubImgTime[] | null>(null);
  const hitTimes = subApi.peekImageTimes(path, ff);
  if (hitTimes && times !== hitTimes) setTimes(hitTimes);
  const [fail, setFail] = useState<Fail | null>(null);
  const err = fail && fail.file === file && (fail.at === null || fail.at === at) ? fail.text : null;
  const failHere = (e: unknown) => setFail({ file, at, text: String(e) });
  // กดเปิดใหม่หลังยกเลิก ขอภาพหน้าเดิมอีกรอบ (BUGS ข้อ 162.8)
  const [retry, setRetry] = useState(0);
  // ยกเลิกแล้วหยุดจริง ตารางภาพหายแล้วจำนวนภาพต่อหน้าเปลี่ยน ห้ามขอภาพใหม่เองจนกว่าจะกดเปิดใหม่ (เดิมขอใหม่แล้ววิ่งอ่านต่อ เจอตอนตรวจด้วยเมาส์จริง)
  const stopped = useRef(false);
  useEffect(() => {
    stopped.current = false;
  }, [path, ff]);
  // ความคืบหน้าของการถอดทั้งแทร็กครั้งแรก จากเหตุการณ์ subimg-progress ของไฟล์และแทร็กนี้ · ถอดไว้แล้วหน้าแรกมาเร็ว แถบไม่ทันขึ้น
  const [prog, setProg] = useState<{ pct: number | null; since: number }>(() => ({ pct: null, since: Date.now() }));
  useEffect(() => {
    const un = listen<{ path: string; ff: number; percent: number }>("subimg-progress", (e) => {
      if (e.payload.path !== path || e.payload.ff !== ff) return;
      // ตัวตรวจ check-av อ่านลำดับเปอร์เซ็นต์ที่ได้ (รุ่นทดสอบเท่านั้น)
      if (import.meta.env.DEV)
        ((window as unknown as { __simgProg?: number[] }).__simgProg ??= []).push(e.payload.percent);
      setProg((o) => ({ ...o, pct: e.payload.percent }));
    });
    return () => {
      void un.then((f) => f());
    };
  }, [path, ff]);
  useEffect(() => {
    // หน้านี้จำไว้แล้ว ตอนวาดหยิบไปใช้แล้ว
    if (stopped.current || (!hold() && subApi.peekImages(path, ff, start / per, per))) return;
    let live = true;
    subApi.images(path, ff, start / per, per).then(
      (r) => {
        if (live && !hold()) setData({ ...r, first: start, per });
      },
      (e) => {
        if (isImgCancelled(e)) {
          stopped.current = true;
          setFail({ file: `${path}|${ff}`, at: null, text: String(e) });
        } else if (live) setFail({ file: `${path}|${ff}`, at: `${start}|${per}`, text: String(e) });
      },
    );
    return () => {
      live = false;
    };
  }, [path, ff, start, per, retry]);
  // รายการเวลาทั้งไฟล์ ขอหลังหน้าแรกมาแล้ว ไม่ให้สองคำสั่งถอดไฟล์เดียวกันพร้อมกันตอนเปิดครั้งแรก · จำไว้แล้วไม่ขอซ้ำ (ข้อ 346.1 ③)
  const ready = data != null;
  useEffect(() => {
    if (!ready || subApi.peekImageTimes(path, ff)) return;
    let live = true;
    subApi.imageTimes(path, ff).then(
      (r) => {
        if (live) setTimes(r);
      },
      () => {
        if (live) setTimes([]);
      },
    );
    return () => {
      live = false;
    };
  }, [ready, path, ff]);
  // กดเปิดใหม่หลังยกเลิก
  const restart = () => {
    stopped.current = false;
    setProg({ pct: null, since: Date.now() });
    setFail(null);
    setRetry((n) => n + 1);
  };
  return { data, times, err, failHere, prog, restart };
}
