/* ตัวคิดของตัวดูซับรูป หน้าที่ดูอยู่ ภาพที่ขยาย รายการเวลา ความคืบหน้า และแป้นลูกศร (แยกจาก ImageView.tsx BUGS ข้อ 729.2) */
import { useEffect, useRef, useState } from "react";
import { subApi, type SubImg, type SubImgTime } from "../../lib/api";
import type { AvTrack } from "../../lib/avJob";
import { isKey } from "../../lib/keymap";
import { usePageActiveRef } from "../../lib/pageActive";
import { keepView, viewKeep } from "./simgKeep";
import { useBigFrame, useWheelStep } from "./useBigFrame";
import { useGridFit } from "./useGridFit";
import { useSimgData } from "./useSimgData";

export type ImageViewProps = {
  track: AvTrack;
  path: string;
  ff: number;
  movie?: string;
  onClose?: () => void;
  onTotal?: (n: number) => void;
};

export function useSimgPages(p: ImageViewProps) {
  const d = p.track.delay / 1000;
  const vk = `${p.path}|${p.ff}`;
  // ภาพแรกของหน้า (นับจาก 0) แทนเลขหน้า เพราะจำนวนภาพต่อหน้าเปลี่ยนตามความสูงหน้าต่าง · เริ่มจากหน้าที่ดูค้างไว้ (ข้อ 346.1 ④)
  const [first, setFirst] = useState(() => viewKeep.get(vk)?.first ?? 0);
  const [pick, setPick] = useState<number | null>(null);
  // ภาพที่ขยายดูอยู่ก่อนสลับไปหน้า OCR (ข้อ 346.1 ④)
  const [big, setBig] = useState<SubImg | null>(() => viewKeep.get(vk)?.big ?? null);
  useEffect(() => {
    keepView(vk, { first, big });
  }, [vk, first, big]);
  const list = useRef<HTMLDivElement>(null);
  const { fit, per, picH } = useGridFit(!!big);
  const start = Math.floor(first / per) * per;
  const { data, times, err, failHere, prog, restart } = useSimgData(p.path, p.ff, start, per);
  // รายการเวลาเลื่อนตามหน้าที่ดูอยู่ แถวแรกของหน้าอยู่ในกรอบเสมอ (เลื่อนเฉพาะกรอบรายการ ไม่ใช้ scrollIntoView ที่เลื่อนหน้าต่างด้วย)
  useEffect(() => {
    const el = list.current;
    const row = el?.querySelector<HTMLElement>(`[data-simg-at="${big?.n ?? start + 1}"]`);
    if (!el || !row) return;
    if (row.offsetTop < el.scrollTop || row.offsetTop + row.offsetHeight > el.scrollTop + el.clientHeight)
      el.scrollTop = row.offsetTop - 8;
  }, [start, times, big]);
  const total = data?.total ?? 0;
  // บอกจำนวนภาพรวมให้บรรทัดคำอธิบายใต้หัวหน้าต่าง (พี่กันขอ 16 พ.ย. 2569 "หาจุดเขียนจำนวนภาพรวมหน่อย")
  // ภาพจากหนังตรงเวลาของซับ เป็นพื้นหลังของภาพเต็ม ดึงจากไฟล์หนังทีละภาพแล้วจำไว้ ดึงไม่ได้ขึ้นพื้นตารางหมากรุกตามเดิม
  // (BUGS ข้อ 142 พี่กันขอ 16 พ.ย. 2569 "รอระบบ ที่ดึงเฟรมภาพจาดหลังมาได้")
  const { bg, frameOn, toggleFrame } = useBigFrame(big, p.movie, d);
  const onTotal = p.onTotal;
  useEffect(() => {
    if (data) onTotal?.(data.total);
  }, [data, onTotal]);
  // ดึงภาพเดียวตามเลขภาพ (หน้าละ 1 ภาพ) ภาพเดิมค้างไว้จนภาพใหม่มา ไม่กระพริบ · กดรัวได้ ใช้ผลของครั้งล่าสุด
  const want = useRef(0);
  const showBig = async (n: number) => {
    want.current = n;
    try {
      const r = await subApi.images(p.path, p.ff, n - 1, 1);
      if (want.current === n && r.items[0]) setBig(r.items[0]);
    } catch (e) {
      if (want.current === n) failHere(e);
    }
  };
  // ไปภาพหรือหน้าถัดไป dir = 1 หรือ -1 · ดูภาพเต็มเปลี่ยนทีละภาพ ดูทีละหน้าเปลี่ยนทีละหน้า
  const step = (dir: number) => {
    if (big) {
      const n = big.n + dir;
      if (n >= 1 && n <= total) void showBig(n);
      return;
    }
    const f = start + dir * per;
    if (f >= 0 && f < total) {
      setFirst(f);
      setPick(null);
    }
  };
  // ลูกศรซ้ายขวาบนแป้นใช้ได้ทั้งตอนดูทีละหน้าและตอนดูภาพเต็ม (BUGS ข้อ 141 พี่กันขอ 16 พ.ย. 2569 "ให้สามารุใช้ปุ่มลูกศรกดได้")
  // หน้าซับที่ซ่อนอยู่ (ไปหน้าอื่นแล้ว) ไม่รับแป้น เดิมรับแล้วสั่ง preventDefault ลูกศรในหน้าอื่นเช่นเลื่อนเวลาหน้าดูหนังใช้ไม่ได้ (BUGS ข้อ 334.1 รายงาน Gemini ข้อ 12)
  // ตัวดูฝังในหน้า (ไม่มีปุ่มปิด) มีหน้าต่างใดเปิดทับอยู่ไม่รับ · ตัวดูในหน้าต่าง รับเมื่อไม่มีหน้าต่างอื่นซ้อนบนอีกชั้น
  const pageOn = usePageActiveRef();
  const inDlg = !!p.onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!pageOn.current) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (document.querySelector(".infotip") || document.querySelectorAll(".dlg").length > (inDlg ? 1 : 0)) return;
      // คีย์มาจากทะเบียนกลาง keymap.ts (BUGS ข้อ 162.3)
      if (isKey(e, "subimg.prev")) {
        e.preventDefault();
        step(-1);
      } else if (isKey(e, "subimg.next")) {
        e.preventDefault();
        step(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [big, total, start, per, inDlg]);
  // ล้อเมาส์บนตารางหรือภาพเต็ม หมุนลงไปถัดไป หมุนขึ้นย้อนกลับ ครั้งละหนึ่งก้าว เว้นช่วง 250 ms กันหมุนทีเดียวข้ามหลายหน้า (พี่กันขอ 16 พ.ย. 2569 "สฎคลเมาส์ต้องเลื่อนลงได้")
  const onWheel = useWheelStep(step);
  const pages = Math.max(1, Math.ceil(total / per));
  const page = start / per;

  // ตอนดูภาพเต็ม กดเวลาในรายการแล้วเปลี่ยนภาพเต็มเป็นภาพนั้นเลย ตอนดูทีละหน้าไปหน้าที่มีภาพนั้น
  const go = (x: SubImgTime) => {
    if (big) void showBig(x.n);
    else {
      setFirst(x.n - 1);
      setPick(x.n);
    }
  };
  // กลับไปดูทีละหน้า ไปหน้าที่มีภาพที่เพิ่งดูเต็ม และกรอบภาพนั้นขึ้นสี
  const back = () => {
    if (big) {
      setFirst(big.n - 1);
      setPick(big.n);
    }
    setBig(null);
  };
  return {
    d,
    data,
    times,
    pick,
    err,
    prog,
    big,
    setBig,
    bg,
    frameOn,
    toggleFrame,
    start,
    per,
    picH,
    total,
    page,
    pages,
    fit,
    list,
    onWheel,
    step,
    go,
    back,
    restart,
  };
}
export type SimgPages = ReturnType<typeof useSimgPages>;
