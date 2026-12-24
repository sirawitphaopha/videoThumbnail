/* หน้าตั้งค่า ข้อมูลของหน้า · แบบส่วนตั้งค่าแทร็ก ไอคอน รายการหัวข้อ หน้าที่ของเครื่องมือเบื้องหลัง แบบเก็บรูปที่จับคู่
   แยกจาก SettingsPage.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 5.2) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน
   หัวข้อล่าสุด lastSec กับผลเช็กรุ่น latestMemo อยู่ SettingsPage.tsx เพราะหน้าตั้งค่ากำหนดค่าใหม่ · หน้าขอบคุณอยู่โฟลเดอร์ thanks/ */
import { Folder as LuFolder, Heart as LuHeart, SquarePlay as LuSquarePlay } from "lucide-react";
import { type Settings } from "../../lib/api";
import {
  IbPlay,
  IbTable,
  IcAdult,
  IcBitrate,
  IcBrand,
  IcCheck,
  IcCtxMenu,
  IcFile,
  IcFolder,
  IcFont,
  IcKanji,
  IcFrames,
  IcGraph,
  IcInfo,
  IcKeyboard,
  IcLink,
  IcMix,
  IcPalette,
  IcPoster,
  IcSettings,
  IcShelf,
  IcSubtitle,
  IcWatch,
  Swap,
} from "../../components/icons";
import { IcCodec } from "../../components/icons/guide";
import { type TrackPanel } from "../../lib/trackPanel";
import tpUnder from "../../assets/track-panel/under.png";
import tpDialog from "../../assets/track-panel/dialog.png";
import tpSide from "../../assets/track-panel/side.png";

/** แบบของส่วนตั้งค่าแทร็กในหน้าเสียงและซับ พร้อมรูปจากหน้าจริงที่หน้าต่าง 1280 × 800 ถ่ายสองเท่า (BUGS ข้อ 33) */
export const TP_OPTS: { value: TrackPanel; name: string; desc: string; img: string }[] = [
  { value: "under", name: "กางใต้แถว", desc: "กางออกใต้แถวที่กด แถวอื่นเลื่อนลง\nกดแถวเดิมอีกครั้งเพื่อพับเก็บ", img: tpUnder },
  { value: "dialog", name: "หน้าต่างซ้อน", desc: "ขึ้นกลางจอ ข้างหลังจางลง\nกดเสร็จสิ้นหรือ Esc เพื่อปิด", img: tpDialog },
  { value: "side", name: "แผงขวา", desc: "อยู่ด้านขวาระหว่างแถบชื่อหนังกับแถววิธี\nเห็นชื่อแทร็กทุกแถวและปุ่มรวมยังกดได้", img: tpSide },
];
// คำอธิบายการ์ดกว้าง 250 px ที่หน้าต่าง 1280 แต่ละวลีวัดแล้วพอดีบรรทัดเดียว (ยาวสุด 203 px) ขึ้นบรรทัดตรงรอยต่อวลี ไม่ตัดกลางวลี ไม่ถ่าง (เดิมตัด "อีก / ครั้ง" และบรรทัดบนถ่าง)

export const FolderIcon = () => (
  <Swap
    L={LuFolder}
    c={
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b0355f" strokeWidth="2" aria-hidden="true">
        <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
      </svg>
    }
  />
);

const IcHeart = () => (
  <Swap
    L={LuHeart}
    c={
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 20s-7.5-4.6-9.2-9.1C1.7 7.8 3.6 5 6.6 5c2.1 0 3.9 1.1 5.4 3 1.5-1.9 3.3-3 5.4-3 3 0 4.9 2.8 3.8 5.9C19.5 15.4 12 20 12 20z" />
      </svg>
    }
  />
);

export const IcPlayBox = () => (
  <Swap
    L={LuSquarePlay}
    c={
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M10 9l5 3-5 3z" fill="currentColor" />
      </svg>
    }
  />
);

/** เลขรุ่นจากข้อความของเครื่องมือ เช่น mkvmerge v103.0 ('The Darkness') 64-bit ได้ 103.0 */
export const verOf = (s: string) => s.match(/\d+(?:\.\d+)+/)?.[0] ?? "";

