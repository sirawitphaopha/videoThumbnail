/* ฟอนต์ทุกตัวในโปรแกรมที่ขึ้นในหน้าโชว์ฟอนต์ (BUGS ข้อ 1036)
   ตัวเลขทุกค่าอ่านจากไฟล์ฟอนต์จริงด้วย scripts/font-facts.mjs ไฟล์นี้มีแค่ชื่อ คำบรรยาย และข้อความตัวอย่าง */
export type FontId =
  | "sarabun"
  | "roboto"
  | "fraunces"
  | "gloock"
  | "dmserif"
  | "yugothic"
  | "zenkaku"
  | "plex"
  | "shippori"
  | "zenold"
  | TreeFontId;
/** ฟอนต์ของหน้าผังไฟล์ ชื่อไฟล์ในกล่องรายละเอียดกับธีม (BUGS ข้อ 1305 1309) */
type TreeFontId =
  "robotomono" | "segoe" | "consolas" | "tahoma" | "sans98" | "inter" | "dejavu" | "cascadia" | "vga" | "vt323";

export type FontItem = {
  id: FontId;
  label: string;
  by: string;
  /** แบบของตัวอักษร */
  kind: string;
  /** ใช้ตรงไหนในโปรแกรม ข้อละที่ ไล่จากโค้ดสไตล์จริง เพิ่มที่ใช้ใหม่ต้องมาเติมที่นี่ (BUGS ข้อ 1317) */
  use: string[];
  /** ตัวใหญ่บนหัวหน้า */
  big: string;
  /** ภาษาของตัวอย่าง */
  lang: "th" | "en" | "ja";
  /** ใช้ในหน้าผังไฟล์ แยกเป็นแถวของตัวเอง ค่าคือชื่อฟอนต์ที่ใช้วาด */
  tree?: string;
  link: string;
};

