/* ไฟล์ที่เปิด แทร็กซับ วิดีโอ เพิ่มซับ แยกซับออกจากหนัง และถามก่อนเปลี่ยนไฟล์ตอนยังไม่บันทึก
   แยกจาก SubtitlePage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 8) เนื้อโค้ดยกมาทั้งก้อน */
import { useSubPageOpen } from "./useSubPageOpen";
import { extOf, MOVIE_EXT, refOf, vidOf } from "./subPageShared";
import { type ExtractItem, infoApi, mergeApi, pickFile, SUB_EXT } from "../../lib/api/index";
import { trackFrom } from "../../lib/avJob";
import { useLatestRef } from "../../lib/useLatestRef";

/** initialPath มาจากเมนูคลิกขวาของหน้าดูหนัง เปิดไฟล์นั้นให้เลย แล้วเรียก onConsumed (BUGS ข้อ 177.8) */
export type SpProps = {
  onAv: () => void;
  onSettings?: () => void;
  initialPath?: string | null;
  onConsumed?: () => void;
};

export function useSubPageFile(p: SpProps) {
  const { onAv, onSettings } = p;
  const g1 = { ...p, ...useSubPageOpen() };
  const {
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
  } = g1;
  /** เลือกแทร็กซับที่แก้ · ซับที่แก้ยังไม่บันทึกถามก่อน */
  const pickTrack = (key: string) => {
    if (key !== view) whenSaved(() => setView(key));
  };

  /** เพิ่มไฟล์วิดีโอคู่กับไฟล์ซับ (ข้อ 107) · อ่านแทร็กเสียงไว้วาดคลื่น ไฟล์ไม่ถูกแตะ */
  const setVideo = async (v: string) => {
    if (!MOVIE_EXT.includes(extOf(v))) {
      setVideoErr(`ไฟล์ .${extOf(v) || "?"} ไม่ใช่ไฟล์วิดีโอ`);
      return;
    }
    setVideoErr(null);
    try {
      const m = await mergeApi.inspect(v);
      setFile((f) => (f && !f.movie ? { ...f, video: v, ...refOf(m.tracks), vid: vidOf(m.tracks) } : f));
    } catch (e) {
      setVideoErr(`อ่านไฟล์วิดีโอไม่ได้ ${String(e)}`);
    }
  };
  /** เพิ่มไฟล์ซับคู่กับไฟล์หนังที่ใส่อยู่ ดูพร้อมภาพหนัง · ไฟล์หนังที่ไม่มีซับในตัวก็ดูได้ (พี่กันทัก "ตัวซับจะเปิดได้ที่หน้านี้เลย" กับไฟล์ที่ไม่มีซับ) */
  const addSubFile = async (sp: string) => {
    if (!SUB_EXT.includes(extOf(sp))) {
      setVideoErr(`ไฟล์ .${extOf(sp) || "?"} ไม่ใช่ไฟล์ซับ`);
      return;
    }
    setVideoErr(null);
    try {
      const f = await mergeApi.addFile(sp, null, true);
      const add = f.tracks.filter((t) => t.kind === "subtitle").map((t) => trackFrom(t));
      if (!add.length) {
        setVideoErr("ไฟล์นี้ไม่มีซับ");
        return;
      }
      setFile((x) =>
        x && x.movie
          ? { ...x, subs: [...x.subs, ...add], items: x.items ? [...x.items, ...add.map(() => null)] : x.items }
          : x,
      );
      whenSaved(() => setView(add[0].key));
    } catch (e) {
      setVideoErr(`อ่านไฟล์ซับไม่ได้ ${String(e)}`);
    }
  };
  const addSub = async () => {
    const sp = await pickFile("subtitle");
    if (sp) void addSubFile(sp);
  };
  const subRef = useLatestRef(addSubFile);
  const addVideo = async () => {
    const v = await pickFile("movie");
    if (v) void setVideo(v);
  };
  const videoRef = useLatestRef(setVideo);

  /** Export ซับหนึ่งแทร็กเป็นไฟล์ (ข้อ 108) · policy ask = ชื่อชนถามก่อน · number = ตั้งชื่อใหม่ต่อเลข · skip = ไม่ทำ */
  const doExport = async (key: string, label: string, item: ExtractItem, policy = "ask") => {
    if (!file) return;
    setExp({ key, label, item, s: "busy" });
    try {
      const r = await infoApi.extract(file.path, null, [item], [policy]);
      const st = r.states[0],
        f = r.files[0] ?? "";
      setExp(
        st === "done"
          ? { key, label, item, s: "done", file: f, pair: r.pair?.[0] }
          : st === "conflict"
            ? { key, label, item, s: "conflict", file: f }
            : st === "skipped"
              ? null
              : { key, label, item, s: "failed", err: r.error ?? "Export ไม่สำเร็จ", detail: r.detail },
      );
    } catch (e) {
      setExp({ key, label, item, s: "failed", err: String(e) });
    }
  };
  // ผลสำเร็จหายเอง ผิดพลาดกับชื่อชนค้างไว้จนกว่าจะกด (สกิล save-status)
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
    pickTrack,
    setVideo,
    addSubFile,
    addSub,
    subRef,
    addVideo,
    videoRef,
    doExport,
    onAv,
    onSettings,
    initialPath: p.initialPath ?? null,
    onConsumed: p.onConsumed,
  };
}
