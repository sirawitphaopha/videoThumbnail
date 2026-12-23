// พิสูจน์ว่า check-encode-nav.mjs แดงกับโค้ดที่พัง (BUGS ข้อ 1065) ต้องมี vite พอร์ต 1420
import { redRun } from "../lib/red-run.mjs";
const NAV = "src/components/sidebar/navItems.tsx",
  SIDE = "src/components/Sidebar.tsx",
  CSS = "src/styles/app/layout-shelfbar.css";
process.exit(
  redRun(
    ["node", "scripts/check-encode-nav.mjs"],
    [
      {
        name: "หน้าที่ยังไม่พร้อมโผล่บนเมนู",
        file: NAV,
        from: "items.filter((x) => pageReady(x.id))",
        to: "items",
        want: "สวิตช์ปกติ",
      },
      {
        name: "ปุ่มโดนบีบเมื่อเมนูยาว",
        file: CSS,
        from: "clamp(5px, calc((100vh - 926px) / 48), 9px)",
        to: "clamp(1px, calc((100vh - 926px) / 48), 9px)",
        want: "ปุ่มไม่โดนบีบ",
      },
      {
        name: "เมนูใช้แถบเลื่อนสีเทาของระบบ",
        file: "src/styles/app/layout.css",
        from: "  min-height: 0;\n  overflow-y: auto;\n  overflow-x: hidden;",
        to: "  min-height: 0;\n  overflow-y: auto;\n  overflow-x: hidden;\n  scrollbar-width: thin;",
        want: "ไม่ใช้แถบเลื่อนของระบบ",
      },
      {
        name: "รายการเมนูเลื่อนไม่ได้",
        file: "src/styles/app/layout.css",
        from: "  min-height: 0;\n  overflow-y: auto;\n  overflow-x: hidden;",
        to: "  overflow: hidden;\n  max-height: 300px;\n  pointer-events: none;",
        want: "กดถึงครบทุกปุ่ม",
      },
      {
        name: "ปุ่มของหน้าที่เปิดไม่เลื่อนเข้ามา",
        file: SIDE,
        from: "    if (!box || !on) return;\n",
        to: "    if (box || !on) return;\n",
        want: "ปุ่มเลื่อนเข้ามาให้เห็น",
      },
      {
        name: "หน้าใหม่ไม่มีช่องของตัวเอง",
        file: "src/components/AppMakePages.tsx",
        from: '{slot("encguide", late(<EncodeGuidePage />))}',
        to: "",
        want: "กดเมนู encguide",
      },
    ],
  )
    ? 1
    : 0,
);
