/* ตัววางหน้าแดชบอร์ดนักแสดงลงในหน้าจริงของโปรแกรม สำหรับหน้ามอคอัป adult-dashboard.html (BUGS ข้อ 944.1)
   ใช้คอมโพเนนต์ตัวจริง src/pages/adultdash/AdultDashboard.tsx ตัวเดียวกับที่จะย้ายเข้าโปรแกรม
   ข้อมูลอ่านจากประวัติ minnano-av ที่ดึงไว้ใน test-media (ไม่ขึ้น git) จำนวนเรื่องในคลังจากผลตัวแปลงชื่อรุ่น 3 · เครื่องที่ไม่มีไฟล์ขึ้นข้อความแทน */
import { createRoot } from "react-dom/client";
import AdultDashboard from "../../src/pages/adultdash/AdultDashboard";
import type { DashActress } from "../../src/lib/actressStats";
import { loadDemo } from "../../src/pages/adultdash/demoData";

async function loadList(): Promise<DashActress[]> {
  return loadDemo();
}

/** วางหน้าแดชบอร์ดแทนเนื้อหาของ main.main ในกรอบหน้าจริง */
export async function mount(doc: Document, start?: { pick?: string; open?: string }) {
  const main = doc.querySelector("main.main");
  if (!main) return "ไม่เจอพื้นที่เนื้อหาของโปรแกรม";
  for (const c of Array.from(main.children)) (c as HTMLElement).style.display = "none";
  const host = doc.createElement("div");
  host.style.cssText = "height:100%;overflow:auto";
  main.appendChild(host);
  const list = await loadList().catch(() => []);
  if (!list.length) {
    host.textContent = "เครื่องนี้ยังไม่มีประวัตินักแสดงที่ดึงไว้ใน test-media";
    return "ไม่มีข้อมูล";
  }
  const top = [...list].sort((a, b) => b.movies - a.movies)[0]?.kanji;
  createRoot(host).render(
    <AdultDashboard list={list} photos={false} start={{ pick: start?.pick, open: start?.open === "top" ? top : start?.open }} />,
  );
  return `${list.length} คน`;
}
