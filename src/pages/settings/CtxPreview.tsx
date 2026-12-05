/* ตัวอย่างเมนูคลิกขวาข้างรายการติ๊กในหน้าตั้งค่า (BUGS ข้อ 203.54 พี่กันสั่ง "เเละที่ปุ่มตั้งค่า เราอยากให้เอาตัวอย่างเเถบเมนูคลิกขวามาใส่ด้วย")
   หน้าตาเดียวกับเมนูจริง (คลาส mm ของ CtxMenu) วางนิ่งในการ์ด ไม่ลอย ไม่กดได้ · ข้อที่ติ๊กออกหายจากตัวอย่างทันที
   ไอคอนตามรหัสข้อ ตรงกับที่แต่ละหน้าใช้ · ข้อที่ของจริงกางเมนูย่อยมีลูกศร > ข้อให้ดาวเป็นแถวดาว */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { IbCrop, IbPencil, IbPlay, IbSave, IbTick, IbTrash, IcBitrate, IcCheck, IcCopy, IcExpand, IcFolder, IcFrames, IcGallery, IcGraph, IcInfo, IcLike, IcLink, IcMix, IcPoster, IcWatch } from "../../components/icons";
import { IcChapter, IcGoto, IcMarkIn, IcMarkOut, IcSpeaker, IcSpeed, IcSubBox } from "../watch/WatchMenu";
import { isShown, useCtxHidden, type MenuDef } from "../../lib/ctxMenus";

const s = 15;
const ICON: Record<string, ReactNode> = {
  watch: <IcWatch size={s} />, grab: <IcFrames size={s} />, grabScene: <IcFrames size={s} />, play: <IbPlay size={s} />, playWith: <IbPlay size={s} />, outside: <IbPlay size={s} />,
  rename: <IbPencil size={s} />, poster: <IcPoster size={s} />, cover: <IcPoster size={s} />, coverPick: <IcPoster size={s} />, rechange: <IcPoster size={s} />, change: <IcPoster size={s} />,
  check: <IcCheck size={s} />, checkFull: <IcCheck size={s} />, quick: <IcCheck size={s} />, full: <IcCheck size={s} />, info: <IcInfo size={s} />,
  reveal: <IcFolder size={s} />, revealOut: <IcFolder size={s} />, link: <IcLink size={s} />, av: <IcMix size={s} />, convert: <IcMix size={s} />, bitrate: <IcBitrate size={s} />,
  graph: <IcGraph size={s} />, graphSrc: <IcGraph size={s} />, graphOut: <IcGraph size={s} />, compare: <IcGraph size={s} />,
  recrop: <IbCrop size={s} />, crop: <IbCrop size={s} />, unlink: <IbTrash size={s} />, forget: <IbTrash size={s} />, remove: <IbTrash size={s} />, confirm: <IbTick size={s} />,
  copyPath: <IcCopy size={s} />, copyName: <IcCopy size={s} />, copyImg: <IcCopy size={s} />, copy: <IcCopy size={s} />,
  inGallery: <IcGallery size={s} />, open: <IcExpand size={s} />, exitFull: <IcExpand size={s} />, save: <IbSave size={s} />, saveHeic: <IbSave size={s} />,
  like: <IcLike size={s} />, unlike: <IcLike size={s} />, markIn: <IcMarkIn />, markOut: <IcMarkOut />,
  chapter: <IcChapter />, speed: <IcSpeed />, audio: <IcSpeaker />, sub: <IcSubBox />, goto: <IcGoto />,
};
/** ไอคอนที่ต่างจากรหัสเดียวกันในเมนูอื่น · รายการเปิดล่าสุดของหน้ากราฟเสียง ข้อ open คือดูกราฟ */
const ICON_IN: Record<string, Record<string, ReactNode>> = { recent: { open: <IcGraph size={s} /> } };
/** ข้อที่ของจริงกางเมนูย่อย */
const SUB = new Set(["save", "playWith", "chapter", "speed", "audio", "sub", "goto", "outside"]);
const STAR = "M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z";

export default function CtxPreview({ m }: { m: MenuDef }) {
  useCtxHidden();
  // รหัสซ้ำในทะเบียน (ข้อเดียวกันสองตำแหน่ง) ขึ้นครั้งเดียว
  const items = m.items.filter((it, i) => isShown(m.id, it.id) && m.items.findIndex((x) => x.id === it.id) === i);
  // หมายเหตุของข้อที่ขึ้นเฉพาะบางตอน เขียนนอกเมนูทางซ้าย ลูกศรชี้ข้อนั้น ไม่ใส่วงเล็บในชื่อข้อเพราะเมนูจริงไม่มี (BUGS ข้อ 203.54.1)
  const notes = items.filter((it) => it.note);
  const box = useRef<HTMLDivElement>(null);
  const [tops, setTops] = useState<Record<string, number>>({});
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const t: Record<string, number> = {};
    for (const it of notes) { const r = el.querySelector<HTMLElement>(`[data-mm="${it.id}"]`); if (r) t[it.id] = r.offsetTop + r.offsetHeight / 2; }
    setTops((p) => (JSON.stringify(p) === JSON.stringify(t) ? p : t));
  });
  return (
    <div className={"ctxpv" + (notes.length ? " withnote" : "")}>
    {notes.map((it) => tops[it.id] != null && <div key={it.id} className="ctxnote small" style={{ top: tops[it.id] }} data-ctxnote={it.id}>{it.note}<svg width="22" height="12" viewBox="0 0 22 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 6h19M15 1l5 5-5 5" /></svg></div>)}
    <div ref={box} className="mm mm-demo" aria-hidden="true" inert data-ctxpreview={m.id}>
      <div className="mm-head"><span className="mm-run">{m.title}</span></div>
      {items.length === 0
        ? <div className="mm-empty small" data-mmempty>ซ่อนทุกข้อของเมนูนี้ไว้</div>
        : items.map((it) => it.id === "rate"
          ? <div key={it.id} className="mm-stars" data-mm={it.id}><span className="mm-lbl">{it.label}</span>
              {[1, 2, 3, 4, 5].map((n) => <span key={n} className="star"><svg width="14" height="14" viewBox="0 0 24 24" strokeWidth="2" strokeLinejoin="round"><path d={STAR} /></svg></span>)}</div>
          : <div key={it.id} className="mm-item" data-mm={it.id}>
              <span className="mm-ic">{ICON_IN[m.id]?.[it.id] ?? ICON[it.id]}</span><span className="mm-lbl">{it.label}</span>
              {SUB.has(it.id) && <svg className="mm-more" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>}
            </div>)}
    </div>
    </div>
  );
}
