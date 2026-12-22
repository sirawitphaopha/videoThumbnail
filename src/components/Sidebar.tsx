/* เมนูซ้าย กาง 200 · ย่อ 64 เหลือไอคอน (ต้นแบบบรรทัด 460–489 · web-craft 6.22 ③)
   ย่ออยู่ ชี้ไอคอนแล้วขึ้นกล่องชื่อเมนูข้างไอคอนทางขวา ไม่บังเมนูอื่น · เลขนับกลายเป็นจุดชมพูที่มุมไอคอน
   ค่าย่อกางจำไว้ในการตั้งค่า (sidebarCollapsed) เปิดครั้งหน้ายังเหมือนเดิม */
import { useRef, useState } from "react";
import { appVersion as shownVersion } from "../lib/appVersion";
/** เลขรุ่นบนจอ · ไฟล์ตั้งค่าของ npm cargo tauri บังคับเลขสามหลัก รุ่นย่อยจึงเก็บเป็น 0.10.1-1 แล้วแสดงเป็น 0.10.1.1 ตามที่พี่กันเรียก (BUGS ข้อ 153 · 22 พ.ย. 2569) */
import {
  IcAdult,
  IcClock,
  IcDash,
  IcFrames,
  IcGallery,
  IcLike,
  IcWatch,
  IcBitrate,
  IcBrand,
  IcCheck,
  IcCollapse,
  IcGraph,
  IcInfo,
  IcLink,
  IcMix,
  IcSubtitle,
  IcPoster,
  IcSettings,
  IcShelf,
} from "./icons";
import { IcGuide } from "./icons/guide";

export type Page =
  | "shelf"
  | "adult"
  | "recent"
  | "actresses"
  | "dashboard"
  | "watch"
  | "framegrab"
  | "gallery"
  | "poster"
  | "link"
  | "av"
  | "subtitle"
  | "check"
  | "graph"
  | "bitrate"
  | "mediainfo"
  | "miguide"
  | "settings";

/** en คำอังกฤษคำเดียวใต้ไอคอนตอนเมนูพับ (BUGS ข้อ 116 พี่กันสั่ง "เพิ่มคำภาษษอังกิดตัวเล็กๆ ใต้ icon ที เเค่ 1 คำ") */
type Item = { id: Page; label: string; en: string; icon: React.ReactNode; count?: number; tip?: string; sub?: boolean };

type Props = {
  page: Page;
  onPage: (p: Page) => void;
  collapsed: boolean;
  /** บันทึกค่าย่อเมนู เรียกหลังเมนูเลื่อนจบ · คืน Promise ที่ปฏิเสธเมื่อบันทึกไม่สำเร็จ แถบกลับค่าเดิม */
  onToggle: (next: boolean) => Promise<unknown> | void;
  shelfCount?: number;
  adultCount?: number;
  recentCount?: number;
  actressCount?: number;
  checkCount?: number;
  /** คู่รูปปกที่รอยืนยัน */
  linkCount?: number;
  /** บรรทัดท้ายเมนู · ไม่ส่ง = ไม่แสดง */
  foot?: { folders: number; totalSize: string } | null;
};