const G = "fonts.google.com/specimen/";
export const FONT_LIST: [FontItem, ...FontItem[]] = [
  {
    id: "sarabun",
    label: "Sarabun",
    by: "Cadson Demak",
    kind: "ไม่มีเชิง หัวกลมแบบไทย",
    use: [
      "ข้อความ เมนู ปุ่ม และตารางทุกหน้า",
      "ตัวเลขกับป้ายในกราฟเสียง กราฟบิตเรต และแดชบอร์ด",
      "ข้อความไทยในช่อง Notepad ของหน้าแก้ซับและตัวดูซับ",
      "ผังไฟล์ธีมตามโปรแกรม และอักษรไทยในธีมที่ฟอนต์ไม่มีตัวไทย",
      "เลือกใช้กับชื่อ Medikammer บนแถบชื่อ เมนูซ้าย และหน้าอธิบายชื่อได้",
    ],
    big: "กขค",
    lang: "th",
    link: G + "Sarabun",
  },
  {
    id: "roboto",
    label: "Roboto",
    by: "Christian Robertson",
    kind: "ไม่มีเชิง",
    use: [
      "รหัสหนังทุกหน้า เช่น ชั้นวาง ดึงล่าสุด และติดแท็กฉาก",
      "ชื่อนักแสดงบนการ์ด แผงนักแสดง แดชบอร์ด และหน้าเทียบข้อมูลจากทุกเว็บ",
      "ป้ายชนิดเฟรมในหน้าเทียบเฟรม",
      "เลือกใช้กับชื่อ Medikammer บนแถบชื่อ เมนูซ้าย และหน้าอธิบายชื่อได้",
    ],
    big: "Aa",
    lang: "en",
    link: G + "Roboto",
  },
  {
    id: "fraunces",
    label: "Fraunces",
    by: "Undercase Type",
    kind: "มีเชิง หัวมน ปรับแกนได้",
    use: ["ชื่อ Medikammer บนแถบชื่อ เมนูซ้าย และหน้าอธิบายชื่อ เป็นตัวตั้งต้น"],
    big: "Aa",
    lang: "en",
    link: G + "Fraunces",
  },
  {
    id: "gloock",
    label: "Gloock",
    by: "Duarte Pires",
    kind: "มีเชิง เส้นหนาบางต่างกันมาก",
    use: ["เลือกใช้กับชื่อ Medikammer บนแถบชื่อ เมนูซ้าย และหน้าอธิบายชื่อได้"],
    big: "Aa",
    lang: "en",
    link: G + "Gloock",
  },
  {
    id: "dmserif",
    label: "DM Serif Display",
    by: "Colophon Foundry",
    kind: "มีเชิง สำหรับหัวเรื่อง",
    use: ["เลือกใช้กับชื่อ Medikammer บนแถบชื่อ เมนูซ้าย และหน้าอธิบายชื่อได้"],
    big: "Aa",
    lang: "en",
    link: G + "DM+Serif+Display",
  },
  {
    id: "yugothic",
    label: "Yu Gothic",
    by: "JIYUKOBO",
    kind: "ไม่มีเชิง โปร่ง",
    use: ["อักษรญี่ปุ่นทุกหน้า เช่น ชื่อนักแสดง ชื่อเรื่อง และค่าย เป็นตัวตั้งต้น", "อักษรญี่ปุ่นในตาราง MediaInfo และในช่องข้อความซับ"],
    big: "の永",
    lang: "ja",
    link: "learn.microsoft.com/typography/font-list/yu-gothic",
  },
  {
    id: "zenkaku",
    label: "Zen Kaku Gothic New",
    by: "Yoshimichi Ohira",
    kind: "ไม่มีเชิง โค้งนุ่ม",
    use: ["เลือกใช้กับอักษรญี่ปุ่นทุกหน้า เช่น ชื่อนักแสดง ชื่อเรื่อง และค่าย แทน Yu Gothic ได้"],
    big: "の永",
    lang: "ja",
    link: G + "Zen+Kaku+Gothic+New",
  },
  {
    id: "plex",
    label: "IBM Plex Sans JP",
    by: "IBM",
    kind: "ไม่มีเชิง คมชัด",
    use: ["เลือกใช้กับอักษรญี่ปุ่นทุกหน้า เช่น ชื่อนักแสดง ชื่อเรื่อง และค่าย แทน Yu Gothic ได้"],
    big: "の永",
    lang: "ja",
    link: G + "IBM+Plex+Sans+JP",
  },
  {
    id: "shippori",
    label: "Shippori Mincho",
    by: "FONTDASU",
    kind: "มีเชิงแบบหนังสือเล่ม",
    use: ["เลือกใช้กับอักษรญี่ปุ่นทุกหน้า เช่น ชื่อนักแสดง ชื่อเรื่อง และค่าย แทน Yu Gothic ได้"],
    big: "の永",
    lang: "ja",
    link: G + "Shippori+Mincho",
  },
  {
    id: "zenold",
    label: "Zen Old Mincho",
    by: "Yoshimichi Ohira",
    kind: "มีเชิง หัวเส้นเรียบ",
    use: ["เลือกใช้กับอักษรญี่ปุ่นทุกหน้า เช่น ชื่อนักแสดง ชื่อเรื่อง และค่าย แทน Yu Gothic ได้"],
    big: "の永",
    lang: "ja",
    link: G + "Zen+Old+Mincho",
  },
  {
    id: "robotomono",
    label: "Roboto Mono",
    by: "Christian Robertson",
    kind: "ตัวอักษรกว้างเท่ากัน เข้าคู่กับ Roboto",
    use: ["ชื่อไฟล์ในกล่องรายละเอียดของผังไฟล์", "คำในพจนานุกรมชื่อไฟล์"],
    big: "Aa",
    lang: "en",
    tree: "Roboto Mono",
    link: G + "Roboto+Mono",
  },
  {
    id: "segoe",
    label: "Segoe UI",
    by: "Steve Matteson",
    kind: "ไม่มีเชิง ฟอนต์ของหน้าต่าง Windows",
    use: ["ผังไฟล์ธีม VS Code และ Sublime Monokai"],
    big: "Aa",
    lang: "en",
    tree: "Segoe UI",
    link: "learn.microsoft.com/typography/font-list/segoe-ui",
  },
  {
    id: "consolas",
    label: "Consolas",
    by: "Luc(as) de Groot",
    kind: "ตัวอักษรกว้างเท่ากัน สำหรับโค้ด",
    use: [
      "ตารางในหน้า MediaInfo ข้อมูลไฟล์ในหน้าดูหนัง และคู่มือ MediaInfo กับ encode",
      "ตารางรายละเอียดฟอนต์ในหน้านี้",
      "ค่า hash และที่อยู่โฟลเดอร์ในหน้าตั้งค่า",
      "คำสั่งแปลงไฟล์ในหน้า encode กับหน้าเสียงและซับ",
      "โค้ดกับรหัส commit ในกล่องรายละเอียดของผังไฟล์",
      "ช่อง Notepad ของตัวดูซับ เลขบรรทัดในหน้าแก้ซับ และข้อความส่งออกของ OCR",
      "ป้ายชนิดไฟล์ เสียง ซับ และ encode บนชั้นวาง",
      "ผังไฟล์ธีม CMD GitHub เข้ม Markdown ขาว Markdown เข้ม Dracula Nord Catppuccin Gruvbox และ Solarized ขาว",
    ],
    big: "Aa",
    lang: "en",
    tree: "Consolas",
    link: "learn.microsoft.com/typography/font-list/consolas",
  },
  {
    id: "tahoma",
    label: "Tahoma",
    by: "Matthew Carter",
    kind: "ไม่มีเชิง แคบ อ่านชัดตัวเล็ก",
    use: ["ผังไฟล์ธีม Windows Folders", "ตัวสำรองของทั้งโปรแกรม เมื่อฟอนต์หลักไม่มีอักษรนั้น"],
    big: "Aa",
    lang: "en",
    tree: "Tahoma",
    link: "learn.microsoft.com/typography/font-list/tahoma",
  },
  {
    id: "sans98",
    label: "Microsoft Sans Serif",
    by: "Microsoft",
    kind: "ไม่มีเชิง แบบหน้าต่าง Windows รุ่นเก่า",
    use: ["ผังไฟล์ธีม Windows คลาสสิก"],
    big: "Aa",
    lang: "en",
    tree: "Microsoft Sans Serif",
    link: "learn.microsoft.com/typography/font-list/microsoft-sans-serif",
  },
  {
    id: "inter",
    label: "Inter",
    by: "Rasmus Andersson",
    kind: "ไม่มีเชิง ออกแบบมาสำหรับหน้าจอ",
    use: ["ผังไฟล์ธีม JetBrains Darcula และ Finder"],
    big: "Aa",
    lang: "en",
    tree: "Inter",
    link: G + "Inter",
  },
  {
    id: "dejavu",
    label: "DejaVu Sans Mono",
    by: "ทีม DejaVu จาก Bitstream Vera",
    kind: "ตัวอักษรกว้างเท่ากัน ต้นแบบของ Menlo",
    use: ["ผังไฟล์ธีม Terminal"],
    big: "Aa",
    lang: "en",
    tree: "DejaVu Mono",
    link: "dejavu-fonts.github.io",
  },
  {
    id: "cascadia",
    label: "Cascadia Mono",
    by: "Aaron Bell",
    kind: "ตัวอักษรกว้างเท่ากัน ฟอนต์ของ Windows Terminal",
    use: ["ผังไฟล์ธีม Neovim น้ำเงิน Neovim เขียว และ nvim-tree ดำ", "ตัวสำรองของ Consolas"],
    big: "Aa",
    lang: "en",
    tree: "Cascadia Mono",
    link: G + "Cascadia+Mono",
  },
  {
    id: "vga",
    label: "IBM VGA 8x16",
    by: "VileR วาดตามจอ IBM",
    kind: "ตัวอักษรจุดภาพของจอ DOS",
    use: ["ผังไฟล์ธีม Norton Commander"],
    big: "Aa",
    lang: "en",
    tree: "Web IBM VGA 8x16",
    link: "int10h.org/oldschool-pc-fonts",
  },
  {
    id: "vt323",
    label: "VT323",
    by: "Peter Hull",
    kind: "ตัวอักษรจุดภาพของเทอร์มินัล DEC VT320",
    use: ["ผังไฟล์ธีมจอเขียว"],
    big: "Aa",
    lang: "en",
    tree: "VT323",
    link: G + "VT323",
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
