import { expect, it } from "vitest";
import { TREE_FONTS } from "../../pages/settings/lines/tree/treeFonts";
import { THEMES } from "../../pages/settings/lines/tree/treeThemes";
import { FONT_LIST } from "./list";

// เปลี่ยนฟอนต์ของธีมแล้วลืมแก้คำบรรยายว่าใช้กับอะไร ข้อนี้ฟ้อง (BUGS ข้อ 1317)
it.each(THEMES.map((t) => [t.name, t.font] as const))("ธีม %s มีชื่ออยู่ในที่ใช้ของฟอนต์ที่ธีมนั้นใช้", (name, font) => {
  const family = TREE_FONTS[font].family;
  // ฟอนต์ของ mac แจกต่อไม่ได้ ใช้ตัวแรกในรายชื่อที่โปรแกรมมี
  const item = FONT_LIST.filter((f) =>
    f.tree ? family.includes(`"${f.tree}"`) : f.id === "sarabun" && font === "app",
  ).sort((a, b) => family.indexOf(a.tree ?? "") - family.indexOf(b.tree ?? ""))[0];
  expect(item?.use.join(" ")).toContain(name);
});

it("ทุกฟอนต์บอกที่ใช้อย่างน้อยหนึ่งที่", () => {
  expect(FONT_LIST.filter((f) => !f.use.length || f.use.some((u) => u.includes("·"))).map((f) => f.id)).toEqual([]);
});
