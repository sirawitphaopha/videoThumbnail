/* รายการเมนูซ้ายทั้งหมด ลำดับ ชื่อ ไอคอน เลขนับ · แยกจาก Sidebar.tsx (BUGS ข้อ 1065)
   หน้าที่ยังไม่พร้อมไม่ขึ้นเมนู ดู lib/pageReady.ts */
import { pageReady } from "../../lib/pageReady";
import {
  IcAdult,
  IcBitrate,
  IcCheck,
  IcClock,
  IcDash,
  IcFrames,
  IcGallery,
  IcGraph,
  IcInfo,
  IcLike,
  IcLink,
  IcMix,
  IcPoster,
  IcSettings,
  IcShelf,
  IcSubtitle,
  IcWatch,
} from "../icons";
import { IcEncode, IcFilmRoll, IcScene } from "../icons/encode";
import { IcGuide, IcTag } from "../icons/guide";
import { IcPose } from "../icons/scene";
import type { Page } from "../Sidebar";

/** en คำอังกฤษคำเดียวใต้ไอคอนตอนเมนูพับ (BUGS ข้อ 116 พี่กันสั่ง "เพิ่มคำภาษษอังกิดตัวเล็กๆ ใต้ icon ที เเค่ 1 คำ") */
type Item = { id: Page; label: string; en: string; icon: React.ReactNode; count?: number; tip?: string; sub?: boolean };

export type NavCounts = {
  shelfCount?: number;
  adultCount?: number;
  recentCount?: number;
  actressCount?: number;
  checkCount?: number;
  /** คู่รูปปกที่รอยืนยัน */
  linkCount?: number;
};

