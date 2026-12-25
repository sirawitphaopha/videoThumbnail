/** กดปุ่มด้วยเมาส์แล้วปล่อยโฟกัส Space จึงเล่นหรือหยุดหนัง ไม่กดปุ่มเดิมซ้ำ · ปลายฉากเก็บไว้ใช้ลูกศร
    กดด้วยแป้นพิมพ์ detail เป็นศูนย์ โฟกัสอยู่ที่เดิม */
export const letGo = (e: React.MouseEvent) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>("button");
  if (e.detail && btn && !btn.hasAttribute("data-sp-edge")) btn.blur();
};
