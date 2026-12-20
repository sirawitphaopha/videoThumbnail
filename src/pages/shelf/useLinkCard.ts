/* การทำงานของปกจับคู่ในแผงรายละเอียด เช็กว่ารูปยังอยู่ ปุ่มใต้ปก การ์ดปกจับคู่ · แยกจาก Detail.tsx (BUGS ข้อ 739)
   ปุ่มรูปกับการ์ดอยู่คนละที่ในแผงแล้ว จึงแยกเป็นสองชุด ใช้ผลเช็กรูปก้อนเดียวกัน (BUGS ข้อ 871) */
import { useEffect, useState } from "react";
import { useToast } from "../../components/Toasts";
import type { Page } from "../../components/Sidebar";
import { api, linkApi, pairApi, pickFile, type Geometry, type LinkedCover, type Movie } from "../../lib/api";
import { openLinkRow, setReply } from "../../lib/linkJob";
import { clock } from "../framegrab/grabCalc";
import { tableOf } from "../gallery/galleryThumbs";
import type { PosterStart } from "../poster/PosterPage";
import { frameOfSource } from "./linkSource";

/** lost รูปที่แสดงหายไปแล้ว · noSource รูปต้นฉบับหาย */
export type LinkFound = { lost: boolean; noSource: boolean };

/** ยังเช็กไม่เสร็จถือว่ารูปยังอยู่ ปุ่มจะได้ไม่จางแวบหนึ่งทุกครั้งที่เปิด */
export function useLinkFound(c: LinkedCover | undefined): LinkFound {
  const [found, setFound] = useState<{ file: boolean; source: boolean } | null>(null);
  const file = c?.file,
    source = c?.source;
  useEffect(() => {
    let live = true;
    if (!source) return;
    pairApi
      .check([file ?? source, source])
      .then(([fileOk = true, sourceOk = true]) => {
        if (live) setFound({ file: fileOk, source: sourceOk });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [file, source]);
  return { lost: found ? !found.file : false, noSource: found ? !found.source : false };
}

/** เอาปกจับคู่ฝังลงไฟล์หนัง ไปหน้าใส่โปสเตอร์พร้อมรูปกับค่าครอป · block เหตุผลที่ทำไม่ได้ */
export type CoverMerge = { block: string | null; run: () => void };

/** ค่าที่ใช้ตอนรวมเข้าไฟล์จากสำเนา รูปต้นฉบับหายแล้ว · สำเนาครอปมาแล้ว ใช้ทั้งรูป */
const WHOLE: Geometry = { rotate: 0, flip: false, mode: "original", pad: "#f6dbe5", x: 0, y: 0, w: 1, h: 1 };

export function coverMerge(
  m: Movie,
  c: LinkedCover,
  { lost, noSource }: LinkFound,
  onMerge: (path: string, image: PosterStart) => void,
): CoverMerge {
  return {
    block: m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : lost && noSource ? "หารูปไม่เจอ ต้องจับคู่ใหม่ก่อน" : null,
    run: () =>
      onMerge(m.path, noSource ? { path: c.file ?? c.source, geo: WHOLE } : { path: c.source, geo: c.geo ?? WHOLE }),
  };
}

export type LinkToolsProps = {
  m: Movie;
  /** ปกจับคู่ใบที่แสดงอยู่ */
  c: LinkedCover;
  found: LinkFound;
  onPage: (pg: Page) => void;
  removeAsk?: boolean;
  onRemoveAsked?: () => void;
};

/** ปุ่มใต้ปก ครอปละเอียด ครอป/แปลงรูป เปลี่ยนรูป เอาปกออก */
export function useLinkTools({ m, onPage, removeAsk, onRemoveAsked }: LinkToolsProps) {
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  /** full หน้าต่างครอป/แปลงรูป · precise หน้าครอปละเอียดระดับจุดภาพ */
  const [cropOpen, setCropOpen] = useState<"full" | "precise" | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  // กดเอาปกจับคู่ออกจากเมนูคลิกขวา (BUGS ข้อ 164.7) เปิดหน้าต่างยืนยันเดียวกับปุ่มในการ์ดแล้วบอกให้ล้างค่า
  const [asked, setAsked] = useState(false);
  if (asked !== !!removeAsk) {
    setAsked(!!removeAsk);
    if (removeAsk) setAsk(true);
  }
  useEffect(() => {
    if (removeAsk) onRemoveAsked?.();
  }, [removeAsk, onRemoveAsked]);
  const go = async () => {
    try {
      await openLinkRow(m.id, false);
      onPage("link");
    } catch (e) {
      toast({ kind: "bad", title: "เปิดตารางจับคู่ไม่ได้", detail: String(e) });
    }
  };
  const changeCover = async () => {
    if (changing) return;
    setChanging(true);
    try {
      const f = await pickFile("image");
      if (!f) return;
      setPicked(f);
      setCropOpen("full");
    } catch (e) {
      toast({ kind: "bad", title: "ใช้รูปนี้ไม่ได้", detail: String(e) });
    } finally {
      setChanging(false);
    }
  };
  const remove = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await linkApi.remove(m.id);
      setReply(r.reply);
      setAsk(false);
      toast({ kind: "ok", title: "เอาปกจับคู่ออกแล้ว", detail: "ไฟล์หนังกับรูปต้นฉบับไม่ถูกแตะ" });
      r.notes.forEach((n) => toast({ kind: "warn", title: "มีไฟล์ที่ไม่ได้ลบ", detail: n }));
    } catch (e) {
      toast({ kind: "bad", title: "เอาปกออกไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(false);
    }
  };
  const closeCrop = () => {
    setCropOpen(null);
    setPicked(null);
  };
  return { ask, setAsk, busy, cropOpen, setCropOpen, closeCrop, picked, changing, changeCover, remove, go };
}

/** การ์ดปกจับคู่ มาจากเฟรมไหน เปิดโฟลเดอร์ที่เก็บ */
export function useLinkCard(m: Movie, c: LinkedCover) {
  const toast = useToast();
  // ปกจากเฟรม บอกเลขเฟรมกับเวลา · รูปจากแคชไม่มีเวลาในชื่อ อ่านจากตารางเวลาเฟรมของเรื่อง (ตารางเดียวกับคลังภาพ จำไว้รอบเดียว) (BUGS ข้อ 203.77)
  const frame = frameOfSource(c.source);
  const frameKey = `${m.path}|${c.source}`;
  const [timeOf, setTimeOf] = useState<{ key: string; text: string } | null>(null);
  const frameTime = timeOf?.key === frameKey ? timeOf.text : null;
  useEffect(() => {
    let live = true;
    if (frame && !frame.time)
      tableOf(m.path).then(
        (t) => {
          const ms = t.times[frame.n];
          if (live && ms != null) setTimeOf({ key: frameKey, text: clock(ms) });
        },
        () => {},
      );
    return () => {
      live = false;
    };
  }, [c.source, m.path]); // eslint-disable-line react-hooks/exhaustive-deps
  const revealCover = async () => {
    const path = c.store === "app" ? (c.appCopy ?? c.file ?? c.source) : (c.file ?? c.source);
    if (!path) return;
    try {
      await api.revealMovie(path);
    } catch (e) {
      toast({ kind: "bad", title: "เปิดโฟลเดอร์ที่เก็บรูปไม่ได้", detail: String(e) });
    }
  };
  return { frame, frameTime, revealCover };
}
