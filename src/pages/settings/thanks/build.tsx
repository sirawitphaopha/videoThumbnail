/* หน้าขอบคุณ ห้องสมุดที่ใช้สร้างโปรแกรม ฟอนต์ ไอคอน และชุดเทคโนโลยี (แยกจาก settings/data.tsx BUGS ข้อ 726)
   เลขรุ่นต้องตรงกับที่ใช้จริง ตัวเช็ก scripts/check-thanks-versions.mjs */
import { IbCrop, IbTable, IcPalette, IcSettings, IcShelf } from "../../../components/icons";
import type { ThanksGroup } from "./types";

export const BUILD: ThanksGroup[] = [
  {
    title: "ใช้สร้างโปรแกรม",
    note: "ซอร์สโค้ดของห้องสมุดเหล่านี้รวมอยู่ในตัวโปรแกรมตอนสร้าง สัญญาอนุญาตของห้องสมุดทุกตัวอยู่ในไฟล์ tools\\licenses\\THIRD-PARTY-Rust.txt กับ THIRD-PARTY-npm.txt",
    files: ["", "THIRD-PARTY-Rust.txt", "THIRD-PARTY-npm.txt"],
    rows: [
      {
        icon: <IcSettings />,
        name: "Claude",
        what: "ตัวช่วยเขียนโปรแกรม คือ Claude Code กับโมเดล Claude Opus 5.5 ของ Anthropic",
        tag: "Anthropic",
        url: "claude.com/claude-code",
      },
      // BUGS ข้อ 122 · เดิมอยู่กลุ่มไอเดียว่า ตัวดูซับแบบตารางบรรทัด แต่หน้าแก้ซับแปลวิธีจากซอร์ส Aegisub มาใช้จริง ใส่ประกาศลิขสิทธิ์เดิมไว้หัวไฟล์ (subdoc.rs vidframes.rs และไฟล์หน้าแก้ซับ)
      {
        icon: <IbTable />,
        name: "Aegisub",
        ver: "3.5.1",
        what: "หน้าแก้ซับแปลวิธีจากซอร์สของ Aegisub\nอ่านเขียนซับ ตั้งเวลา และเครื่องมือบนภาพ",
        tag: "BSD, ISC",
        url: "aegisub.org",
      },
      {
        icon: <IcSettings />,
        name: "Rust",
        ver: "1.100.1",
        what: "ฝั่งหลังบ้านทั้งหมด ทั้งอ่านไฟล์ เรียกเครื่องมือ และเขียนไฟล์ (รุ่นที่ใช้สร้างโปรแกรม)",
        tag: "MIT, Apache-2.0",
        url: "rust-lang.org",
      },
      {
        icon: <IcShelf />,
        name: "Tauri",
        ver: "2.13.1",
        what: "โครงโปรแกรมบน Windows",
        tag: "MIT, Apache-2.0",
        url: "tauri.app",
      },
      {
        icon: <IbTable />,
        name: "TypeScript",
        ver: "7.1.2",
        what: "ภาษาที่เขียนหน้าจอทั้งหมด",
        tag: "Apache-2.0",
        url: "typescriptlang.org",
      },
      {
        icon: <IbTable />,
        name: "Vite",
        ver: "8.4.4",
        what: "ตัวสร้างหน้าจอ รวมไฟล์ตอนสร้างโปรแกรม",
        tag: "MIT",
        url: "vite.dev",
      },
      { icon: <IbTable />, name: "React", ver: "19.3.1", what: "หน้าจอทั้งหมด", tag: "MIT", url: "react.dev" },
      {
        icon: <IbCrop />,
        name: "image (Rust)",
        ver: "0.25.10",
        what: "อ่าน ครอป และเข้ารหัสรูป",
        tag: "MIT, Apache-2.0",
        url: "github.com/image-rs/image",
      },
      // ตัวตัดคำไทยของตัวแก้คำ OCR (BUGS ข้อ 236.11) · ลิงก์ต้องอยู่ใน THANK_LINKS ของ latest.rs
      {
        icon: <b>ข</b>,
        name: "kham",
        ver: "0.8.2",
        what: "ตัดคำไทยให้หน้า OCR ชี้คำไทยที่อ่านผิด\nพร้อมรายการคำไทย 62,102 คำที่ฝังมาในตัว",
        tag: "MIT, Apache-2.0",
        url: "github.com/preedep/kham",
      },
      {
        icon: <b>ค</b>,
        name: "nlpo3",
        ver: "1.4.0",
        what: "ตัวตัดคำไทยของทีม PyThaiNLP\nเลือกแทน kham ได้ในตัวเลือกการอ่าน",
        tag: "Apache-2.0",
        url: "github.com/PyThaiNLP/nlpo3",
      },
      {
        icon: <IcSettings />,
        name: "crate อื่น ๆ",
        sub: "(ห้องสมุด Rust)",
        what: "อ่านเขียนข้อมูล แปลงรูป คิดค่า hash และ OCR\nรายชื่อทุกตัวอยู่ในไฟล์รวมสัญญา",
        tag: "MIT, Apache-2.0, MPL-2.0",
        url: "crates.io",
        file: "THIRD-PARTY-Rust.txt",
      },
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
      // ไอคอนทั้งโปรแกรมตั้งต้น (BUGS ข้อ 608) · ลิงก์ต้องอยู่ใน THANK_LINKS ของ latest.rs · สัญญาอยู่ tools/licenses/Lucide-ISC.txt
      {
        icon: <IcPalette />,
        name: "Lucide",
        ver: "1.94.0",
        what: "ไอคอนทุกปุ่มทั้งโปรแกรม (ตั้งต้น)\nชุดเดิมที่วาดเองยังเลือกได้ในหน้าตั้งค่า",
        tag: "ISC",
        url: "lucide.dev",
      },
      {
        icon: <IcPalette />,
        name: "ไอคอนในหน้านี้",
        what: "Simple Icons กับ SVG Logos (CC0) Icons8 Wikimedia Commons และไอคอนจากตัวโปรแกรมของแต่ละโครงการ",
        tag: "ตามแต่ละรูป",
        url: "simpleicons.org, icons8.com, commons.wikimedia.org",
      },
    ],
  },
];

