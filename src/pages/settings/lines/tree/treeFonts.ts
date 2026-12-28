/* ฟอนต์ของธีมผังไฟล์ ตามที่โปรแกรมต้นทางใช้จริง (BUGS ข้อ 1305 · docs/wiki/ผังไฟล์.md)
   ฟอนต์ที่แจกต่อไม่ได้ใช้ตัวในเครื่อง ไม่มีก็ใช้ตัวที่ใกล้ที่สุด · อักษรไทยที่ฟอนต์นั้นไม่มีใช้ฟอนต์ของโปรแกรม */
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/dejavu-mono/400.css";
import "@fontsource/dejavu-mono/700.css";
import "@fontsource/cascadia-mono/400.css";
import "@fontsource/cascadia-mono/600.css";
import "@fontsource/vt323/400.css";

/** family รายชื่อฟอนต์เรียงตามที่อยากได้ · size จุด · flat มีน้ำหนักเดียว ห้ามเบราว์เซอร์ปั้นตัวหนาให้ จุดภาพจะเบลอ · bare ไม่มีอักษรวาดเส้นกิ่ง */
export type TreeFont = { family: string; size: number; flat?: boolean; bare?: boolean };
const own = (...names: string[]) => [...names.map((n) => `"${n}"`), "var(--font)"].join(", ");

export const TREE_FONTS = {
  /** ฟอนต์ของโปรแกรมนี้ */ app: { family: "var(--font)", size: 13.5 },
  /** VS Code กับ Sublime Text บน Windows ใช้ฟอนต์ของระบบ */ segoe: { family: own("Segoe UI"), size: 13.5 },
  /** หน้าต่างของโปรแกรม JetBrains */ inter: { family: own("Inter"), size: 13 },
  /** mac ใช้ SF Pro ซึ่งแจกต่อไม่ได้ Inter ใกล้ที่สุด */ sf: { family: own("SF Pro Text", "Inter"), size: 13 },
  /** Terminal ของ mac ใช้ SF Mono กับ Menlo ซึ่งแจกต่อไม่ได้ Menlo ดัดแปลงจากตัวนี้ */
  menlo: { family: own("SF Mono", "Menlo", "DejaVu Mono", "DejaVu Sans Mono"), size: 12.5 },
  /** Neovim ใช้ฟอนต์ของหน้าต่าง Terminal ที่เปิด Windows Terminal ใช้ตัวนี้ */
  cascadia: { family: own("Cascadia Mono"), size: 13 },
  /** โค้ดบน GitHub และ VS Code ใน Windows กับ Command Prompt */ consolas: { family: own("Consolas"), size: 13 },
  /** Windows XP */ tahoma: { family: own("Tahoma"), size: 13 },
  /** Windows 98 ใช้ MS Sans Serif ตัวนี้คือรุ่นที่ย่อขยายได้ */ sans98: { family: own("Microsoft Sans Serif"), size: 13 },
  /** จอ DOS ตัวอักษรสูง 16 จุดภาพ ขนาดอื่นเบลอ */ vga: { family: own("Web IBM VGA 8x16", "Consolas"), size: 16, flat: true },
  /** จอเทอร์มินัล DEC VT320 */ vt: { family: own("VT323", "Consolas"), size: 16, flat: true, bare: true },
} satisfies Record<string, TreeFont>;
export type TreeFontId = keyof typeof TREE_FONTS;
export const treeFont = (id: TreeFontId): TreeFont => TREE_FONTS[id];
