/* รายการเมนูคลิกขวาทั้งโปรแกรม เมนูละก้อน รหัส ชื่อ และข้อ · เมนูใหม่เพิ่มที่นี่
   แยกจาก ctxMenus.ts ตอนแบ่งไฟล์ (BUGS ข้อ 841) ข้อความกับลำดับเดิม */
import { L } from "./ctxLabels";
import { pageReady } from "./pageReady";

/** note หมายเหตุที่ไม่ได้อยู่ในเมนูจริง เช่นข้อที่ขึ้นเฉพาะบางตอน หน้าตั้งค่าเขียนไว้นอกตัวอย่างเมนูพร้อมลูกศรชี้ (BUGS ข้อ 203.54.1) */
/** lock เหตุผลที่ซ่อนข้อนี้ไม่ได้ เป็นทางเดียวของงานนั้น · subs คำอธิบายข้อย่อย ไม่ส่งใช้ชื่อข้อย่อยจากเมนูจริง (BUGS ข้อ 286.2) */
export type MenuItemDef = { id: string; label: string; note?: string; lock?: string; subs?: string };
export type MenuDef = { id: string; title: string; where: string; items: MenuItemDef[] };

/** ข้อใส่คิว encode ขึ้นเมื่อหน้า encode พร้อมแล้ว (pageReady.ts) */
const encodeItem = (key: "encode" | "encodeN"): MenuItemDef[] =>
  pageReady("encode") ? [{ id: "encode", label: L(key) }] : [];