/* เมนูหัวข้อซ้าย เปิดดูทีละหัวข้อ (พี่กันส่งภาพหน้าการตั้งค่าของโปรแกรม Claude เป็นแบบ 8 พ.ย. 2569) · ชื่อกลุ่มแคลร์ตั้ง */
export const SET_GROUPS: { title: string; items: { id: string; label: string; icon: React.ReactNode }[] }[] = [
  {
    title: "Medikammer",
    items: [
      { id: "folders", label: "โฟลเดอร์หนัง", icon: <IcFolder /> },
      { id: "shelf", label: "ชั้นวาง", icon: <IcShelf /> },
      { id: "adult", label: "คลังหนังผู้ใหญ่", icon: <IcAdult /> },
      { id: "adultCovers", label: "ปกหนังผู้ใหญ่", icon: <IcPoster /> },
      // ค่าของทุกเว็บเทียบกันทั้งคลัง (BUGS ข้อ 987.5)
      { id: "sites", label: "เทียบข้อมูลจากเว็บ", icon: <IbTable size={18} /> },
      // อักษรญี่ปุ่นทุกตัวในคลังกับคันจิ 13,108 ตัว (BUGS ข้อ 1037)
      { id: "kanji", label: "พจนานุกรมคันจิ", icon: <IcKanji /> },
      { id: "tone", label: "โทนสี", icon: <IcPalette /> },
      // ฟอนต์อักษรญี่ปุ่นกับชื่อโปรแกรม ไอคอนตัว の พี่กันเลือกเอง (BUGS ข้อ 1034 1034.1)
      { id: "fonts", label: "ฟอนต์", icon: <IcFont /> },
      { id: "player", label: "เปิดเล่นหนัง", icon: <IcPlayBox /> },
    ],
  },
  {
    title: "งาน",
    items: [
      { id: "poster", label: "ใส่โปสเตอร์", icon: <IcPoster /> },
      { id: "link", label: "เก็บรูปที่จับคู่", icon: <IcLink /> },
      { id: "av", label: "เสียงและซับ", icon: <IcMix /> },
      // ตัวตัดคำไทยของหน้า OCR กับหน้าแก้ซับ (BUGS ข้อ 241.1)
      { id: "subtitle", label: "ซับไตเติล", icon: <IcSubtitle /> },
      { id: "check", label: "ตรวจไฟล์", icon: <IcCheck /> },
      { id: "graph", label: "กราฟเสียง", icon: <IcGraph /> },
      // ตัวเล่นเสียงในหน้ากราฟ ตัวถอด ความดัง แถบวัด (BUGS ข้อ 164.3)
      { id: "playback", label: "การเล่นเสียง", icon: <IbPlay size={18} /> },
      // ค่าของหน้าดูหนัง ภาษา ดูต่อ ความดัง การ์ดจอ HDR (BUGS ข้อ 256)
      { id: "video", label: "การเล่นวิดีโอ", icon: <IcWatch /> },
      // ภาพเฟรมที่บันทึกจากหน้าเฟรม ชนิดไฟล์ ที่เก็บ (BUGS ข้อ 170)
      { id: "frames", label: "เฟรม", icon: <IcFrames size={18} /> },
    ],
  },
  {
    title: "เครื่องมือ",
    items: [
      { id: "tools", label: "เครื่องมือเบื้องหลัง", icon: <IcSettings /> },
      { id: "encoders", label: "ตัวแปลงเสียง", icon: <IcMix /> },
      // exe ของ x264 x265 SVT-AV1 aomenc rav1e ที่เพิ่มเอง (แผน encode ชั้น 3.2)
      { id: "vencoders", label: "ตัวเข้ารหัสวิดีโอ", icon: <IcCodec size={18} /> },
      { id: "log", label: "บันทึกการใช้งาน", icon: <IcFile /> },
      { id: "hotkeys", label: "คีย์ลัด", icon: <IcKeyboard /> },
      // เลือกข้อที่ขึ้นในเมนูคลิกขวาของแต่ละจุด (BUGS ข้อ 164.5)
      { id: "ctxmenu", label: "เมนูคลิกขวา", icon: <IcCtxMenu /> },
      // แผนที่กล่อง ⓘ ทั้งโปรแกรม ดูและเกลาข้อความหมายเหตุ แก้ได้ในโหมดพัฒนา (BUGS ข้อ 490)
      { id: "tips", label: "หมายเหตุ", icon: <IcInfo /> },
    ],
  },
  {
    title: "เกี่ยวกับ",
    items: [
      // ความหมายของชื่อ Medikammer อีสเตอร์เอ้ก หัวใจของโปรแกรม (BUGS ข้อ 298)
      { id: "name", label: "ชื่อ Medikammer", icon: <IcBrand size={18} /> },
      { id: "types", label: "ชนิดไฟล์", icon: <IcFile /> },
      { id: "thanks", label: "ขอบคุณ", icon: <IcHeart /> },
      { id: "lines", label: "บรรทัดโค้ด", icon: <IcBitrate /> },
    ],
  },
];
/** หน้าที่ของเครื่องมือแต่ละตัว (สเปกข้อ 12 หน้าที่ของ ffmpeg = ส่งออก MP4 และตรวจละเอียด) */
export const TOOL_ROLE: Record<string, string> = {
  mkvmerge: "ใช้ห่อเป็น MKV และแนบโปสเตอร์",
  mkvextract: "ใช้ดึงปกออกมาโชว์และแยกไฟล์",
  mkvpropedit: "ใช้เปลี่ยนรูปแนบใน MKV",
  ffmpeg: "ใช้ส่งออก MP4 ตรวจละเอียด และวาดกราฟเสียง",
  ffprobe: "ใช้อ่านข้อมูลไฟล์หนัง",
  MediaInfo: "ใช้อ่านข้อมูลไฟล์ในหน้า MediaInfo",
};

