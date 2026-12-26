/* ไฟล์นี้ทำอะไร กับความหมายของแต่ละคำในชื่อไฟล์ (BUGS ข้อ 1225.7)
   คำอธิบายเขียนที่ scripts/file-about/ ความหมายของคำอยู่ scripts/lib/name-words.json */
import type { Card } from "./cardData";

export function About({ c }: { c: Card }) {
  if (c.about.length)
    return (
      <div className="fc-about" data-fc-about="new">
        {c.about.map((x) => (
          <p key={x}>{x} </p>
        ))}
      </div>
    );
  return (
    <div className="fc-about" data-fc-about="head">
      <p>{c.f.short || "ไฟล์นี้ยังไม่มีคำอธิบาย"}</p>
      <p className="small">ยังไม่ได้เขียนแบบอ่านง่าย ข้อความนี้มาจากหัวไฟล์</p>
    </div>
  );
}

export function Names({ c, onDict }: { c: Card; onDict: (word: string) => void }) {
  if (!c.words.length) return <p className="fc-none">พจนานุกรมมีเฉพาะชื่อไฟล์โค้ด</p>;
  return (
    <div className="fc-names">
      {c.words.map((w, i) => (
        <button key={i} type="button" onClick={() => onDict(w.word)} title="ดูว่าไฟล์ไหนใช้คำนี้" data-fc-word={w.word}>
          <b>{w.word}</b>
          {w.full && <em>{w.full}</em>}
          <span>{w.thai}</span>
        </button>
      ))}
    </div>
  );
}
