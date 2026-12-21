// สคริปต์ของหน้ามอคอัป adult-dashboard (BUGS ข้อ 944.1) · แยกไฟล์และโหลดด้วยชื่อใหม่ทุกครั้ง เพราะเซิร์ฟเวอร์ทดสอบไม่เฝ้าไฟล์ใน docs
// เปิดจากเซิร์ฟเวอร์ทดสอบ ใช้หน้าโปรแกรมจำลองที่ประกอบสด · เปิดจากรุ่นรวมก้อน (test-media/มอคอัปแดชบอร์ด ต่อท้ายลิงก์ ?built) ใช้หน้าที่รวมไว้แล้ว
const BUILT = new URLSearchParams(location.search).has("built");
async function drive(f) {
  const d = f.contentDocument;
  const state = f.parentElement.querySelector("[data-state]");
  // หน้าโปรแกรมโหลดไฟล์ย่อยราว 850 ไฟล์ กรอบแรกช้า กรอบถัดไปใช้แคชของกรอบแรก
  for (let i = 0; i < 600 && !d.querySelector("main.main"); i++) await new Promise((r) => setTimeout(r, 100));
  // ทางสำรอง เบราว์เซอร์จำผลโหลดไฟล์หลักที่ไม่สำเร็จไว้ตอนเซิร์ฟเวอร์เตรียมห้องสมุดใหม่ สั่งโหลดใหม่ด้วยชื่อใหม่
  if (!d.querySelector("main.main") && !BUILT) {
    const sc0 = d.createElement("script");
    sc0.type = "module";
    sc0.textContent = 'import("/src/main.tsx?mock=" + Date.now());';
    d.head.appendChild(sc0);
    for (let i = 0; i < 100 && !d.querySelector("main.main"); i++) await new Promise((r) => setTimeout(r, 100));
  }
  // โหลดตัววางในกรอบเอง ไฟล์สไตล์ของแดชบอร์ดจะได้เข้าไปอยู่ในหน้าจริง ไม่ใช่หน้านอก
  const w = f.contentWindow;
  // แบบรวมก้อน ตัววางมากับหน้าอยู่แล้ว
  if (!w.__dashMount) {
    const sc = d.createElement("script");
    sc.type = "module";
    sc.textContent = 'import { mount } from "/docs/mockups/adult-dashboard-mount.tsx?t=' + Date.now() + '"; window.__dashMount = mount;';
    d.head.appendChild(sc);
  }
  for (let i = 0; i < 300 && !w.__dashMount; i++) await new Promise((r) => setTimeout(r, 100));
  const v = f.dataset.v;
  state.textContent = w.__dashMount
    ? await w.__dashMount(d, v === "pick" ? { pick: "height" } : v === "open" ? { open: "top" } : undefined)
    : "โหลดหน้าแดชบอร์ดไม่ได้";
}
// โหลดทีละกรอบ สามกรอบพร้อมกันแย่งช่องต่อของเบราว์เซอร์ (ไปเครื่องเดียวกันได้ทีละ 6 ช่อง) จนหน้าโปรแกรมโหลดไม่ทัน
(async () => {
  for (const f of document.querySelectorAll("iframe[data-v]")) {
    await new Promise((ok) => {
      f.addEventListener("load", () => drive(f).finally(ok), { once: true });
      f.src = BUILT ? "adult-dashboard-frame.html" : "theme-live-app.html";
    });
  }
})();
