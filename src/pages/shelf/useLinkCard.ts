/* การทำงานของการ์ดปกจับคู่ เช็กว่ารูปยังอยู่ เปลี่ยนรูป เปิดที่เก็บ เอาปกออก · แยกจาก Detail.tsx (BUGS ข้อ 739) */
import { useEffect, useState } from "react";
import { useToast } from "../../components/Toasts";
import type { Page } from "../../components/Sidebar";
import { api, linkApi, pairApi, pickFile, type LinkedCover, type Movie } from "../../lib/api";
import { openLinkRow, setReply } from "../../lib/linkJob";
import { clock } from "../framegrab/grabCalc";
import { tableOf } from "../gallery/galleryThumbs";
import { frameOfSource } from "./linkSource";

export type LinkCardProps = {
  m: Movie;
  /** ปกจับคู่ใบที่แสดงอยู่ */
  c: LinkedCover;
  onPage: (pg: Page) => void;
  removeAsk?: boolean;
  onRemoveAsked?: () => void;
};

export function useLinkCard({ m, c, onPage, removeAsk, onRemoveAsked }: LinkCardProps) {
  const toast = useToast();
  const [found, setFound] = useState<{ file: boolean; source: boolean } | null>(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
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
  const shownFile = c.file ?? c.source;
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
  useEffect(() => {
    let live = true;
    pairApi
      .check([shownFile, c.source])
      .then(([file = true, source = true]) => {
        if (live) setFound({ file, source });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [shownFile, c.source]);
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
      setCropOpen(true);
    } catch (e) {
      toast({ kind: "bad", title: "ใช้รูปนี้ไม่ได้", detail: String(e) });
    } finally {
      setChanging(false);
    }
  };
  const revealCover = async () => {
    const path = c.store === "app" ? (c.appCopy ?? c.file ?? c.source) : (c.file ?? c.source);
    if (!path) return;
    try {
      await api.revealMovie(path);
    } catch (e) {
      toast({ kind: "bad", title: "เปิดโฟลเดอร์ที่เก็บรูปไม่ได้", detail: String(e) });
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
  const lost = found ? !found.file : false;
  const noSource = found ? !found.source : false;
  const mergeBlock = m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : lost && noSource ? "หารูปไม่เจอ ต้องจับคู่ใหม่ก่อน" : null;
  const cropBlock = noSource ? "หารูปต้นฉบับไม่เจอ ครอปใหม่ไม่ได้ กดเปลี่ยนรูปแทน" : null;
  const closeCrop = () => {
    setCropOpen(false);
    setPicked(null);
  };
  return {
    frame,
    frameTime,
    shownFile,
    lost,
    noSource,
    mergeBlock,
    cropBlock,
    ask,
    setAsk,
    busy,
    cropOpen,
    setCropOpen,
    closeCrop,
    picked,
    changing,
    changeCover,
    revealCover,
    remove,
    go,
  };
}