export function navItems({ shelfCount, adultCount, recentCount, actressCount, checkCount, linkCount }: NavCounts) {
  const items: Item[] = [
    { id: "shelf", label: "ชั้นวางหนัง", en: "Shelf", icon: <IcShelf />, count: shelfCount },
    { id: "adult", label: "คลังหนังผู้ใหญ่", en: "Adult", icon: <IcAdult />, count: adultCount || undefined },
    // ของคลังหนังผู้ใหญ่เป็นเมนูย่อยใต้คลัง (BUGS ข้อ 1120.2 พี่กัน "เราจะให้ชั้นหนังผู้ใหญ่เป้นเมนูหลัก ส่วน ดึงล่าสุด นักแสดง แดชบอร์ด จะเป็นเมนุย่อย")
    {
      id: "recent",
      label: "ดึงล่าสุด",
      en: "Recent",
      icon: <IcClock size={16} />,
      count: recentCount || undefined,
      sub: true,
    },
    // ชื่อหน้าเป็น นักแสดง หน้านี้รวมนักแสดงทุกคนในคลังแล้ว ไม่ใช่แค่คนที่ชอบ (BUGS ข้อ 584.51 พี่กัน "เปลี่ยนเป้น นักแสดง เฉยๆ" "หน้านี้มันกลายเป้นรวมรายชื่อนักแสดงละ")
    {
      id: "actresses",
      label: "นักแสดง",
      en: "Actresses",
      icon: <IcLike size={16} />,
      count: actressCount || undefined,
      sub: true,
    },
    // แดชบอร์ดนักแสดง ต่อจากหน้านักแสดง (BUGS ข้อ 944.9 พี่กัน "เอาเข้าโปรเจคเลย" ยืนยันว่าเป็นเมนูในคลังหนังผู้ใหญ่)
    { id: "dashboard", label: "แดชบอร์ด", en: "Stats", icon: <IcDash size={16} />, sub: true },
    // หน้าติดแท็กฉาก (BUGS ข้อ 1229 · แผน docs/PLAN-2026-12-26-ลงมือแท็กฉาก.md)
    { id: "tagging", label: "ติดแท็ก", en: "Tag", tip: "ติดแท็กฉาก", icon: <IcTag size={16} />, sub: true },
    // เมนูท่า สมุดสะสมท่า (BUGS ข้อ 1232)
    { id: "poses", label: "ท่า", en: "Poses", tip: "ท่าที่เจอในคลังหนังผู้ใหญ่", icon: <IcPose size={16} />, sub: true },
    // หน้าดูหนังกับหน้าเฟรม ต่อจากชั้นวาง (BUGS ข้อ 170 · พี่กันเคาะ "1.1 สร้างเมนูใหม่ แต่ แตกเฟรมดูแปลกๆ ตั้งว่าเฟรมเฉยๆก็ได้" "22.1")
    { id: "watch", label: "ดูหนัง", en: "Watch", icon: <IcWatch /> },
    // ฉากที่จำไว้ เมนูย่อยใต้ดูหนัง (รายงานคุยระบบเข้ารหัสวิดีโอ ข้อ 14.16.1)
    { id: "scene", label: "ฉาก", en: "Scenes", icon: <IcScene size={16} />, sub: true },
    { id: "framegrab", label: "เฟรม", en: "Frames", icon: <IcFrames /> },
    // หน้าคลังภาพ ต่อจากเฟรม รวมเฟรมที่กดหัวใจกับที่บันทึกของทุกเรื่อง (BUGS ข้อ 191 · 202.2)
    { id: "gallery", label: "คลังภาพ", en: "Gallery", icon: <IcGallery /> },
    // ภาพของคลังหนังผู้ใหญ่แยกเป็นเมนูย่อย (ข้อ 14.9.4 พี่กันเคาะ "แยกกัน กดเปลี่ยนไปมาได้ เพราะมันเมนูย่อย")
    { id: "galleryadult", label: "ผู้ใหญ่", en: "Adult", tip: "คลังภาพผู้ใหญ่", icon: <IcAdult size={16} />, sub: true },
    { id: "poster", label: "ใส่โปสเตอร์", en: "Poster", icon: <IcPoster /> },
    // หน้าจับคู่ปก ต่อจากใส่โปสเตอร์ (พี่กันเคาะ *"แยกหน้า"* · มอคอัป docs/mockups/poster-link.html)
    {
      id: "link",
      label: "จับคู่ปก",
      en: "Link",
      icon: <IcLink />,
      count: linkCount || undefined,
      tip: linkCount ? `จับคู่ปก มีคู่รอยืนยัน ${linkCount} คู่` : undefined,
    },
    // หน้าเสียงและซับ ต่อจากใส่โปสเตอร์ (มอคอัป docs/mockups/audio-merge.html · แผนเสียงและซับ ขั้น 2)
    { id: "av", label: "เสียงและซับ", en: "Tracks", icon: <IcMix /> },
    // หน้าซับไตเติล ไว้รอ งานเต็มอยู่ ROADMAP (BUGS ข้อ 101 พี่กันสั่ง 13 พ.ย. 2569 "สร้าเมนู ซับไตเติลไว้รอด้วย")
    { id: "subtitle", label: "ซับไตเติล", en: "Subtitle", icon: <IcSubtitle /> },
    // ระบบ encode ชื่อเมนูกับเมนูย่อยตามที่พี่กันเคาะ (ข้อ 18.2.1 18.5.1 18.6.9) ต่อจากหน้าที่ทำไฟล์หนัง แคลร์ตั้งตำแหน่ง
    { id: "encode", label: "encode", en: "Encode", icon: <IcEncode size={18} /> },
    { id: "encshelf", label: "ทั่วไป", en: "Videos", tip: "ไฟล์ที่แปลง ทั่วไป", icon: <IcFilmRoll size={16} />, sub: true },
    { id: "encadult", label: "ผู้ใหญ่", en: "Adult", tip: "ไฟล์ที่แปลง ผู้ใหญ่", icon: <IcAdult size={16} />, sub: true },
    { id: "encguide", label: "คู่มือ encode", en: "Guide", icon: <IcGuide size={16} />, sub: true },
    {
      id: "check",
      label: "ตรวจไฟล์",
      en: "Check",
      icon: <IcCheck />,
      count: checkCount || undefined,
      tip: checkCount ? `ตรวจไฟล์ มี ${checkCount} เรื่องที่ควรตรวจ` : undefined,
    },
    { id: "graph", label: "กราฟเสียง", en: "Audio", icon: <IcGraph /> },
    // หน้าบิตเรตวิดีโอแบบ Bitrate Viewer (พี่กันสั่ง 9 พ.ย. 2569 "เอาใส่สักหน้านึงในโปรแกรมก่อน ค่อยย้าย")
    { id: "bitrate", label: "บิตเรต", en: "Bitrate", icon: <IcBitrate /> }, // ดูได้ทั้งวิดีโอและเสียงแล้ว (พี่กันสั่ง 10 พ.ย. 2569 เปลี่ยนชื่อ)
    // หน้า MediaInfo เปิดไฟล์ไหนก็ได้ ไม่ต้องอยู่ในชั้นวาง (BUGS ข้อ 54 พี่กันแทรก 12 พ.ย. 2569 "สร้างเเถบเมนู media infor")
    { id: "mediainfo", label: "MediaInfo", en: "Info", icon: <IcInfo /> },
    // คู่มือ MediaInfo เมนูย่อยเยื้องใต้เมนูแม่ (BUGS ข้อ 1038.3 พี่กันสั่ง "เธอสร้างเมนุย่อยออกมาที")
    { id: "miguide", label: "คู่มือ MediaInfo", en: "Guide", icon: <IcGuide size={16} />, sub: true },
    { id: "settings", label: "ตั้งค่า", en: "Settings", icon: <IcSettings /> },
  ];
  return items.filter((x) => pageReady(x.id));
}
