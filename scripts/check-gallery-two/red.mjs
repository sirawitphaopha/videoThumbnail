// แบบที่ทำพังเพื่อพิสูจน์ว่า check-gallery-two.mjs แดงจริง · file from to แก้จุดเดียวในชุดที่รวม css กับ script ใส่หลังเปิดหน้า
const HOME = "gallery/galleryHome.ts",
  UNSPLIT = { file: HOME, from: "if (sceneScope(s, m, rules) !== home) return [];", to: "" };
const LEAK = "คลังผู้ใหญ่โผล่";
export const galleryCases = [
  {
    name: "รายการของเรื่องยังอ่านไม่ถึงภาพใหม่ ทิ้งคำขอไปเลย",
    file: "src/pages/gallery/GalleryPage.tsx",
    from: "if (!it && data.coming(jump)) return;",
    to: "",
    scene: "ทำแล้วไปดูแล้วกลับ",
    want: "พาไปที่ภาพที่เพิ่งทำ",
  },
  {
    name: "ฉากของเรื่องใหม่โดนเรื่องที่เปิดค้างอยู่รับไป",
    file: "src/pages/scene/useScenePage.ts",
    from: "const want = wantRef.current?.path === path ? wantRef.current : null;",
    to: "const want = wantRef.current;",
    scene: "ทำแล้วไปดูแล้วกลับ",
    want: "ทำไม่จบ",
  },
  {
    name: "ไปคลังภาพแล้วหน้าต่างทำภาพเคลื่อนไหวไม่ปิด",
    file: "src/pages/scene/ScenePage.tsx",
    from: "onGallery={leave(pg.closeAnim, go.onGallery)}",
    to: "onGallery={go.onGallery}",
    scene: "ทำแล้วไปดูแล้วกลับ",
    want: "ไม่ค้างอยู่ในหน้าฉาก",
  },
  { name: "ฉากไม่แยกคลัง", ...UNSPLIT, scene: "จำนวน", want: LEAK },
  { name: "ฉากไม่แยกคลังตอนโหลดช้า", ...UNSPLIT, scene: "โหลดช้า", want: LEAK },
  { name: "ฉากไม่แยกคลังตอนสลับเร็ว", ...UNSPLIT, scene: "สลับเร็ว", want: LEAK },
  {
    name: "ปุ่มเลยขอบหน้า",
    css: `[data-gal-kind="scene"] { position: relative; left: 3000px; }`,
    scene: "หน้าตา 1280",
    want: "ไม่มีปุ่มเลยขอบหน้า",
  },
  {
    name: "ปุ่มกรองไม่มีไอคอน",
    css: `[data-gal-kind] svg { visibility: hidden; display: none; }`,
    scene: "แท็ก",
    want: "ไอคอนครบทุกจุด",
  },
];
