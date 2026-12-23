// เปิดหน้าจำลองแล้วรอเมนูขึ้น ปิดการเคลื่อนไหวทั้งหน้า ไม่งั้นวัดตอนของยังเลื่อนไม่ถึงที่
export async function still(page) {
  await page.waitForSelector("[data-navlist] .nav");
  await page.addStyleTag({
    content: "*, *::before, *::after { transition: none !important; animation-duration: 0s !important; }",
  });
}