export default function Sidebar({
  page,
  onPage,
  collapsed: saved,
  onToggle,
  shelfCount,
  adultCount,
  recentCount,
  actressCount,
  checkCount,
  linkCount,
  foot,
}: Props) {
  // กดย่อขยายแล้วเปลี่ยนเฉพาะแถบเมนู ไม่ให้โปรแกรมหลักวาดใหม่ทุกหน้าระหว่างเมนูเลื่อน บันทึกค่าตั้งหลังเลื่อนจบ 320 ms
  // (BUGS ข้อ 203.67 "ตอนกดยุบขยายมัน lag มากๆ" เดิมทุกหน้าที่เปิดค้างวาดใหม่สามรอบระหว่างเลื่อน เฟรมช้าสุด 150 ถึง 267 ms)
  const [collapsed, setCollapsed] = useState(saved);
  // ค่าตั้งเปลี่ยนจากที่อื่น ตามค่านั้นตอนวาด ไม่ต้องรอ effect วาดซ้ำอีกรอบ (oxlint set-state-in-effect · BUGS ข้อ 970)
  const [prevSaved, setPrevSaved] = useState(saved);
  if (saved !== prevSaved) {
    setPrevSaved(saved);
    setCollapsed(saved);
  }
  const saveT = useRef(0);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    window.clearTimeout(saveT.current);
    saveT.current = window.setTimeout(() => {
      void Promise.resolve(onToggle(next)).catch(() => setCollapsed(saved));
    }, 320);
  };
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);

  const items: Item[] = [
    { id: "shelf", label: "ชั้นวางหนัง", en: "Shelf", icon: <IcShelf />, count: shelfCount },
    { id: "adult", label: "คลังหนังผู้ใหญ่", en: "Adult", icon: <IcAdult />, count: adultCount || undefined },
    { id: "recent", label: "ดึงล่าสุด", en: "Recent", icon: <IcClock />, count: recentCount || undefined },
    // ชื่อหน้าเป็น นักแสดง หน้านี้รวมนักแสดงทุกคนในคลังแล้ว ไม่ใช่แค่คนที่ชอบ (BUGS ข้อ 584.51 พี่กัน "เปลี่ยนเป้น นักแสดง เฉยๆ" "หน้านี้มันกลายเป้นรวมรายชื่อนักแสดงละ")
    { id: "actresses", label: "นักแสดง", en: "Actresses", icon: <IcLike />, count: actressCount || undefined },
    // แดชบอร์ดนักแสดง ต่อจากหน้านักแสดง (BUGS ข้อ 944.9 พี่กัน "เอาเข้าโปรเจคเลย" ยืนยันว่าเป็นเมนูในคลังหนังผู้ใหญ่)
    { id: "dashboard", label: "แดชบอร์ด", en: "Stats", icon: <IcDash /> },
    // หน้าดูหนังกับหน้าเฟรม ต่อจากชั้นวาง (BUGS ข้อ 170 · พี่กันเคาะ "1.1 สร้างเมนูใหม่ แต่ แตกเฟรมดูแปลกๆ ตั้งว่าเฟรมเฉยๆก็ได้" "22.1")
    { id: "watch", label: "ดูหนัง", en: "Watch", icon: <IcWatch /> },
    { id: "framegrab", label: "เฟรม", en: "Frames", icon: <IcFrames /> },
    // หน้าคลังภาพ ต่อจากเฟรม รวมเฟรมที่กดหัวใจกับที่บันทึกของทุกเรื่อง (BUGS ข้อ 191 · 202.2)
    { id: "gallery", label: "คลังภาพ", en: "Gallery", icon: <IcGallery /> },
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

  const showTip = (e: React.SyntheticEvent<HTMLElement>, text: string) => {
    if (!collapsed) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ text, x: r.right + 10, y: r.top + r.height / 2 });
  };
  const hideTip = () => setTip(null);

  return (
    /* กรอบนอกเปลี่ยนความกว้างทันที เนื้อหาจัดแถวครั้งเดียวตอนกด · แถบเมนูข้างในค่อย ๆ เลื่อนทับ */
    <div className={"sidewrap" + (collapsed ? " mini" : "")}>
      <aside className={"side" + (collapsed ? " mini-nav" : "")} data-navbar role="navigation" aria-label="เมนูหลัก">
        <div className="brand">
          <IcBrand />
          <span className="navtxt">Medikammer</span>
        </div>
        {/* รายการเมนูเลื่อนได้ในตัวเมื่อหน้าต่างเตี้ย ส่วนท้าย (พื้นที่ ปุ่มย่อเมนู เลขรุ่น) ตรึงล่างไม่โดนตัด (BUGS ข้อ 203.66) */}
        <div className="navlist" data-navlist>
          {items.map((it) => (
            <button
              key={it.id}
              type="button"
              className={"nav" + (it.sub ? " sub" : "") + (page === it.id ? " on" : "")}
              aria-current={page === it.id ? "page" : undefined}
              aria-label={it.tip ?? it.label}
              onClick={() => onPage(it.id)}
              onMouseEnter={(e) => showTip(e, it.tip ?? it.label)}
              onMouseLeave={hideTip}
              onFocus={(e) => showTip(e, it.tip ?? it.label)}
              onBlur={hideTip}
            >
              {it.icon}
              <span className="navtxt">{it.label}</span>
              <span className="naven" aria-hidden="true">
                {it.en}
              </span>
              {it.count != null && <span className="count">{it.count}</span>}
            </button>
          ))}
        </div>
        {foot && (
          <div className="foot">
            โฟลเดอร์หนัง {foot.folders} โฟลเดอร์
            <br />
            ใช้พื้นที่รวม <span className="nw">{foot.totalSize}</span>
          </div>
        )}
        <button
          type="button"
          className="nav navtoggle"
          aria-label={collapsed ? "ขยายเมนู" : "ย่อเมนู"}
          aria-expanded={!collapsed}
          onClick={() => {
            hideTip();
            toggle();
          }}
          onMouseEnter={(e) => showTip(e, "ขยายเมนู")}
          onMouseLeave={hideTip}
        >
          <IcCollapse />
          <span className="navtxt">{collapsed ? "ขยายเมนู" : "ย่อเมนู"}</span>
          <span className="naven" aria-hidden="true">
            Expand
          </span>
        </button>
        <div className="navver" title={"Medikammer รุ่น " + shownVersion} data-version>
          v{shownVersion}
        </div>
        {tip && (
          <div className="navtip" role="tooltip" style={{ left: tip.x, top: tip.y, translate: "0 -50%" }}>
            {tip.text}
          </div>
        )}
      </aside>
    </div>
  );
}