/** ชั้นวางกับคลังหนังผู้ใหญ่ */
const SHELF: MenuDef[] = [
  {
    id: "shelf",
    title: "หนังบนชั้นวาง",
    where: "คลิกขวาที่ปกหรือแถวในตารางของชั้นวาง",
    items: [
      // ลำดับเดียวกับเมนูจริงใน MovieMenu.tsx เรียงเป็นพวก (BUGS ข้อ 891)
      // ย้ายเรื่องระหว่างชั้นวางปกติกับคลังหนังผู้ใหญ่ ติดป้าย ไม่ย้ายไฟล์ (BUGS ข้อ 365.5) · ข้อของคลังหนังผู้ใหญ่ที่ Gemini เพิ่ม (ROADMAP ข้อ 20) ลงทะเบียนให้หน้าตั้งค่าซ่อนได้
      { id: "watch", label: L("watch"), subs: "ต่อจากที่ค้าง ตั้งแต่ต้น" },
      { id: "play", label: L("play") },
      { id: "playWith", label: L("playWith"), subs: "โปรแกรมเล่นหนังอื่นในเครื่อง" },
      { id: "grab", label: L("grab") },
      { id: "sheet", label: L("sheet") },
      { id: "poster", label: L("poster") },
      { id: "oldCover", label: L("oldCover"), note: "ขึ้นเฉพาะไฟล์ MKV กดได้เมื่อมีปกเดิมที่เก็บไว้ตอนเปลี่ยนโปสเตอร์" },
      { id: "recrop", label: L("recrop") },
      { id: "rechange", label: L("rechange") },
      { id: "unlink", label: L("unlink") },
      { id: "link", label: L("link") },
      { id: "coverPick", label: L("coverPick") },
      { id: "javDownloadCover", label: L("javDownloadCover"), note: "ขึ้นในคลังหนังผู้ใหญ่" },
      { id: "javExportPng", label: L("javExportPng"), note: "ขึ้นในคลังหนังผู้ใหญ่" },
      { id: "check", label: L("check") },
      { id: "info", label: L("info") },
      { id: "graph", label: L("graph") },
      { id: "bitrate", label: L("bitrate") },
      { id: "av", label: L("av") },
      ...encodeItem("encode"),
      ...(pageReady("tagging")
        ? [
            { id: "tagging", label: L("tagging"), note: "ขึ้นในคลังหนังผู้ใหญ่" },
            { id: "aiHint", label: L("aiHint"), note: "ขึ้นในคลังหนังผู้ใหญ่" },
          ]
        : []),
      { id: "compare", label: L("compareFrames") },
      { id: "actress", label: L("actressPage"), note: "ขึ้นเมื่อเรื่องนั้นมีชื่อนักแสดง" },
      { id: "javBatch", label: L("javBatch"), note: "ขึ้นในคลังหนังผู้ใหญ่" },
      { id: "javWeb", label: L("javWeb"), note: "ขึ้นในคลังหนังผู้ใหญ่" },
      { id: "javSites", label: L("javSites"), note: "ขึ้นในคลังหนังผู้ใหญ่" },
      { id: "rate", label: L("rate") },
      { id: "rename", label: L("rename") },
      { id: "javRename", label: L("javRename"), note: "ขึ้นในคลังหนังผู้ใหญ่" },
      { id: "copyName", label: L("copyName") },
      { id: "copyPath", label: L("copyPath") },
      { id: "reveal", label: L("reveal") },
      { id: "toRegular", label: L("toRegular"), note: "ขึ้นในคลังหนังผู้ใหญ่" },
      { id: "toAdult", label: L("toAdult"), note: "ขึ้นในชั้นวางหนังปกติ" },
    ],
  },
  // ช่องรหัสในหน้าต่างดึงข้อมูลจากรหัส คัดลอก วาง แกะใหม่ (BUGS ข้อ 584.8 พี่กัน "รหัสที่แกะได้ ต้องแก้ไขได้ คลิกขวาคัดลอกได้")
  {
    id: "javTag",
    title: "ชิปแท็กในรายละเอียดหนัง",
    where: "คลิกขวาที่ชิปแท็กในแผงรายละเอียดหนังของคลังหนังผู้ใหญ่",
    items: [
      { id: "filter", label: L("tagFilter") },
      { id: "merge", label: L("tagMerge") },
      { id: "hideAll", label: L("tagHideAll") },
      { id: "hideHere", label: L("tagHideHere"), note: "ขึ้นกับแท็กที่มาจากเว็บ" },
      { id: "removeMine", label: L("tagRemoveMine"), note: "ขึ้นกับแท็กที่ใส่เอง" },
    ],
  },
  {
    id: "javCode",
    title: "ช่องรหัสที่แกะได้",
    where: "คลิกขวาที่ช่องรหัสในหน้าต่างดึงข้อมูลจากรหัส",
    items: [
      { id: "copyCode", label: L("copyCode") },
      { id: "pasteCode", label: L("pasteCode") },
      { id: "reparseCode", label: L("reparseCode") },
    ],
  },
  {
    id: "jav-actress-chip",
    title: "ชื่อนักแสดงในแผงรายละเอียด",
    where: "คลิกขวาที่ชื่อนักแสดงในการ์ดข้อมูลหนัง",
    items: [
      { id: "open", label: L("actressPage") },
      { id: "heart", label: L("actressFav"), note: `สลับเป็น ${L("actressUnfav")} เมื่อกดหัวใจไว้แล้ว` },
    ],
  },
  {
    id: "shelfMulti",
    title: "หนังหลายเรื่องบนชั้นวาง",
    where: "กด Ctrl ค้างแล้วคลิกเลือกหลายเรื่อง หรือกดปุ่มเลือกหลายเรื่องในคลังหนังผู้ใหญ่ จากนั้นคลิกขวาที่เรื่องที่เลือก",
    items: [
      { id: "check", label: L("check2") },
      { id: "checkFull", label: L("checkFull") },
      ...encodeItem("encodeN"),
      { id: "javBatch", label: L("javBatch"), note: "ขึ้นในคลังหนังผู้ใหญ่" },
      ...(pageReady("tagging") ? [{ id: "aiHint", label: L("aiHint"), note: "ขึ้นในคลังหนังผู้ใหญ่" }] : []),
      { id: "compare", label: L("compareFrames"), note: "ขึ้นเมื่อเลือกไม่เกินสี่เรื่อง" },
      { id: "rate", label: L("rate") },
      { id: "copyPath", label: L("copyPath") },
      { id: "copyName", label: L("copyName") },
      { id: "clear", label: L("clear") },
    ],
  },
];

