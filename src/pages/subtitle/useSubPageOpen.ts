/* ค่าที่หน้าซับจำ กับเปิดไฟล์ (แยกจาก useSubPageFile.ts BUGS ข้อ 1194) */
import { useState } from "react";
import { type Exp, extOf, type Loaded, MOVIE_EXT, refOf, vidOf } from "./subPageShared";
import { usePageActive, usePageActiveRef } from "../../lib/pageActive";
import { flushPad } from "../../components/subedit/PadView";
import { getSubEdit } from "../../lib/subEdit";
import { infoApi, mergeApi, pickFile, SUB_EXT } from "../../lib/api/index";
import { trackFrom } from "../../lib/avJob";
import { useLatestRef } from "../../lib/useLatestRef";
import type { SpProps } from "./useSubPageFile";

/** ค่าที่หน้าจำ กับเปิดไฟล์ */
export function useSubPageOpen() {
  const [file, setFile] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const [videoErr, setVideoErr] = useState<string | null>(null);
  const [exp, setExp] = useState<Exp | null>(null);
  const [subTab, setSubTab] = useState<"aeg" | "long" | "pad">("aeg");
  /** งานที่ทำกับซับรูป ดูซับ หรือ OCR เป็นตัวหนังสือ (แผน OCR ขั้น 11 · ข้อ 143 ㉔) */
  const [imgMode, setImgMode] = useState<"view" | "ocr" | "edit">("view");
  const pageOn = usePageActiveRef();
  const active = usePageActive();
  /** ช่องในแถบชื่อโปรแกรม แถวบนเดิมของหน้านี้ย้ายขึ้นไปทั้งแถว (BUGS ข้อ 149 พี่กันสั่ง "ย้ายขึ้นไป เเถบนี้" แล้ว "ย้ายขึ้นไปบนสุดให้หมด") */
  const [ttl] = useState(() => document.querySelector<HTMLElement>("[data-ttl-slot]"));
  /** งานที่รอถามก่อน เพราะซับที่แก้ยังไม่บันทึก · busy ระหว่างบันทึก */
  const [guard, setGuard] = useState<{ go: () => void; busy: boolean; err: string | null } | null>(null);
  /** ซับที่แก้ยังไม่บันทึก ถามก่อนเปลี่ยนแทร็กหรือเปิดไฟล์อื่น · ไม่มีอะไรค้างทำเลย */
  // ใส่ที่พิมพ์ค้างในแบบ notepad ลงเอกสารก่อนเช็ก ที่พิมพ์ภายในครึ่งวินาทีสุดท้ายยังไม่นับว่าแก้ (ผู้ช่วยตรวจทาน F8)
  const whenSaved = (go: () => void) => {
    void flushPad().then(() => {
      if (getSubEdit().dirty) setGuard({ go, busy: false, err: null });
      else go();
    });
  };

  const openNow = async (p: string) => {
    const ext = extOf(p),
      movie = MOVIE_EXT.includes(ext);
    if (!movie && !SUB_EXT.includes(ext)) {
      setErr(`ไฟล์ .${ext || "?"} ไม่ใช่ไฟล์หนังหรือไฟล์ซับ`);
      return;
    }
    setErr(null);
    setView(null);
    setVideoErr(null);
    setExp(null);
    setBusy(p);
    try {
      if (movie) {
        const m = await mergeApi.inspect(p);
        const subs = m.tracks.filter((t) => t.kind === "subtitle").map((t) => trackFrom(t));
        setFile({ path: p, movie: true, subs, video: null, ...refOf(m.tracks), items: null, vid: vidOf(m.tracks) });
        if (subs.length) setView(subs[0].key); // ตัวดูซับแสดงในหน้าเลย เริ่มที่ซับแรก
        // ชิ้นที่ Export ได้ อ่านจาก MediaInfo แบบหน้าเสียงและซับ · ซับที่ n ในตาราง = Text #n ของ MediaInfo
        infoApi.mediaInfo(p).then(
          (r) => {
            const texts = r.sections.filter((s) => s.kind === "text");
            const items = subs.map((_, i) => {
              const s = texts[i];
              return s?.ext ? { kind: "text", nth: i + 1, ext: s.ext, lang: s.lang, name: null } : null;
            });
            setFile((f) => (f && f.path === p ? { ...f, items } : f));
          },
          () => setFile((f) => (f && f.path === p ? { ...f, items: subs.map(() => null) } : f)),
        );
      } else {
        const f = await mergeApi.addFile(p, null, true);
        const subs = f.tracks.filter((t) => t.kind === "subtitle").map((t) => trackFrom(t));
        setFile({ path: p, movie: false, subs, video: null, ref: null, refIdx: null, items: null, vid: null });
        if (subs.length) setView(subs[0].key); // ตัวดูซับแสดงในหน้าเลย
      }
    } catch (e) {
      setErr(`อ่านไฟล์ไม่ได้ ${String(e)}`);
    } finally {
      setBusy(null);
    }
  };
  const open = (p: string) => whenSaved(() => void openNow(p));
  const pick = async () => {
    const p = await pickFile("subtitle");
    if (p) open(p);
  };
  const openRef = useLatestRef(open);
  const fileRef = useLatestRef(file);
  const viewRef = useLatestRef(view);
  return {
    file,
    setFile,
    busy,
    setBusy,
    err,
    setErr,
    over,
    setOver,
    view,
    setView,
    videoErr,
    setVideoErr,
    exp,
    setExp,
    subTab,
    setSubTab,
    imgMode,
    setImgMode,
    pageOn,
    active,
    ttl,
    guard,
    setGuard,
    whenSaved,
    openNow,
    open,
    pick,
    openRef,
    fileRef,
    viewRef,
  };
}
export type Sf1 = SpProps & ReturnType<typeof useSubPageOpen>;
