/* โลโก้ของแต่ละโครงการในหน้าขอบคุณ (แยกจาก settings/data.tsx BUGS ข้อ 726) */
/* พี่กันบอก 9 พ.ย. 2569 "เราหมายถึง icon โปรแกรมนั้น ๆ ของจริงนะ" · ใช้แบบเวกเตอร์จากคลังเปิดก่อน (SVG Logos กับ Simple Icons CC0 · Wikimedia Commons) ไม่มีค่อยใช้จากเว็บทางการหรือไฟล์โปรแกรม เก็บในโปรแกรม เปิดหน้านี้ไม่ออกเน็ต · ตัวที่หาไม่ได้ใช้ไอคอนกลาง */
const THANK_FILES = import.meta.glob("../../../assets/thanks/*", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;
// gMKVExtractGUI PaddleOCR ONNX Runtime รูปที่พี่กันส่งมา · Jellyfin จาก dashboard-icons ที่พี่กันส่งลิงก์ (BUGS ข้อ 235 239 240)
const THANK_ICON: Record<string, string> = {
  gMKVExtractGUI: "gmkvextractgui.png",
  Jellyfin: "jellyfin.svg",
  PaddleOCR: "paddleocr.jpg",
  "ONNX Runtime": "onnxruntime.png",
  Spek: "spek.png",
  FFBitrateViewer: "ffbitrateviewer.ico",
  Claude: "claude.svg",
  TypeScript: "typescript.svg",
  Vite: "vite.svg",
  Lucide: "lucide.svg",
  "ห้องสมุด Rust อื่น ๆ": "rust.svg",
  ไอคอนในหน้านี้: "simpleicons.svg",
  "Bitrate Viewer": "bitrateviewer.ico",
  Audacity: "audacity.svg",
  Aegisub: "aegisub.svg",
  "Subtitle Edit": "subtitleedit.svg",
  "mpv (libmpv)": "mpv.svg",
  SUPer: "super.png",
  "BDSup2Sub++": "bdsup2sub.png",
  Kodi: "kodi.svg",
  "Claude Desktop": "claude.svg",
  FFmpeg: "ffmpeg.png",
  MKVToolNix: "mkvtoolnix.png",
  MediaInfo: "mediainfo.svg",
  FLAC: "flac.svg",
  "LAME กับ libmpg123": "lame.ico",
  "opus-tools": "opus.svg",
  WavPack: "wavpack.svg",
  "Monkey's Audio": "monkeys.ico",
  TAK: "tak.png",
  "libheif กับ libde265": "libheif.png",
  "Visual C++ Runtime": "microsoft.svg",
  Rust: "rust.svg",
  Tauri: "tauri.svg",
  React: "react.svg",
  "image (Rust)": "image-rs.png",
  "clippy กับ rustfmt": "rust.svg",
  Prettier: "prettier.svg",
  oxlint: "oxc.svg",
  Playwright: "playwright.svg",
  knip: "knip.svg",
  Vitest: "vitest.svg",
};
/** MKVToolNix ใช้สองไอคอน พื้นหลังขาว (พี่กันสั่ง 10 พ.ย. 2569 "เอาใส่ทั้งสอง icon แต่ขอพื้นหลังขาว" · ยืนยันว่าเป็นของ MKVToolNix ทั้งคู่) */
export const WHITE_ICON = new Set(["MKVToolNix"]);
const THANK_ICON2: Record<string, string> = { MKVToolNix: "mkvtoolnix-2.png" };
export const thankImg2 = (name: string) => {
  const f = THANK_ICON2[name];
  return f ? THANK_FILES["../../../assets/thanks/" + f] : undefined;
};
export const thankImg = (name: string) => {
  const f = THANK_ICON[name];
  return f ? THANK_FILES["../../../assets/thanks/" + f] : undefined;
};
