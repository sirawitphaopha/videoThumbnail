/* ฟอนต์ทุกตัวในโปรแกรมที่ขึ้นในหน้าโชว์ฟอนต์ (BUGS ข้อ 1036)
   ตัวเลขทุกค่าอ่านจากไฟล์ฟอนต์จริงด้วย scripts/font-facts.mjs ไฟล์นี้มีแค่ชื่อ คำบรรยาย และข้อความตัวอย่าง */
export type FontId =
  "sarabun" | "roboto" | "fraunces" | "gloock" | "dmserif" | "yugothic" | "zenkaku" | "plex" | "shippori" | "zenold";

export type FontItem = {
  id: FontId;
  label: string;
  by: string;
  /** แบบของตัวอักษร */
  kind: string;
  /** ใช้ตรงไหนในโปรแกรม */
  use: string;
  /** ตัวใหญ่บนหัวหน้า */
  big: string;
  /** ภาษาของตัวอย่าง */
  lang: "th" | "en" | "ja";
  link: string;
};

const G = "fonts.google.com/specimen/";
export const FONT_LIST: [FontItem, ...FontItem[]] = [
  {
    id: "sarabun",
    label: "Sarabun",
    by: "Cadson Demak",
    kind: "ไม่มีเชิง หัวกลมแบบไทย",
    use: "ตัวหนังสือทั้งโปรแกรม",
    big: "กขค",
    lang: "th",
    link: G + "Sarabun",
  },
  {
    id: "roboto",
    label: "Roboto",
    by: "Christian Robertson",
    kind: "ไม่มีเชิง",
    use: "รหัสหนังกับชื่อนักแสดง เลือกเป็นฟอนต์ชื่อโปรแกรมได้",
    big: "Aa",
    lang: "en",
    link: G + "Roboto",
  },
  {
    id: "fraunces",
    label: "Fraunces",
    by: "Undercase Type",
    kind: "มีเชิง หัวมน ปรับแกนได้",
    use: "ชื่อ Medikammer ตั้งต้น",
    big: "Aa",
    lang: "en",
    link: G + "Fraunces",
  },
  {
    id: "gloock",
    label: "Gloock",
    by: "Duarte Pires",
    kind: "มีเชิง เส้นหนาบางต่างกันมาก",
    use: "เลือกเป็นฟอนต์ชื่อโปรแกรมได้",
    big: "Aa",
    lang: "en",
    link: G + "Gloock",
  },
  {
    id: "dmserif",
    label: "DM Serif Display",
    by: "Colophon Foundry",
    kind: "มีเชิง สำหรับหัวเรื่อง",
    use: "เลือกเป็นฟอนต์ชื่อโปรแกรมได้",
    big: "Aa",
    lang: "en",
    link: G + "DM+Serif+Display",
  },
  {
    id: "yugothic",
    label: "Yu Gothic",
    by: "JIYUKOBO",
    kind: "ไม่มีเชิง โปร่ง",
    use: "อักษรญี่ปุ่นทั้งโปรแกรม ตั้งต้น",
    big: "の永",
    lang: "ja",
    link: "learn.microsoft.com/typography/font-list/yu-gothic",
  },
  {
    id: "zenkaku",
    label: "Zen Kaku Gothic New",
    by: "Yoshimichi Ohira",
    kind: "ไม่มีเชิง โค้งนุ่ม",
    use: "เลือกเป็นฟอนต์อักษรญี่ปุ่นได้",
    big: "の永",
    lang: "ja",
    link: G + "Zen+Kaku+Gothic+New",
  },
  {
    id: "plex",
    label: "IBM Plex Sans JP",
    by: "IBM",
    kind: "ไม่มีเชิง คมชัด",
    use: "เลือกเป็นฟอนต์อักษรญี่ปุ่นได้",
    big: "の永",
    lang: "ja",
    link: G + "IBM+Plex+Sans+JP",
  },
  {
    id: "shippori",
    label: "Shippori Mincho",
    by: "FONTDASU",
    kind: "มีเชิงแบบหนังสือเล่ม",
    use: "เลือกเป็นฟอนต์อักษรญี่ปุ่นได้",
    big: "の永",
    lang: "ja",
    link: G + "Shippori+Mincho",
  },
  {
    id: "zenold",
    label: "Zen Old Mincho",
    by: "Yoshimichi Ohira",
    kind: "มีเชิง หัวเส้นเรียบ",
    use: "เลือกเป็นฟอนต์อักษรญี่ปุ่นได้",
    big: "の永",
    lang: "ja",
    link: G + "Zen+Old+Mincho",
  },
];
export const fontOf = (id: FontId) => FONT_LIST.find((f) => f.id === id) ?? FONT_LIST[0];

/** ข้อความตัวอย่างของแต่ละภาษา บรรทัดแรกใช้ในตารางรูปแบบ */
type Sample = { label: string; text: string };
export const SAMPLES: Record<FontItem["lang"], [Sample, ...Sample[]]> = {
  th: [
    { label: "ประโยคไทย", text: "คืนนี้ดูหนังเรื่องที่ชอบซ้ำอีกรอบ" },
    { label: "สระซ้อน", text: "ผู้ใหญ่ปั้นกุ้งที่ญี่ปุ่น ฐานข้อมูล ฎีกา กฏ ป๋ำ ฟื้น ปิ่น ฬ่อ" },
    { label: "อักษรไทย", text: "กขฃคฅฆงจฉชซฌญฎฏฐฑฒณดตถทธนบปผฝพฟภมยรลวศษสหฬอฮ ๐๑๒๓๔๕๖๗๘๙" },
    { label: "อังกฤษ", text: "The quick brown fox jumps over the lazy dog 0123456789" },
  ],
  en: [
    { label: "ประโยค", text: "A Wunderkammer of Films" },
    { label: "ครบทุกตัว", text: "The quick brown fox jumps over the lazy dog" },
    { label: "ตัวอักษร", text: "ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz" },
    { label: "ตัวเลข", text: "0123456789 1080p 23.976 fps 48 kHz 7.1" },
  ],
  ja: [
    { label: "ประโยค", text: "優しい夜と桜の約束" },
    { label: "อิโรฮะ", text: "いろはにほへと ちりぬるを わかよたれそ つねならむ" },
    { label: "คาตากานะ", text: "アイウエオ カキクケコ サシスセソ タチツテト ナニヌネノ" },
    { label: "เส้นเยอะ", text: "鬱 龍 響 驚 薔薇 憂鬱 麒麟 襲 優 曜" },
    { label: "โรมันปนญี่ปุ่น", text: "映画 1080p の Blu-ray を見る 2026" },
  ],
};
