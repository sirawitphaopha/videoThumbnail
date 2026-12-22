/* เสียงอ่าน ความหมาย ขีด ของตัวอักษรเดียว ใช้ทั้งหน้าพจนานุกรมคันจิและหน้าต่างดูคันจิของชื่อ (BUGS ข้อ 1037) */
import { kindOf } from "../../lib/charCount";
import { kanaToHepburn, toHira } from "../../lib/kana";
import { FROM_NOTE, gradeText, roman, type Kanji } from "../../lib/kanjiDict";
import { soundsOf, stopped } from "../../lib/kanjiReading";
import { nameSound } from "../../lib/nameSound";
import "../../styles/kanji.css";

const n = (x: number) => x.toLocaleString("en-US");
/** เสียงในพจนานุกรมตัวนี้คือเสียงที่ใช้ในชื่อไหม か.る ใช้แค่ ka ก็นับ */
const usedIn = (read: string, sound: string) =>
  [read, read.split(".")[0]!]
    .map((r) => nameSound(roman(r)))
    .some((r) => [r, ...stopped(r)].flatMap(soundsOf).includes(sound));

type ReadsProps = { label: string; list: string[]; sound: string; /** ไม่มีเสียงก็ยังขึ้นแถว */ keep: boolean };
function Reads({ label, list, sound, keep }: ReadsProps) {
  if (!list.length && !keep) return null;
  return (
    <div className="kj-line">
      <span className="k">{label}</span>
      <span className="kj-reads" lang="ja">
        {list.map((r) => (
          <span key={r} className={sound && usedIn(r, sound) ? "hit" : undefined}>
            {r} <i>{roman(r)}</i>
          </span>
        ))}
        {!list.length && "—"}
      </span>
    </div>
  );
}

/** ข้อมูลของตัวเดียว ใช้ในแผงขวาและหน้าต่างดูคันจิของชื่อ */
type Props = {
  char: string;
  k: Kanji | undefined;
  /** เสียงที่ใช้ในชื่อที่กำลังดู เน้นให้เห็นว่ามาจากเสียงไหน */ sound?: string;
  /** วางเทียบกันหลายตัว ทุกตัวต้องมีแถวครบเท่ากัน แถวที่ไม่มีข้อมูลขึ้นขีด (BUGS ข้อ 1040.2) */
  sideBySide?: boolean;
};
export default function KanjiFacts({ char, k, sound = "", sideBySide = false }: Props) {
  const kind = kindOf(char);
  if (kind !== "kanji")
    return (
      <div className="kj-line">
        <span className="k">อ่านว่า</span>
        <span className="kj-reads">
          <i>{char === "ー" ? "ขีดเสียงยาว ลากเสียงตัวหน้า" : kanaToHepburn(toHira(char)) || "ใช้คู่กับตัวหน้า"}</i>
        </span>
      </div>
    );
  if (!k)
    return (
      <div className="small">
        {char === "々" ? "เครื่องหมายซ้ำ อ่านเหมือนคันจิตัวหน้า เช่น 佐々木 (Sasaki)" : "ไม่มีในพจนานุกรม"}
      </div>
    );
  const facts = [`${k.strokes} ขีด`, gradeText(k.grade), k.freq ? `ใช้บ่อยอันดับ ${n(k.freq)}` : ""].filter(Boolean);
  return (
    <>
      <div className="kj-facts">
        {facts.map((x) => (
          <span key={x}>{x}</span>
        ))}
      </div>
      <Reads label="เสียงจีน" list={k.on} sound={sound} keep={sideBySide} />
      <Reads label="เสียงญี่ปุ่น" list={k.kun} sound={sound} keep={sideBySide} />
      <Reads label="ในชื่อคน" list={k.nanori} sound={sound} keep={sideBySide} />
      <div className="kj-line" data-kj-th>
        <span className="k">ไทย</span>
        <span>
          {k.th.join(", ") || (k.en.length ? "ยังไม่ได้แปล" : "ไม่มีความหมายในพจนานุกรม")}
          {k.unsure && (
            <span className="kj-unsure" data-kj-unsure>
              ยังไม่แน่ใจ
            </span>
          )}
        </span>
      </div>
      {(k.en.length > 0 || sideBySide) && (
        <div className="kj-line" data-kj-en>
          <span className="k">อังกฤษ</span>
          <span>{k.en.join(", ") || "—"}</span>
        </div>
      )}
      {k.from.length > 0 && (
        <div className="small kj-from">
          {k.from.map((x) => (
            <span key={x} data-kj-from={x}>
              {FROM_NOTE[x]}
            </span>
          ))}
        </div>
      )}
    </>
  );
}
