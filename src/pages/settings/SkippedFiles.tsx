/* จำนวนไฟล์วิดีโอในโฟลเดอร์ที่ยังเปิดไม่ได้ เดิมข้ามไปเงียบ ๆ นับเรื่องแล้วไม่ครบโดยไม่รู้สาเหตุ (BUGS ข้อ 1424.3) */
export default function SkippedFiles({ skipped }: { skipped?: Record<string, number> }) {
  const kinds = Object.entries(skipped ?? {});
  if (!kinds.length) return null;
  const total = kinds.reduce((n, [, c]) => n + c, 0);
  return (
    <span style={{ color: "var(--warn-ink)" }} data-folder-skipped>
      {` ข้าม ${total} ไฟล์ที่ยังเปิดไม่ได้ (${kinds.map(([k]) => k.toUpperCase()).join(" ")})`}
    </span>
  );
}
