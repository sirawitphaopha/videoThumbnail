/* รายชื่อโทนสีทั้งโปรแกรม โทนละก้อน · แยกจาก tones.ts ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) สีไม่เปลี่ยน
   ลำดับใน TONES คือลำดับที่หน้าตั้งค่าแสดง */
/** ชื่อสีที่ทุกโทนต้องมีครบ */
export type ToneKey =
  | "canvas"
  | "surface"
  | "panel"
  | "line"
  | "line-s"
  | "txt"
  | "txt2"
  | "txt3"
  | "accent"
  | "accent-h"
  | "on"
  | "soft"
  | "soft-ink"
  | "gold"
  | "side"
  | "side-txt"
  | "side-txt2"
  | "side-line"
  | "side-hover"
  | "side-on"
  | "side-ontxt"
  | "side-brand"
  | "st1"
  | "st2"
  | "dash"
  | "ok-bg"
  | "ok-line"
  | "ok-ink"
  | "warn-bg"
  | "warn-ink"
  | "bad-bg"
  | "bad-ink";
export type Tone = {
  id: string;
  name: string;
  rec?: boolean;
  dark?: boolean;
  /** สองสีของปุ่มเข้มที่เลือกเอง · ไม่ใส่คิดจาก accent ของโทนนั้น (controls.css · BUGS ข้อ 863.4) */
  btn?: [string, string];
  how: string;
  why: string;
  v: Record<ToneKey, string>;
};

const quartz: Tone = {
  id: "quartz",
  name: "โรสควอตซ์",
  rec: true,
  // ราสป์เบอร์รีไปบานเย็น
  btn: ["#8a1c4c", "#cb3d8b"],
  how: "สีตระกูลเดียว ไล่น้ำหนักจากขาวอมชมพูถึงไวน์เข้ม",
  why: "สว่าง สะอาด ละมุน เปลี่ยนจากของเดิมน้อยสุด ชมพูเหลือแค่จุดเน้น",
  v: {
    canvas: "#fdf8f8",
    surface: "#ffffff",
    panel: "#faf0f2",
    line: "#f0e1e5",
    "line-s": "#e2cad1",
    txt: "#3a1d29",
    txt2: "#6c4a57",
    txt3: "#86636f",
    accent: "#a8436a",
    "accent-h": "#8f3558",
    on: "#ffffff",
    soft: "#f7e4ea",
    "soft-ink": "#8f3558",
    gold: "#a8436a",
    side: "#ffffff",
    "side-txt": "#3a1d29",
    "side-txt2": "#86636f",
    "side-line": "#f0e1e5",
    "side-hover": "#fbf1f4",
    "side-on": "#f7e4ea",
    "side-ontxt": "#8f3558",
    "side-brand": "#8f3558",
    st1: "#ffffff",
    st2: "#fbeef2",
    dash: "#e3bcc9",
    "ok-bg": "#e8f4ec",
    "ok-line": "#b9dcc6",
    "ok-ink": "#2c6e4a",
    "warn-bg": "#fbf1dc",
    "warn-ink": "#815a0c",
    "bad-bg": "#fde5e5",
    "bad-ink": "#b04545",
  },
};

const wine: Tone = {
  id: "wine",
  name: "ไวน์กับทอง",
  how: "ชมพูเข้มถึงไวน์ คู่ทองแชมเปญ เป็นสีโลหะที่เข้ากับโทนอุ่น",
  why: "หรูสุด เมนูซ้ายสีไวน์ช่วยยึดหน้าจอ พื้นครีมอมชมพูปล่อยให้โปสเตอร์เด่น",
  v: {
    canvas: "#fbf6f3",
    surface: "#fffdfb",
    panel: "#f6ece8",
    line: "#ecdfd9",
    "line-s": "#dcc9bf",
    txt: "#3b1a26",
    txt2: "#6b4852",
    txt3: "#85626c",
    accent: "#7d2445",
    "accent-h": "#661a37",
    on: "#ffffff",
    soft: "#f3e0e4",
    "soft-ink": "#7d2445",
    gold: "#d9b97c",
    side: "#3f1626",
    "side-txt": "#f6e6ea",
    "side-txt2": "#cfaab6",
    "side-line": "#55202f",
    "side-hover": "#4d1d30",
    "side-on": "#5c2338",
    "side-ontxt": "#f3d9a4",
    "side-brand": "#f3d9a4",
    st1: "#fffdfb",
    st2: "#f7ecea",
    dash: "#dcbcc4",
    "ok-bg": "#e9f2e9",
    "ok-line": "#bcd8bf",
    "ok-ink": "#2e6b45",
    "warn-bg": "#f9efd9",
    "warn-ink": "#7d560b",
    "bad-bg": "#fde5e5",
    "bad-ink": "#b04545",
  },
};

