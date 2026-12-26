/* เมนูซ้าย กาง 200 · ย่อ 64 เหลือไอคอน (ต้นแบบบรรทัด 460–489 · web-craft 6.22 ③)
   ย่ออยู่ ชี้ไอคอนแล้วขึ้นกล่องชื่อเมนูข้างไอคอนทางขวา ไม่บังเมนูอื่น · เลขนับกลายเป็นจุดชมพูที่มุมไอคอน
   ค่าย่อกางจำไว้ในการตั้งค่า (sidebarCollapsed) เปิดครั้งหน้ายังเหมือนเดิม */
import { useEffect, useRef, useState } from "react";
import { appVersion as shownVersion } from "../lib/appVersion";
/** เลขรุ่นบนจอ · ไฟล์ตั้งค่าของ npm cargo tauri บังคับเลขสามหลัก รุ่นย่อยจึงเก็บเป็น 0.10.1-1 แล้วแสดงเป็น 0.10.1.1 ตามที่พี่กันเรียก (BUGS ข้อ 153 · 22 พ.ย. 2569) */
import { IcBrand, IcCollapse } from "./icons";
import { scrollQuiet } from "./ovbar/ovCalc";
import { navItems, type NavCounts } from "./sidebar/navItems";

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
  | "tagging"
  | "poses"
  | "scene"
  | "galleryadult"
  | "encode"
  | "encshelf"
  | "encadult"
  | "encguide"
  | "compare"
  | "settings";

type Props = {
  page: Page;
  onPage: (p: Page) => void;
  collapsed: boolean;
  /** บันทึกค่าย่อเมนู เรียกหลังเมนูเลื่อนจบ · คืน Promise ที่ปฏิเสธเมื่อบันทึกไม่สำเร็จ แถบกลับค่าเดิม */
  onToggle: (next: boolean) => Promise<unknown> | void;
  /** บรรทัดท้ายเมนู · ไม่ส่ง = ไม่แสดง */
  foot?: { folders: number; totalSize: string } | null;
} & NavCounts;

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

  const items = navItems({ shelfCount, adultCount, recentCount, actressCount, checkCount, linkCount });

  // เมนูยาวเกินหน้าต่าง เปิดหน้าที่ปุ่มอยู่นอกช่อง (กดจากหน้าอื่นหรือเมาส์เลื่อนไปแล้ว) เลื่อนปุ่มนั้นเข้ามาให้เห็น (BUGS ข้อ 1065)
  // ช่องเตี้ยลงทีหลังก็เลื่อนให้อีกรอบ เช่นบรรทัดพื้นที่ใต้เมนูเพิ่งอ่านเสร็จหรือย่อหน้าต่าง ไม่งั้นปุ่มโดนตัดครึ่ง (BUGS ข้อ 1154)
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    const see = () => {
      const on = box.querySelector<HTMLElement>(".nav.on");
      if (!on) return;
      const b = box.getBoundingClientRect(),
        r = on.getBoundingClientRect();
      if (r.top < b.top) scrollQuiet(box, box.scrollTop - (b.top - r.top) - 8);
      else if (r.bottom > b.bottom) scrollQuiet(box, box.scrollTop + (r.bottom - b.bottom) + 8);
    };
    see();
    const size = new ResizeObserver(see);
    size.observe(box);
    return () => size.disconnect();
  }, [page]);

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
        <div className="navlist" data-navlist ref={list}>
          {items.map((it) => (
            <button
              key={it.id}
              type="button"
              className={"nav" + (it.sub ? " sub" : "") + (page === it.id ? " on" : "")}
              data-nav={it.id}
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
              {it.count != null && <span className={"count" + (it.count > 999 ? " long" : "")}>{it.count}</span>}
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