/** รายการล่าสุด คิวงาน ตรวจไฟล์ จับคู่ปก */
const WORK: MenuDef[] = [
  {
    id: "encShelf",
    title: "ไฟล์ที่แปลงแล้ว",
    where: "คลิกขวาที่ปกหรือแถวในหน้าไฟล์ที่แปลง ใต้เมนู encode",
    items: [
      { id: "play", label: L("play2") },
      { id: "folder", label: L("reveal") },
      { id: "bitrate", label: L("bitrate") },
      { id: "info", label: L("info") },
      { id: "shelf", label: L("madeUp"), note: `สลับเป็น ${L("madeDown")} เมื่ออยู่บนชั้นแล้ว` },
      { id: "use", label: L("madeUse") },
      { id: "compare", label: L("compareFrames") },
      { id: "again", label: L("madeAgain") },
      { id: "forget", label: L("forget") },
      { id: "trash", label: L("madeTrash") },
    ],
  },
  {
    id: "recent",
    title: "รายการเปิดล่าสุดของหน้ากราฟเสียง",
    where: "คลิกขวาที่ไฟล์ในรายการเปิดล่าสุด",
    items: [
      { id: "open", label: L("open") },
      { id: "bitrate", label: L("bitrate") },
      { id: "convert", label: L("convert") },
      { id: "reveal", label: L("reveal") },
      { id: "copyPath", label: L("copyPath") },
      { id: "forget", label: L("forget") },
    ],
  },
  {
    id: "queue",
    title: "คิวแปลงเสียง",
    where: "คลิกขวาที่แถวในคิวแปลงเสียง",
    items: [
      { id: "graphSrc", label: L("graphSrc") },
      { id: "graphOut", label: L("graphOut") },
      { id: "compare", label: L("compare") },
      { id: "revealOut", label: L("revealOut") },
      { id: "copyPath", label: L("copyPath2") },
      { id: "remove", label: L("remove") },
    ],
  },
  {
    id: "checkRow",
    title: "ตารางหน้าตรวจไฟล์",
    where: "คลิกขวาที่แถวในตารางของหน้าตรวจไฟล์",
    items: [
      { id: "quick", label: L("quick") },
      { id: "full", label: L("full") },
      { id: "play", label: L("play2") },
      { id: "graph", label: L("graph") },
      { id: "info", label: L("info") },
      { id: "reveal", label: L("reveal") },
      { id: "copyPath", label: L("copyPath") },
    ],
  },
  {
    id: "linkRow",
    title: "ตารางจับคู่ปก",
    where: "คลิกขวาที่แถวในตารางตรวจผลของหน้าจับคู่ปก",
    items: [
      { id: "confirm", label: L("confirm") },
      { id: "crop", label: L("crop") },
      { id: "change", label: L("change") },
      { id: "skip", label: L("skip") },
      { id: "reveal", label: L("reveal2") },
      { id: "copyPath", label: L("copyPath3") },
      { id: "copyImg", label: L("copyImg") },
    ],
  },
  // หน้าดูหนังกับหน้าเฟรม (BUGS ข้อ 170 · ROADMAP 28.19 28.20 28.24.6 28.25.3)
];