const night: Tone = {
  id: "night",
  dark: true,
  name: "กุหลาบกลางคืน",
  how: "ชมพูบนพื้นไวน์เกือบดำ แบบห้องฉายหนัง",
  why: "โปสเตอร์เด่นที่สุดในทุกแบบ เพราะรอบรูปมืด เหมาะตอนดูกลางคืน กลางวันแสงจ้าอ่านยากกว่า",
  v: {
    canvas: "#1b0f15",
    surface: "#241620",
    panel: "#2c1b25",
    line: "#3e2a35",
    "line-s": "#533a47",
    txt: "#f8ecf0",
    txt2: "#d4bcc6",
    txt3: "#ad929e",
    accent: "#eb8fb0",
    "accent-h": "#f3a9c4",
    on: "#2a0d19",
    soft: "#442431",
    "soft-ink": "#f5b4cb",
    gold: "#d8b27a",
    side: "#160b11",
    "side-txt": "#f1dfe6",
    "side-txt2": "#ad929e",
    "side-line": "#33222b",
    "side-hover": "#25151d",
    "side-on": "#351d28",
    "side-ontxt": "#f5b4cb",
    "side-brand": "#f5b4cb",
    st1: "#241620",
    st2: "#2f1d28",
    dash: "#6d4858",
    "ok-bg": "#17352a",
    "ok-line": "#2c5a48",
    "ok-ink": "#9be0bf",
    "warn-bg": "#3a2d12",
    "warn-ink": "#f0cd80",
    "bad-bg": "#3f1d20",
    "bad-ink": "#efabab",
  },
};

const sage: Tone = {
  id: "sage",
  name: "บลัชกับเสจ",
  how: "คู่สีตรงข้าม ชมพูคู่เขียวเสจหม่น ตัดกันแบบนุ่ม",
  why: "สดชื่นกว่าแบบอื่น เขียวใช้เฉพาะสถานะไฟล์ดี ดูมีมิติ ไม่หวานเกิน",
  v: {
    canvas: "#fcf8f6",
    surface: "#ffffff",
    panel: "#f7eeeb",
    line: "#eee1dc",
    "line-s": "#dfccc6",
    txt: "#3a2127",
    txt2: "#68494f",
    txt3: "#82646b",
    accent: "#b24a6c",
    "accent-h": "#973a59",
    on: "#ffffff",
    soft: "#f8e6ea",
    "soft-ink": "#973a59",
    gold: "#5f7d6b",
    side: "#ffffff",
    "side-txt": "#3a2127",
    "side-txt2": "#82646b",
    "side-line": "#eee1dc",
    "side-hover": "#faf1ef",
    "side-on": "#f8e6ea",
    "side-ontxt": "#973a59",
    "side-brand": "#973a59",
    st1: "#ffffff",
    st2: "#f9eeec",
    dash: "#e6c3c9",
    "ok-bg": "#e6f0ea",
    "ok-line": "#b4cfbf",
    "ok-ink": "#3f6650",
    "warn-bg": "#f9f0dc",
    "warn-ink": "#7d5c12",
    "bad-bg": "#fde5e5",
    "bad-ink": "#b04545",
  },
};

const mauve: Tone = {
  id: "mauve",
  name: "มอฟหรู",
  how: "สีเพื่อนบ้าน ชมพูอมม่วง โทนเย็นกว่าแบบอื่น",
  why: "ดูเป็นผู้ใหญ่ นิ่ง คล้ายโปรแกรมตัดต่อระดับสูง แต่ออกม่วงมากกว่าชมพู",
  v: {
    canvas: "#fbf8fa",
    surface: "#ffffff",
    panel: "#f5eef3",
    line: "#ebe0e8",
    "line-s": "#d9c8d4",
    txt: "#33202e",
    txt2: "#5f4a5a",
    txt3: "#7b6476",
    accent: "#8c3f73",
    "accent-h": "#743160",
    on: "#ffffff",
    soft: "#f1e3ec",
    "soft-ink": "#743160",
    gold: "#8c3f73",
    side: "#ffffff",
    "side-txt": "#33202e",
    "side-txt2": "#7b6476",
    "side-line": "#ebe0e8",
    "side-hover": "#f9f3f7",
    "side-on": "#f1e3ec",
    "side-ontxt": "#743160",
    "side-brand": "#743160",
    st1: "#ffffff",
    st2: "#f5ecf2",
    dash: "#d9bcd0",
    "ok-bg": "#e7f2ec",
    "ok-line": "#b8d9c6",
    "ok-ink": "#2d6b4a",
    "warn-bg": "#f9f0dc",
    "warn-ink": "#7d5c12",
    "bad-bg": "#fde5e5",
    "bad-ink": "#b04545",
  },
};

