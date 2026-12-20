/* จับคู่ปกแทนการฝังรูปลงไฟล์หนัง ติ๊กในการ์ดไฟล์ที่ได้ของหน้าใส่โปสเตอร์ (BUGS ข้อ 183)
   พี่กันถามว่าหน้านี้ฝังรูปหรือจับคู่ แล้วสั่ง "เราขอปุ่มติ๊กเปลี่ยนเป็นจับคู่ ตรงนี้เลยได้ไหม เเล้วปุ่ม mkv mp4 จะจางลง"
   ทางเดียวกับหน้าจับคู่ปก จับคู่รูปต้นฉบับให้หนังเรื่องนั้น (link_pair via shelf) ตั้งการครอปแบบที่เห็นในหน้านี้ (link_set_crop ใช้ Geometry ชนิดเดียวกัน)
   แล้วยืนยันเก็บรูปเฉพาะเรื่องนั้น (link_confirm ด้วยเลขเรื่อง) เก็บตามที่ตั้งในหน้าตั้งค่า ไฟล์หนังไม่ถูกเขียน
   ไฟล์ที่ไม่อยู่บนชั้นวางจับคู่ไม่ได้ ติ๊กจางพร้อมเหตุผล · ค่าติ๊กจำในเครื่อง (poster-link-on) */
import { useState } from "react";
import { linkApi } from "../../lib/api/index";
import type { PoCtx } from "./posterCtx";

const KEY = "poster-link-on";
const readOn = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

export function usePosterLink(c: PoCtx) {
  const { moviePath, movies, poster, choice, paired, toast, p } = c;
  const [linkOn, setOn] = useState(readOn);
  const setLinkOn = (v: boolean) => {
    setOn(v);
    try {
      localStorage.setItem(KEY, v ? "1" : "0");
    } catch {
      /* จำไม่ได้ก็ใช้ค่าในหน้าไป */
    }
  };
  const [linkBusy, setLinkBusy] = useState(false);
  const inLib = movies.find((m) => moviePath && m.path.toLowerCase() === moviePath.toLowerCase()) ?? null;
  /** เหตุผลที่ติ๊กไม่ได้ · null = ติ๊กได้ */
  const linkWhy =
    moviePath && !inLib
      ? "ไฟล์นี้ไม่อยู่บนชั้นวาง จึงจับคู่ปกไม่ได้"
      : choice && choice === paired
        ? "ปกนี้จับคู่กับเรื่องนี้แล้ว ครอปใหม่หรือเปลี่ยนรูปแล้วจะกดได้"
        : null;
  /** เหตุผลที่ปุ่มจับคู่กดไม่ได้ */
  const linkBlocked = !moviePath ? "ยังกดไม่ได้ ใส่ไฟล์หนังก่อน" : !choice || !poster ? "ยังกดไม่ได้ ใส่รูปโปสเตอร์ก่อน" : linkWhy;
  const linkStart = async () => {
    if (linkBusy || linkBlocked || !inLib || !poster || !choice) return;
    setLinkBusy(true);
    try {
      await linkApi.pair(inLib.id, [poster.path], "shelf");
      // ชนิดไฟล์กับคุณภาพที่เลือกในหน้าต่างครอปไปด้วย ปกที่ได้เป็นชนิดนั้น (BUGS ข้อ 203.79)
      await linkApi.setCrop(
        inLib.id,
        choice.geo.aspect === "wide" ? "wide" : "tall",
        choice.geo,
        choice.format,
        choice.quality,
      );
      const r = await linkApi.confirm(inLib.id);
      if (r.done) {
        toast({ kind: "ok", ms: 5000, title: "จับคู่ปกแล้ว ไฟล์หนังไม่ถูกแตะ", detail: inLib.name });
        // จับคู่เสร็จพาไปชั้นวาง เลือกเรื่องนั้นให้เห็นปกใหม่ทันที (BUGS ข้อ 185 "จับคู่เเล้ว นึกว่าจอนี้จะหายเเล้วเเสดงชั้นหนัง")
        if (p.onShelf) p.onShelf(inLib.id);
        else p.onPage("shelf");
      } else toast({ kind: "bad", title: "จับคู่ปกไม่สำเร็จ", detail: r.notes.join(" ") || "ลองอีกครั้ง หรือดูในหน้าจับคู่ปก" });
    } catch (e) {
      toast({ kind: "bad", title: "จับคู่ปกไม่สำเร็จ", detail: String(e) });
    } finally {
      setLinkBusy(false);
    }
  };
  return { linkOn: linkOn && !linkWhy, setLinkOn, linkWhy, linkBusy, linkBlocked, linkStart };
}
