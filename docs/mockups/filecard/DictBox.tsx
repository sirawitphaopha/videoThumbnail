/* หน้ารวมความหมายของทุกคำในชื่อไฟล์ คำ คำเต็ม คำแปล ค้นหาได้ กดคำแล้วเห็นว่าไฟล์ไหนใช้ (มอค BUGS ข้อ 1214.2) */
import { useMemo, useState } from "react";
import Dialog from "../../../src/components/Dialog";
import { IcClose } from "../../../src/components/icons";
import SearchBox from "../../../src/components/SearchBox";
import { searchByName } from "../../../src/lib/thaiSearch";
import { fmt } from "../../../src/pages/settings/lines/lineCalc";
import type { Cards } from "./cardData";
import { FileLink } from "./CardBits";
import { Why } from "./tips";

type Props = { all: Cards; start: string; onGo: (i: number) => void; onClose: () => void };
const FILES_SHOWN = 40;

export default function DictBox({ all, start, onGo, onClose }: Props) {
  const [typed, setTyped] = useState("");
  const [word, setWord] = useState(start || all.words[0].word);
  const found = useMemo(() => searchByName(all.words, typed, (w) => `${w.word} ${w.full} ${w.thai}`), [all, typed]);
  const now = all.words.find((w) => w.word === word) ?? all.words[0];
  const files = [...now.files].sort((a, b) => all.cards[b].usedBy.length - all.cards[a].usedBy.length);
  return (
    <Dialog
      open
      kind="menu"
      width={4000}
      onClose={onClose}
      title={
        <span className="fc-dicthead">
          พจนานุกรมชื่อไฟล์ <small>{fmt(all.words.length)} คำ</small>
          <Why of="dict" />
          <span className="fc-gap" />
          <SearchBox
            value={typed}
            onChange={setTyped}
            placeholder="ค้นคำอังกฤษหรือไทย"
            label="ค้นในพจนานุกรม"
            swapLabel={found.swapped ? found.used : ""}
            width={260}
          />
          <button type="button" className="btn btn-main" onClick={onClose}>
            <IcClose size={15} />
            ปิด
          </button>
        </span>
      }
    >
      <div className="fc-dict" data-fc-dict data-keepcolor>
        <div className="fc-dictlist" role="listbox" aria-label="คำทั้งหมด">
          {found.items.map((w) => (
            <button
              key={w.word}
              type="button"
              role="option"
              aria-selected={w.word === now.word}
              className={w.word === now.word ? "on" : ""}
              ref={w.word === start ? (el) => el?.scrollIntoView({ block: "center" }) : undefined}
              onClick={() => setWord(w.word)}
            >
              <b>{w.word}</b>
              <em>{w.full}</em>
              <span>{w.thai}</span>
              <small>{fmt(w.files.length)}</small>
            </button>
          ))}
          {!found.items.length && <p className="fc-none">ไม่มีคำนี้ในพจนานุกรม</p>}
        </div>
        <div className="fc-dictfiles">
          <h5>{now.word}</h5>
          {now.full && <p>ย่อมาจาก {now.full}</p>}
          <p>{now.thai}</p>
          <small>ใช้ในชื่อ {fmt(files.length)} ไฟล์</small>
          <div>
            {files.slice(0, FILES_SHOWN).map((i) => (
              <FileLink key={i} c={all.cards[i]} go={onGo} />
            ))}
            {files.length > FILES_SHOWN && <p className="small">และอีก {fmt(files.length - FILES_SHOWN)} ไฟล์</p>}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
