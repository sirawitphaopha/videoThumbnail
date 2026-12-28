/* แผงของตัวอักษรที่เลือก เสียงอ่าน ความหมาย และที่ที่คลังใช้ตัวนี้ (BUGS ข้อ 1037 1037.1) */
import { KINDS, kindOf, type CharUse } from "../../../lib/charCount";
import type { Kanji } from "../../../lib/kanjiDict";
import KanjiFacts from "../../../components/kanji/KanjiFacts";

const NAMES = 24,
  TITLES = 12;
const n = (x: number) => x.toLocaleString("en-US");

/** ชื่อเรื่องที่ตัวอักษรนี้เป็นตัวเน้น */
function Marked({ text, char }: { text: string; char: string }) {
  return (
    <>
      {text.split(char).map((x, i) => (
        <span key={i}>
          {i > 0 && <mark>{char}</mark>}
          {x}
        </span>
      ))}
    </>
  );
}

type Props = { char: string; k: Kanji | undefined; use: CharUse | undefined; titleOf: Map<string, string> };
export default function KanjiCard({ char, k, use, titleOf }: Props) {
  const kind = KINDS.find((x) => x.id === kindOf(char))?.label;
  return (
    <aside className="kj-card" data-kj-card={char}>
      <div key={char} className="kj-top">
        <div className="kj-big" lang="ja">
          {char}
        </div>
        <div className="kj-kind">{kind}</div>
        <div className="kj-sum">
          <span data-kj-names={use?.names.length ?? 0}>
            <b>{n(use?.names.length ?? 0)}</b> คนใช้ในชื่อ
          </span>
          <span data-kj-titles={use?.titles ?? 0}>
            <b>{n(use?.titles ?? 0)}</b> ครั้งในชื่อเรื่อง
          </span>
        </div>
        <KanjiFacts char={char} k={k} />
        {!!use?.names.length && (
          <>
            <h5>นักแสดงที่ใช้ตัวนี้</h5>
            <div className="kj-names" lang="ja">
              {use.names.slice(0, NAMES).map((x) => (
                <span key={x}>
                  <Marked text={x} char={char} />
                </span>
              ))}
              {use.names.length > NAMES && <small>และอีก {n(use.names.length - NAMES)} คน</small>}
            </div>
          </>
        )}
      </div>
      {!!use?.codes.length && (
        <>
          <h5>ชื่อเรื่องที่ใช้ตัวนี้ {n(use.codes.length)} เรื่อง</h5>
          {/* เลื่อนเฉพาะรายชื่อเรื่อง เปลี่ยนตัวอักษรแล้วเริ่มบนสุดใหม่ (BUGS ข้อ 1326) */}
          <ul key={char} className="kj-titles" tabIndex={0} aria-label="ชื่อเรื่องที่ใช้ตัวนี้">
            {use.codes.slice(0, TITLES).map((c) => (
              <li key={c}>
                <b className="jcode">{c}</b>
                <span lang="ja">
                  <Marked text={titleOf.get(c) ?? ""} char={char} />
                </span>
              </li>
            ))}
            {use.codes.length > TITLES && (
              <li>
                <small>และอีก {n(use.codes.length - TITLES)} เรื่อง</small>
              </li>
            )}
          </ul>
        </>
      )}
    </aside>
  );
}