/** ชุดเทคโนโลยีที่ใช้ทำโปรแกรม แสดงในหน้าต่างที่กดเปิดจากหน้าขอบคุณ (BUGS ข้อ 236.3.1) · แถวละ ส่วน ชื่อการ์ดที่ใช้ไอคอน คำอธิบาย · รุ่นตรงกับการ์ด */
export const TECH_STACK: [string, string[], string][] = [
  [
    "โครงโปรแกรม",
    ["Tauri"],
    "Tauri 2.13.1 สร้างโปรแกรมบน Windows 64 บิต หน้าจอแสดงผ่าน Microsoft Edge WebView2 ที่มากับ Windows",
  ],
  ["หน้าจอ", ["React", "TypeScript", "Vite"], "React 19.3.1 เขียนด้วย TypeScript 7.1.2 รวมไฟล์ด้วย Vite 8.4.4"],
  ["หลังบ้าน", ["Rust", "image (Rust)"], "Rust 1.100.1 อ่านเขียนไฟล์ เรียกเครื่องมือ คิดค่า hash และแปลงรูป"],
  [
    "ไฟล์หนัง",
    ["MKVToolNix", "FFmpeg", "MediaInfo"],
    "MKVToolNix 103.0 แก้ไฟล์ MKV · FFmpeg 9.1 แปลงและอ่านภาพเสียง · MediaInfo 26.12 อ่านข้อมูลไฟล์",
  ],
  ["ดูหนัง", ["mpv (libmpv)"], "mpv 0.42.0 ฝังในหน้าต่างโปรแกรม ถอดภาพด้วยการ์ดจอ"],
  [
    "แปลงเสียง",
    ["FLAC", "LAME กับ libmpg123", "opus-tools", "WavPack", "Monkey's Audio", "TAK"],
    "FLAC LAME opus-tools WavPack qaac Monkey's Audio และ TAK",
  ],
  ["รูป HEIC AVIF", ["libheif กับ libde265"], "libheif libde265 x265 aom และ dav1d"],
  [
    "ซับรูปและ OCR",
    ["PaddleOCR", "ONNX Runtime", "Subtitle Edit", "BDSup2Sub++"],
    "PaddleOCR บน ONNX Runtime 1.32.0 · Tesseract 5.5.3 · Hunspell ตรวจคำ · SUPer กับ BDSup2Sub++ สร้างซับ PGS",
  ],
  ["ฟอนต์", [], "Sarabun ออกแบบโดย Cadson Demak ชื่อโปรแกรมใช้ Fraunces Gloock DM Serif Display รหัสเรื่องใช้ Roboto"],
  ["ตัวช่วยเขียนโปรแกรม", ["Claude"], "Claude Code กับโมเดล Claude Opus 5.5 ของ Anthropic"],
];
