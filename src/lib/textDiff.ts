/** เทียบข้อความสองแบบทีละตัวอักษรที่ตาเห็น บอกว่าตรงไหนต่าง (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 173)
    same มีทั้งสองข้าง · gone มีเฉพาะข้างแรก · neu มีเฉพาะข้างหลัง */
export type DiffPart = { kind: "same" | "gone" | "neu"; text: string };

// สระกับวรรณยุกต์ไทยติดไปกับพยัญชนะ ไม่แยกเป็นตัวลอย
const cut = new Intl.Segmenter("th", { granularity: "grapheme" });
const letters = (s: string) => [...cut.segment(s)].map((x) => x.segment);

/** ยาวกว่านี้ไม่ใช่ซับหนึ่งภาพ ไม่ไล่ทีละตัว */
const MOST = 600;

export function textDiff(a: string, b: string): DiffPart[] {
  const x = letters(a);
  const y = letters(b);
  if (x.length > MOST || y.length > MOST)
    return a === b
      ? [{ kind: "same", text: a }]
      : [
          { kind: "gone", text: a },
          { kind: "neu", text: b },
        ];
  // ความยาวของส่วนที่เหมือนกันตั้งแต่ตำแหน่งนี้ถึงท้าย
  const wide = y.length + 1;
  const len = new Uint16Array((x.length + 1) * wide);
  const same = (i: number, k: number) => len[i * wide + k] ?? 0;
  for (let i = x.length - 1; i >= 0; i--)
    for (let k = y.length - 1; k >= 0; k--)
      len[i * wide + k] = x[i] === y[k] ? same(i + 1, k + 1) + 1 : Math.max(same(i + 1, k), same(i, k + 1));
  const out: DiffPart[] = [];
  const put = (kind: DiffPart["kind"], text: string) => {
    const last = out.at(-1);
    if (last?.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let k = 0;
  for (const [i, letter] of x.entries()) {
    // ตัวของข้างหลังที่ข้ามไปแล้วส่วนที่เหมือนกันยังยาวเท่าเดิม คือตัวที่ข้างแรกไม่มี
    while (k < y.length && letter !== y[k] && same(i, k + 1) > same(i + 1, k)) put("neu", y[k++] ?? "");
    if (letter === y[k]) {
      put("same", letter);
      k++;
    } else put("gone", letter);
  }
  if (k < y.length) put("neu", y.slice(k).join(""));
  return out;
}
