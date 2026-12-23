// พิสูจน์ว่า check-shelf-narrow.mjs แดงกับโค้ดที่พัง (BUGS ข้อ 1067) ต้องมี vite พอร์ต 1420
import { redRun } from "../lib/red-run.mjs";
const CSS = "src/styles/app/layout-bars.css";
process.exit(
  redRun(
    ["node", "scripts/check-shelf-narrow.mjs"],
    [
      {
        name: "ปุ่มกรองไม่เปลี่ยนเป็นดรอปดาวน์",
        file: CSS,
        from: "@container (max-width: 372px)",
        to: "@container (max-width: 10px)",
        want: "กว้าง 1024 ปุ่มกรอง",
      },
      {
        name: "แถบล่างไม่ย่อความหมายเครื่องหมาย",
        file: CSS,
        from: "@media (max-width: 1159px)",
        to: "@media (max-width: 10px)",
        want: "กว้าง 1024 แถบล่าง",
      },
    ],
  )
    ? 1
    : 0,
);
