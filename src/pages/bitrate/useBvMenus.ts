/* เมนูกับดรอปดาวน์เลือกแทร็กของบิตเรตแบบเดิม เปิดปิด วางพอดีจอ กล่องคำอธิบาย ไฟล์ล่าสุด
   แยกจาก useBvState.ts ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) เนื้อโค้ดเดิม */
import { useCallback, useRef, useState } from "react";
import { useClickOutside, useEscClose } from "../../lib/popup";
import { useDropPlacement, useSideFit } from "../../lib/popupFit";
import { recentList } from "./classicParts";

export function useBvMenus() {
  const [menu, setMenu] = useState(false);
  const [recent, setRecent] = useState<string[]>(recentList);
  /** คำอธิบายของแถวเมนูที่ชี้อยู่ · why คือเหตุผลที่แถวนั้นกดไม่ได้ */
  const [desc, setDesc] = useState<{ d: string; why?: string } | null>(null);
  const menuWrap = useRef<HTMLDivElement>(null);
  const menuPanel = useRef<HTMLDivElement>(null);
  const place = useDropPlacement(menu, menuWrap, menuPanel);
  const side = useSideFit(menu, menuWrap, menuPanel, "left");
  useEscClose(menu, () => setMenu(false));
  // เมนูปิดแล้วล้างคำอธิบายในรอบวาดเดียวกัน เปิดใหม่ไม่เห็นของเก่าค้าง
  const [menuWas, setMenuWas] = useState(menu);
  if (menu !== menuWas) {
    setMenuWas(menu);
    if (!menu) setDesc(null);
  }
  /** ดรอปดาวน์เลือกแทร็กข้างปุ่มแบบชั้นหนัง (BUGS ข้อ 83 · เดิมเลือกได้ในเมนูอย่างเดียว) */
  const [trkOpen, setTrkOpen] = useState(false);
  const trkWrap = useRef<HTMLDivElement>(null),
    trkPanel = useRef<HTMLDivElement>(null);
  const trkPlace = useDropPlacement(trkOpen, trkWrap, trkPanel);
  const trkSide = useSideFit(trkOpen, trkWrap, trkPanel, "right");
  useEscClose(trkOpen, () => setTrkOpen(false));
  const closeTrk = useCallback(() => setTrkOpen(false), []);
  useClickOutside(trkOpen, trkWrap, closeTrk);
  const closeMenu = useCallback(() => setMenu(false), []);
  useClickOutside(menu, menuWrap, closeMenu);
  return {
    desc,
    setDesc,
    menu,
    setMenu,
    recent,
    setRecent,
    menuWrap,
    menuPanel,
    place,
    side,
    trkOpen,
    setTrkOpen,
    trkWrap,
    trkPanel,
    trkPlace,
    trkSide,
    closeTrk,
    closeMenu,
  };
}
