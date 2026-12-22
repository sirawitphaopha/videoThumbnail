/* เสียงของชื่อโรมัน ไม่สนระบบสะกด ใช้เทียบชื่อข้ามเว็บ (BUGS ข้อ 1035.1)
   Shirato กับ Sirato · Hazuki กับ Haduki · Kujo กับ Kujou · Luna กับ Runa ได้ค่าเดียวกัน */
const SPELL: [RegExp, string][] = [
  [/ssh/g, "sh"],
  [/tch/g, "ch"],
  [/sh(?=[aueo])/g, "sy"],
  [/ch(?=[aueo])/g, "ty"],
  [/shi/g, "si"],
  [/chi/g, "ti"],
  [/tsu/g, "tu"],
  // r18.dev เขียน づき ว่า tzuki เช่น Hatzuki · JavLibrary เขียน dzuki เช่น Shidzuki
  [/tz|dz/g, "z"],
  [/j(?=[aueo])/g, "zy"],
  [/ji|di/g, "zi"],
  [/du/g, "zu"],
  [/fu/g, "hu"],
  [/l/g, "r"],
  [/v/g, "b"],
  [/zyy/g, "zy"],
  [/oh(?![aiueo])/g, "o"],
  [/m(?=[bpm])/g, "n"],
];
/** ชื่อหรือท่อนหนึ่งของชื่อ เหลือแต่เสียง ไม่มีช่องว่าง */
export function nameSound(s: string): string {
  let t = s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
  for (const [from, to] of SPELL) t = t.replace(from, to);
  for (let prev = ""; prev !== t;) {
    prev = t;
    t = t.replace(/ou|oo/g, "o").replace(/uu/g, "u").replace(/ii/g, "i").replace(/aa/g, "a");
  }
  return t;
}
/** เสียงกลับเป็นตัวสะกดเฮปเบิร์นไว้แสดงบนจอ si เป็น shi · tyu เป็น chu */
export const showSound = (s: string): string =>
  s
    .replace(/hu/g, "fu")
    .replace(/sy|s(?=i)/g, "sh")
    .replace(/ty|t(?=i)/g, "ch")
    .replace(/zy|z(?=i)/g, "j")
    .replace(/tu/g, "tsu");