/** ดูหนัง เฟรม และคลังภาพ */
const PICTURES: MenuDef[] = [
  {
    id: "watch",
    title: "ภาพของหน้าดูหนัง",
    where: "คลิกขวาบนภาพหนังในหน้าดูหนัง",
    items: [
      {
        id: "exitFull",
        label: L("exitFull"),
        note: "ขึ้นเฉพาะตอนเต็มจอ",
        lock: "ตอนเต็มจอแถบล่างซ่อนอยู่ ข้อนี้เป็นทางออกที่เห็นในเมนู",
      },
      { id: "markIn", label: L("markIn") },
      { id: "markOut", label: L("markOut") },
      { id: "keepScene", label: L("keepScene") },
      { id: "scenes", label: L("scenes"), subs: "ฉากที่จำไว้ของหนังเรื่องที่เปิด กดแล้วไปต้นฉาก" },
      { id: "grab", label: L("grab2") },
      { id: "grabScene", label: L("grabScene") },
      { id: "save", label: L("save"), subs: "PNG JPG WebP HEIC TIFF และคุณภาพของ JPG" },
      { id: "copy", label: L("copy") },
      { id: "cover", label: L("cover") },
      { id: "like", label: L("like") },
      { id: "chapter", label: L("chapter"), subs: "บทของหนังเรื่องที่เปิด" },
      { id: "speed", label: L("speed"), subs: "0.25 0.5 1 1.5 2 เท่า" },
      { id: "songs", label: L("songs"), subs: "แก้ช่วงเพลงเปิดกับเพลงปิด หาเพลงใหม่" },
      {
        id: "audio",
        label: L("audio"),
        subs: "ปิดเสียง แทร็กเสียงในไฟล์ ไฟล์เสียงที่จับคู่",
        lock: "เลือกเสียงได้ที่เมนูนี้ที่เดียว แถบล่างไม่มีปุ่มเลือกเสียงแล้ว",
      },
      { id: "sub", label: L("sub"), subs: "ปิดซับ แทร็กซับในไฟล์ ไฟล์ซับที่จับคู่ เปิดไฟล์ซับ", lock: "เลือกซับได้ที่เมนูนี้ที่เดียว" },
      { id: "goto", label: L("goto"), subs: "ไปหน้า MediaInfo ดู MediaInfo บนหน้านี้ ไปหน้าเสียงและซับ ไปหน้าซับไตเติล" },
      { id: "outside", label: L("outside"), subs: "โปรแกรมที่ตั้งไว้ และโปรแกรมเล่นหนังอื่นในเครื่อง" },
      { id: "rename", label: L("rename2") },
      { id: "openOther", label: L("openOther") },
      { id: "closeMovie", label: L("closeMovie") },
    ],
  },
  {
    id: "grabFrame",
    title: "ภาพในหน้าเฟรม",
    where: "คลิกขวาที่ภาพเล็กในตาราง หรือที่ภาพขยาย",
    items: [
      { id: "open", label: L("open2") },
      { id: "save", label: L("save2") },
      { id: "copy", label: L("copy2") },
      { id: "like", label: L("like2") },
      { id: "cover", label: L("cover2") },
      { id: "watch", label: L("watch2") },
      { id: "reveal", label: L("reveal3") },
      { id: "rename", label: L("rename2") },
    ],
  },
  {
    id: "rangePeek",
    title: "ภาพในส่วนเลือกช่วงเวลา",
    where: "คลิกขวาที่ภาพของจุดที่เลือกในส่วนเลือกช่วงเวลาที่จะแตกเฟรม",
    items: [
      { id: "open", label: L("open3") },
      { id: "saveHeic", label: L("saveHeic"), note: "ขึ้นเฉพาะหนัง HDR" },
      { id: "save", label: L("save3") },
      { id: "copy", label: L("copy2") },
      { id: "cover", label: L("cover2") },
      { id: "reveal", label: L("reveal3") },
    ],
  },
  {
    id: "grabMulti",
    title: "หลายภาพในหน้าเฟรม",
    where: "เลือกหลายภาพในตารางแล้วคลิกขวา",
    items: [
      { id: "save", label: L("save4") },
      { id: "copy", label: L("copy2") },
      { id: "like", label: L("like3") },
      { id: "unlike", label: L("unlike") },
      { id: "clear", label: L("clear") },
    ],
  },
  {
    id: "detailFrames",
    title: "การ์ดเฟรมที่ชอบในแผงรายละเอียด",
    where: "คลิกขวาที่ภาพในการ์ดเฟรมที่ชอบของแผงรายละเอียดบนชั้นวาง",
    items: [
      { id: "open", label: L("open4") },
      { id: "inGallery", label: L("inGallery") },
      { id: "info", label: L("info2") },
      { id: "save", label: L("save3") },
      { id: "copy", label: L("copy2") },
      { id: "cover", label: L("cover2") },
      { id: "like", label: L("like4") },
      { id: "watch", label: L("watch3") },
      { id: "grab", label: L("grab3") },
      { id: "reveal", label: L("reveal3") },
    ],
  },
  {
    id: "gallery",
    title: "ภาพในหน้าคลังภาพ",
    where: "คลิกขวาที่ภาพในหน้าคลังภาพ",
    items: [
      { id: "open", label: L("open4") },
      { id: "save", label: L("save3") },
      { id: "copy", label: L("copy2") },
      { id: "cover", label: L("cover2") },
      { id: "like", label: L("like4") },
      { id: "info", label: L("info2") },
      { id: "watch", label: L("watch3") },
      { id: "watchScene", label: L("watchScene") },
      { id: "openScene", label: L("openScene") },
      { id: "makeAnim", label: L("makeAnim") },
      { id: "grab", label: L("grab3") },
      { id: "compare", label: L("compareFrames") },
      { id: "reveal", label: L("reveal3") },
    ],
  },
  {
    id: "likes",
    title: "แท็บเฟรมของเรื่อง",
    where: "คลิกขวาที่ภาพในแท็บเฟรมที่ชอบของหน้าเฟรม",
    items: [
      { id: "open", label: L("open2") },
      { id: "save", label: L("save2") },
      { id: "unlike", label: L("unlike2") },
      { id: "watch", label: L("watch2") },
      { id: "reveal", label: L("reveal3") },
      { id: "rename", label: L("rename2") },
    ],
  },
];

export const MENUS: MenuDef[] = [...SHELF, ...WORK, ...PICTURES];