/** เก็บรูปที่จับคู่ไว้ที่ไหน 3 แบบ (พี่กันเคาะข้อ 1 · มอคอัปจับคู่ปกหัวข้อหน้าตั้งค่า) */
export const LINK_MODES: {
  v: Settings["linkStore"];
  title: string;
  rec?: string;
  lines: string[];
  sample?: string[];
}[] = [
  {
    v: "beside",
    title: "คัดลอกไปไว้ข้างไฟล์หนัง",
    rec: "ค่าตั้งต้น",
    lines: [
      "คัดลอกรูปที่ครอปแล้วไปไว้โฟลเดอร์เดียวกับหนัง ใช้ชื่อเหมือนไฟล์หนัง ส่วนรูปต้นฉบับอยู่ที่เดิมไม่ถูกแก้ กลับมาครอปใหม่ได้",
      "ชื่อลงท้ายแบบที่ Kodi อ่านได้ เปลี่ยนรูปทีหลังไฟล์นี้ก็เปลี่ยนตาม เปลี่ยนชื่อหนังใน Medikammer รูปก็เปลี่ยนชื่อตาม และถ้ามีไฟล์ชื่อนี้อยู่แล้วที่โปรแกรมไม่ได้สร้าง จะถามก่อนโดยไม่เขียนทับ",
    ],
    sample: ["ดาวเหนือ (2023).mkv", "ดาวเหนือ (2023)-poster.jpg", "ดาวเหนือ (2023)-landscape.jpg"],
  },
  {
    v: "app",
    title: "เก็บสำเนาไว้ในโปรแกรม",
    lines: [
      "คัดลอกรูปที่ครอปแล้วไปไว้โฟลเดอร์ข้อมูลของโปรแกรม ไม่มีไฟล์เพิ่มในโฟลเดอร์หนัง ลบหรือย้ายรูปต้นฉบับแล้วปกก็ไม่หาย แต่มีแต่ Medikammer ที่เห็น โปรแกรมอื่นไม่เห็น",
    ],
  },
  {
    v: "link",
    title: "จับคู่อย่างเดียว",
    lines: [
      "ไม่คัดลอก รูปอยู่ชื่อเดิมที่เดิม โปรแกรมจำแค่ที่อยู่รูปแล้วดึงมาแสดง จึงไม่ใช้ที่เพิ่มเลย แต่ถ้าย้ายหรือลบรูปต้นฉบับ ชั้นวางจะขึ้นว่าหารูปไม่เจอและต้องจับคู่ใหม่",
    ],
  },
];
