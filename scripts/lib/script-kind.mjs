// แยกสคริปต์ที่ไม่ใช่ตัวตรวจออกเป็นห้ากลุ่มตามหน้าที่ เดิมรวมเป็นก้อนเดียวชื่อ Other scripts (BUGS ข้อ 1179)
// ดูจากชื่อไฟล์ สคริปต์ใหม่ที่ชื่อไม่เข้าแบบไหนนับเป็นเครื่องมือเทส เพราะไฟล์ใน scripts/lib เกือบทั้งหมดตัวตรวจเรียกใช้

/** เรียงตามลำดับที่ตรวจ แบบแรกที่ตรงชนะ · ชื่อที่เทียบตัด scripts/ กับ lib/ ออกแล้ว */
const RULES = [
  // ตัวต้นแบบ การลองก่อนเขียนจริง และสคริปต์ค้นคว้า
  ["trial", /^(docs\/research\/|proto-|spike-|probe-|nsis-|\.tmp-)/],
  // หนัง เสียง ซับ และคลังตัวอย่างที่สร้างขึ้นไว้ให้เทสใช้
  ["media", /^(make-test-media|make-shelf-test|import-test-library|import-merge|sample-adult)/],
  // ข้อมูลที่ติดไปกับโปรแกรม และเครื่องมือที่โหลดมาแนบ
  ["gen", /^(make-|fetch-|font-facts|sfnt|third-party|rust-crate-notes|mi-wiki-)/],
  // จัดบรรทัด นับบรรทัด คุมขนาดไฟล์ ตัวบังคับกฎ คุมงานหนัก เปิดโปรแกรม และไฟล์ตั้งค่า
  [
    "care",
    /^(hooks\/|fmt-|lint-|file-|line-|live-line-stats|script-kind|edited-files|css-|clippy-count|missing-imports|heavy-|new-versions|ps1-bom|dev\.ps1|dev-app|[^/]+\.config\.)/,
  ],
];

/** กลุ่มของสคริปต์จากที่อยู่ไฟล์ */
export function scriptKind(p) {
  const name = p.replace(/^scripts\/(lib\/)?/, "");
  return RULES.find(([, re]) => re.test(name))?.[0] ?? "tool";
}
