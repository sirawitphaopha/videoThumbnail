/* หน้าขอบคุณ การ์ดฟอนต์ทุกตัว วางในหัวข้อใช้สร้างโปรแกรมของ build.tsx (แยกออกมา BUGS ข้อ 1034) */
import type { ThanksGroup } from "./types";

export const FONT_ROWS: ThanksGroup["rows"] = [
  {
    icon: <b>ก</b>,
    name: "ฟอนต์ Sarabun",
    what: "ตัวหนังสือทั้งโปรแกรม ออกแบบโดย Cadson Demak ใช้ชุดจาก Fontsource",
    tag: "OFL",
    url: "fonts.google.com/specimen/Sarabun",
  },
  {
    icon: <b style={{ fontFamily: "'Fraunces Variable'", fontVariationSettings: "'SOFT' 100, 'WONK' 1" }}>M</b>,
    name: "ฟอนต์ Fraunces",
    what: "ฟอนต์ชื่อโปรแกรมตั้งต้น ออกแบบโดย Undercase Type ใช้ชุดจาก Fontsource",
    tag: "OFL",
    url: "fonts.google.com/specimen/Fraunces",
  },
  {
    icon: <b style={{ fontFamily: "Gloock", fontWeight: 400 }}>M</b>,
    name: "ฟอนต์ Gloock",
    what: "ฟอนต์ชื่อที่เลือกได้ ออกแบบโดย Duarte Pires ใช้ชุดจาก Fontsource",
    tag: "OFL",
    url: "fonts.google.com/specimen/Gloock",
  },
  {
    icon: <b style={{ fontFamily: "'DM Serif Display'", fontWeight: 400 }}>M</b>,
    name: "ฟอนต์ DM Serif Display",
    what: "ฟอนต์ชื่อที่เลือกได้ ออกแบบโดย Colophon\u00A0Foundry ใช้ชุดจาก Fontsource",
    tag: "OFL",
    url: "fonts.google.com/specimen/DM+Serif+Display",
  },
  {
    icon: <b className="f-roboto">R</b>,
    name: "ฟอนต์ Roboto",
    what: "ฟอนต์ของรหัสหนังทุกจุด เลือกเป็นฟอนต์ชื่อได้\nออกแบบโดย Christian Robertson",
    tag: "OFL",
    url: "fonts.google.com/specimen/Roboto",
  },
  {
    icon: <b style={{ fontFamily: "'Roboto Mono'" }}>M</b>,
    name: "ฟอนต์ Roboto Mono",
    what: "ชื่อไฟล์ในกล่องรายละเอียดของผังไฟล์\nออกแบบโดย Christian Robertson ใช้ชุดจาก Fontsource",
    tag: "OFL",
    url: "fonts.google.com/specimen/Roboto+Mono",
  },
  // ฟอนต์อักษรญี่ปุ่นที่เลือกได้ในหน้าตั้งค่า หัวข้อฟอนต์ (BUGS ข้อ 1034) · ลิงก์อยู่ THANK_LINKS ของ thank_links.rs
  {
    icon: <b lang="ja">の</b>,
    name: "ฟอนต์ Yu Gothic",
    what: "อักษรญี่ปุ่นทั้งโปรแกรม (ตั้งต้น)\nออกแบบโดย JIYUKOBO เป็นฟอนต์ที่มากับ Windows",
    tag: "ข้อตกลง MS",
    url: "learn.microsoft.com/typography/font-list/yu-gothic",
  },
  {
    icon: (
      <b lang="ja" style={{ fontFamily: "'JA Zen Kaku'" }}>
        の
      </b>
    ),
    name: "ฟอนต์ Zen Kaku Gothic New",
    what: "ฟอนต์อักษรญี่ปุ่นที่เลือกได้\nออกแบบโดย Yoshimichi\u00A0Ohira ใช้ชุดจาก Fontsource",
    tag: "OFL",
    url: "fonts.google.com/specimen/Zen+Kaku+Gothic+New",
  },
  {
    icon: (
      <b lang="ja" style={{ fontFamily: "'JA Plex'" }}>
        の
      </b>
    ),
    name: "ฟอนต์ IBM Plex Sans JP",
    what: "ฟอนต์อักษรญี่ปุ่นที่เลือกได้\nออกแบบโดย IBM ใช้ชุดจาก Fontsource",
    tag: "OFL",
    url: "fonts.google.com/specimen/IBM+Plex+Sans+JP",
  },
  {
    icon: (
      <b lang="ja" style={{ fontFamily: "'JA Shippori'" }}>
        の
      </b>
    ),
    name: "ฟอนต์ Shippori Mincho",
    what: "ฟอนต์อักษรญี่ปุ่นที่เลือกได้\nออกแบบโดย FONTDASU ใช้ชุดจาก Fontsource",
    tag: "OFL",
    url: "fonts.google.com/specimen/Shippori+Mincho",
  },
  {
    icon: (
      <b lang="ja" style={{ fontFamily: "'JA Zen Old'" }}>
        の
      </b>
    ),
    name: "ฟอนต์ Zen Old Mincho",
    what: "ฟอนต์อักษรญี่ปุ่นที่เลือกได้\nออกแบบโดย Yoshimichi\u00A0Ohira ใช้ชุดจาก Fontsource",
    tag: "OFL",
    url: "fonts.google.com/specimen/Zen+Old+Mincho",
  },
];
