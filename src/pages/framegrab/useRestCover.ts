/* ปุ่มส่งไปเป็นปกของส่วนเลือกช่วง · แยกจาก RestPeek.tsx
   ถอดภาพเต็ม PNG ของเฟรมนั้นลงแคชของรอบนี้ด้วยคำสั่งเดียวกับภาพขยายในหน้าเฟรม (grab_full) แล้วส่งไฟล์ให้หน้าใส่โปสเตอร์ (BUGS ข้อ 179.31 "หน้าเลือกช่วง ขอกดไปทำเป็นปกได้ เหมือนในคลังรูป") */
import { useState } from "react";
import { grabApi, nextGrabJob, type VidTable } from "../../lib/api";
import type { CoverImage } from "../poster/PosterPage";
import { seekOf } from "../../lib/vidFrames";

/** แคชภาพเต็ม ใช้รอบเดียวทั้งโปรแกรม ไม่ผูกกับส่วนเลือกช่วง เพราะกดแล้วส่วนนั้นปิดทันทีระหว่างที่ภาพยังถอดอยู่ ล้างตอนปิดจะลบภาพที่หน้าใส่โปสเตอร์รอ
    ถอดครั้งใหม่ล้างภาพครั้งก่อน ค้างอย่างมากภาพเดียว (AUDIT 2026-12-12 ข้อ 49) */
const PEEK_COVER_RUN = `rp${Date.now().toString(36)}`;

export function useRestCover(movie: string, table: VidTable, onCover?: (image: CoverImage) => void) {
  const [coverBusy, setCoverBusy] = useState(false);
  const toCover = (n: number) => {
    if (!onCover || coverBusy) return;
    setCoverBusy(true);
    let file: string | null = null;
    // ไปหน้าใส่โปสเตอร์ทันที ส่งภาพที่กำลังถอดไปด้วย หน้านั้นรอเอง (BUGS ข้อ 203.61 เดิมรอถอดเสร็จก่อนค่อยไป)
    const job = grabApi
      .clean(PEEK_COVER_RUN, null)
      .catch(() => 0)
      .then(() =>
        grabApi.full(movie, PEEK_COVER_RUN, nextGrabJob(), seekOf(table, n), n, 1, (m) => {
          if (m.dir && m.done) file = `${m.dir}${m.dir.includes("/") ? "/" : "\\"}${n}.png`;
        }),
      )
      .then(() => {
        if (!file) throw new Error("ลองอีกครั้ง");
        return file;
      });
    job.catch(() => {}).finally(() => setCoverBusy(false));
    onCover(job);
  };
  return { coverBusy, toCover };
}
