// นับกฎของ CSS ใช้ร่วมกันในตัวเฝ้าขนาดไฟล์กับตัวจัดบรรทัด (BUGS ข้อ 733)
/** CSS นับจำนวนกฎ ไม่นับบรรทัด (BUGS ข้อ 733) · Prettier แตกกฎหนึ่งเป็นราวหกบรรทัด ไฟล์เดิมยาวขึ้นราวสี่เท่าครึ่งทั้งที่เนื้อเท่าเดิม นับกฎแล้วจัดหรือยังไม่จัดได้เลขเดียวกัน
    150 กฎจัดแล้วราว 900 บรรทัด · @media @container @supports @layer เป็นกล่องครอบ ไม่นับเป็นกฎ จังหวะใน @keyframes ไม่นับ */
export const CSS_WARN = 150,
  CSS_MAX = 200;
export function cssRules(text) {
  const s = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"[^"\n]*"|'[^'\n]*'/g, '""');
  let rules = 0,
    frames = 0;
  const open = [];
  for (const m of s.matchAll(/([^{};]*)([{};])/g)) {
    if (m[2] === "{") {
      const head = m[1].trim(),
        kind = /^@keyframes\b|^@-\w+-keyframes\b/.test(head)
          ? "frames"
          : /^@(media|container|supports|layer|scope)\b/.test(head)
            ? "box"
            : "rule";
      if (kind === "frames") {
        rules++;
        frames++;
      } else if (kind === "rule" && !frames) rules++;
      open.push(kind);
    } else if (m[2] === "}" && open.pop() === "frames") frames--;
  }
  return rules;
}
