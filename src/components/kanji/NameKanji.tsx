/* หน้าต่างดูคันจิของชื่อนักแสดง กดจากชื่อในหน้าต่างเทียบข้อมูล (BUGS ข้อ 1037 พี่กันเลือกทั้งหน้าพจนานุกรมและกดจากชื่อ)
   แต่ละตัวบอกว่าในชื่อนี้อ่านเสียงไหน 花狩まい กับ Kagari Mai ได้ 花 ka 狩 gari */
import { useEffect, useState } from "react";
import type { Actress } from "../../lib/api";
import { bareKanji } from "../../lib/actressPeople";
import { useActressProfiles } from "../../lib/actressProfiles";
import { kindOf } from "../../lib/charCount";
import { loadKanji, type Kanji } from "../../lib/kanjiDict";
import type { Part } from "../../lib/kanjiReading";
import { explainName } from "../../lib/nameExplain";
import { fromProfile } from "../../lib/nameReaders";
import { showSound } from "../../lib/nameSound";
import { IcClose } from "../icons";
import Dialog from "../Dialog";
import { Skel } from "../ui";
import KanjiFacts from "./KanjiFacts";

/** ในชื่อนี้ตัวนี้อ่านว่าอะไร · คำที่แยกทีละตัวไม่ได้บอกเสียงของทั้งคำ */
function saidOf({ sound, word, odd }: Part): string {
  if (!sound) return "ไม่รู้ว่าอ่านเสียงไหน";
  const say = showSound(sound);
  if (word) return `${word} ${odd ? "อ่านพิเศษ" : "อ่าน"}รวมกันว่า ${say}`;
  return odd ? `อ่านพิเศษว่า ${say}` : `ในชื่อนี้อ่าน ${say}`;
}

export default function NameKanji({ who, onClose }: { who: Actress; onClose: () => void }) {
  const [dict, setDict] = useState<Map<string, Kanji> | null>(null),
    [err, setErr] = useState("");
  useEffect(() => {
    loadKanji().then(setDict, (e: unknown) => setErr(String(e)));
  }, []);
  // เว็บไม่ให้คานะ ใช้คานะจากประวัติ minnano-av ของคันจิเดียวกัน
  const profiles = useActressProfiles();
  const kana = who.kana?.trim() || (fromProfile(who, profiles)?.kana ?? "");
  const { parts, kind, wrongRoman } = explainName(bareKanji(who.kanji), kana, who.romaji);
  return (
    <Dialog
      open
      kind="menu"
      onClose={onClose}
      title="คันจิในชื่อ"
      width={1400}
      height="min(100%, 780px)"
      actions={
        <button type="button" className="btn btn-ghost" onClick={onClose} data-kj-close>
          <IcClose size={14} />
          ปิด
        </button>
      }
    >
      <div className="kj-name" data-kj-name={who.kanji}>
        <b lang="ja">{who.kanji}</b>
        {who.romaji && <span>{who.romaji}</span>}
        {kana && <span lang="ja">{kana}</span>}
      </div>
      {wrongRoman && <div className="small kj-odd">ชื่อโรมันของเว็บนี้อ่านไม่ตรงกับคานะ เสียงข้างล่างมาจากคานะ</div>}
      {kind === "odd" && (
        <div className="small kj-odd" data-kj-odd>
          ชื่อนี้อ่านพิเศษ บางตัวไม่ได้อ่านตามพจนานุกรม
        </div>
      )}
      {kind === "unsure" && <div className="small kj-odd">ไม่มีคำอ่านคานะยืนยัน บอกเสียงทีละตัวไม่ได้</div>}
      {err ? (
        <div className="kj-none">เปิดพจนานุกรมไม่ได้ {err}</div>
      ) : !dict ? (
        <Skel w="100%" h={260} />
      ) : (
        <div className={`kj-parts n${Math.min(5, parts.length)}`}>
          {parts.map((x, i) => (
            <section key={i} data-kj-part={x.text} data-kj-sound={x.sound}>
              <div className="kj-mid" lang="ja">
                {x.text}
              </div>
              <div className="kj-said">{saidOf(x)}</div>
              {kindOf(x.text) === "kanji" && (
                <KanjiFacts char={x.text} k={dict.get(x.text)} sound={x.word || x.odd ? "" : x.sound} sideBySide />
              )}
            </section>
          ))}
        </div>
      )}
    </Dialog>
  );
}