// เทล (teal) กับฟ้าน้ำทะเล (ocean) พี่กันสั่ง 28 พ.ย. 2569 "เพิ่มโทนสีฟ้าน้ำทะเล สีเทล ด้วย" · "ทำสีมาเลย ไม่เอามอคอัป" (BUGS ข้อ 163.8)
// แล้วทัก "โทนสีเทลเราล่ะ ทำไมทำแค่สีน้ำทะเล" รอบแรกแคลร์ทำเป็นโทนเดียว ชื่อฟ้าน้ำทะเลแต่สีเป็นเทล แยกเป็นสองโทน (BUGS ข้อ 164.1)
// สีพื้นกับเส้นเป็นเทาอมสีของโทนจาง ตัวแปลงโทน (mapRgb) หมุนชมพูทุกจุดในไฟล์สไตล์มาที่สีจุดเน้น · สีสถานะเขียวเหลืองแดงคงเดิม
const teal: Tone = {
  id: "teal",
  name: "เทล",
  how: "เขียวอมฟ้าแบบสีเทล ไล่น้ำหนักจากขาวอมเขียวถึงเทลเข้ม",
  why: "เย็นตา สบายตาเวลาดูนาน และตัดกับโปสเตอร์โทนอุ่นได้ชัด",
  v: {
    canvas: "#f6fafa",
    surface: "#ffffff",
    panel: "#edf5f5",
    line: "#dcebea",
    "line-s": "#c2dad9",
    txt: "#11302f",
    txt2: "#3d5c5b",
    txt3: "#557271",
    accent: "#1d7472",
    "accent-h": "#155c5a",
    on: "#ffffff",
    soft: "#dbefee",
    "soft-ink": "#155c5a",
    gold: "#1d7472",
    side: "#ffffff",
    "side-txt": "#11302f",
    "side-txt2": "#557271",
    "side-line": "#dcebea",
    "side-hover": "#eef6f6",
    "side-on": "#dbefee",
    "side-ontxt": "#155c5a",
    "side-brand": "#155c5a",
    st1: "#ffffff",
    st2: "#e8f3f3",
    dash: "#a6cfcd",
    "ok-bg": "#e8f4ec",
    "ok-line": "#b9dcc6",
    "ok-ink": "#2c6e4a",
    "warn-bg": "#fbf1dc",
    "warn-ink": "#815a0c",
    "bad-bg": "#fde5e5",
    "bad-ink": "#b04545",
  },
};

const ocean: Tone = {
  id: "ocean",
  name: "ฟ้าน้ำทะเล",
  how: "ฟ้าแบบน้ำทะเลลึก ไล่น้ำหนักจากขาวอมฟ้าถึงน้ำเงินทะเล",
  why: "สะอาดตาและนิ่ง ฟ้ากว่าโทนเทล ตัดกับโปสเตอร์โทนอุ่นได้ชัด",
  v: {
    canvas: "#f5f9fb",
    surface: "#ffffff",
    panel: "#ecf3f7",
    line: "#d9e7ef",
    "line-s": "#bdd5e2",
    txt: "#0f2a3a",
    txt2: "#3a5868",
    txt3: "#52707f",
    accent: "#1f6a96",
    "accent-h": "#185780",
    on: "#ffffff",
    soft: "#dcecf5",
    "soft-ink": "#185780",
    gold: "#1f6a96",
    side: "#ffffff",
    "side-txt": "#0f2a3a",
    "side-txt2": "#52707f",
    "side-line": "#d9e7ef",
    "side-hover": "#edf5fa",
    "side-on": "#dcecf5",
    "side-ontxt": "#185780",
    "side-brand": "#185780",
    st1: "#ffffff",
    st2: "#e7f1f7",
    dash: "#a3c7dc",
    "ok-bg": "#e8f4ec",
    "ok-line": "#b9dcc6",
    "ok-ink": "#2c6e4a",
    "warn-bg": "#fbf1dc",
    "warn-ink": "#815a0c",
    "bad-bg": "#fde5e5",
    "bad-ink": "#b04545",
  },
};

export const TONES: Tone[] = [quartz, wine, night, sage, mauve, teal, ocean];
