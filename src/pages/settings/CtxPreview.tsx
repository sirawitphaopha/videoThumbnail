/* ตัวอย่างเมนูคลิกขวาข้างรายการติ๊กในหน้าตั้งค่า ใช้ตัวเมนูกลางตัวเดียวกับเมนูจริงแบบตัวอย่าง (demo) ชี้แล้วกางเมนูย่อยได้จริง
   ข้อ กลุ่ม เมนูย่อย ป้าย เหตุผลที่กดไม่ได้ โคลนจากภาพรวมที่เมนูจริงเก็บไว้ตอนเปิดครั้งล่าสุด (ctxMenus.ts snapOf · BUGS ข้อ 286 286.1 พี่กันสั่ง "หน้าตั้งค่า คือร่างโคลนจากขของจริงทุกแบบ")
   ยังไม่เคยเปิดเมนูนั้นในรอบไหนเลย ใช้รายการในทะเบียนกับไอคอนในตารางนี้แทน · เดิม (BUGS ข้อ 203.54 พี่กันสั่ง "เเละที่ปุ่มตั้งค่า เราอยากให้เอาตัวอย่างเเถบเมนูคลิกขวามาใส่ด้วย")
   หน้าตาเดียวกับเมนูจริง (คลาส mm ของ CtxMenu) วางนิ่งในการ์ด ไม่ลอย ไม่กดได้ · ข้อที่ติ๊กออกหายจากตัวอย่างทันที
   ไอคอนตามรหัสข้อ ตรงกับที่แต่ละหน้าใช้ · ข้อที่ของจริงกางเมนูย่อยมีลูกศร > ข้อให้ดาวเป็นแถวดาว */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import CtxMenu, { type CtxItem } from "../../components/CtxMenu";
import { CtxSample } from "./ctxSamples";
import {
  IbCrop,
  IbEraser,
  IbPencil,
  IbPlay,
  IbSave,
  IbTick,
  IbTrash,
  IcBitrate,
  IcCheck,
  IcClose,
  IcCopy,
  IcExpand,
  IcFile,
  IcFolder,
  IcFrames,
  IcGallery,
  IcGraph,
  IcInfo,
  IcLike,
  IcLink,
  IcMix,
  IcPaste,
  IcPoster,
  IcRefresh,
  IcSearch,
  IcWatch,
} from "../../components/icons";
import { IcScene } from "../../components/icons/encode";
import {
  IcChapter,
  IcGoto,
  IcMarkIn,
  IcMarkOut,
  IcSceneKeep,
  IcSkipSong,
  IcSpeaker,
  IcSpeed,
  IcSubBox,
} from "../../components/icons/watch";
import {
  iconSeen,
  isShown,
  itemsOf,
  snapOf,
  useCtxHidden,
  useCtxSeen,
  type MenuDef,
  type SnapItem,
} from "../../lib/ctxMenus";

const s = 15;
const ICON: Record<string, ReactNode> = {
  watch: <IcWatch size={s} />,
  grab: <IcFrames size={s} />,
  grabScene: <IcFrames size={s} />,
  play: <IbPlay size={s} />,
  playWith: <IbPlay size={s} />,
  outside: <IbPlay size={s} />,
  rename: <IbPencil size={s} />,
  poster: <IcPoster size={s} />,
  cover: <IcPoster size={s} />,
  coverPick: <IcPoster size={s} />,
  rechange: <IcPoster size={s} />,
  change: <IcPoster size={s} />,
  check: <IcCheck size={s} />,
  checkFull: <IcCheck size={s} />,
  quick: <IcCheck size={s} />,
  full: <IcCheck size={s} />,
  info: <IcInfo size={s} />,
  reveal: <IcFolder size={s} />,
  revealOut: <IcFolder size={s} />,
  link: <IcLink size={s} />,
  av: <IcMix size={s} />,
  convert: <IcMix size={s} />,
  bitrate: <IcBitrate size={s} />,
  graph: <IcGraph size={s} />,
  graphSrc: <IcGraph size={s} />,
  graphOut: <IcGraph size={s} />,
  compare: <IcGraph size={s} />,
  recrop: <IbCrop size={s} />,
  crop: <IbCrop size={s} />,
  unlink: <IbTrash size={s} />,
  forget: <IbTrash size={s} />,
  remove: <IbTrash size={s} />,
  confirm: <IbTick size={s} />,
  copyPath: <IcCopy size={s} />,
  copyName: <IcCopy size={s} />,
  copyImg: <IcCopy size={s} />,
  copy: <IcCopy size={s} />,
  inGallery: <IcGallery size={s} />,
  open: <IcExpand size={s} />,
  exitFull: <IcExpand size={s} />,
  save: <IbSave size={s} />,
  saveHeic: <IbSave size={s} />,
  like: <IcLike size={s} />,
  unlike: <IcLike size={s} />,
  markIn: <IcMarkIn />,
  markOut: <IcMarkOut />,
  keepScene: <IcSceneKeep />,
  scenes: <IcScene size={s} />,
  songs: <IcSkipSong size={s} />,
  chapter: <IcChapter />,
  speed: <IcSpeed />,
  audio: <IcSpeaker />,
  sub: <IcSubBox />,
  goto: <IcGoto />,
  // เปิดไฟล์อื่น ปิดหนัง ของหน้าดูหนัง (BUGS ข้อ 284 พี่กันบอก "เปิดไฟล์ เเละปิด ไม่มี icon")
  openOther: <IcFile size={s} />,
  closeMovie: <IcClose size={s} />,
};
/** ไอคอนที่ต่างจากรหัสเดียวกันในเมนูอื่น · รายการเปิดล่าสุดของหน้ากราฟเสียง ข้อ open คือดูกราฟ */
const ICON_IN: Record<string, Record<string, ReactNode>> = {
  recent: { open: <IcGraph size={s} /> },
  // สามเมนูของคลังหนังผู้ใหญ่ ไอคอนเดียวกับ JavTagChips JavBatchCells JavParts เดิมตัวอย่างไม่มีไอคอนจนกว่าจะเปิดเมนูจริง (BUGS ข้อ 711)
  javTag: {
    filter: <IcSearch size={s} />,
    merge: <IbTick size={s} />,
    hideAll: <IbEraser size={s} />,
    hideHere: <IcClose size={13} />,
    removeMine: <IcClose size={13} />,
  },
  javCode: { copyCode: <IcCopy size={s} />, pasteCode: <IcPaste size={s} />, reparseCode: <IcRefresh size={s} /> },
  "jav-actress-chip": { heart: <IcLike size={s} /> },
};
/** ข้อที่ของจริงกางเมนูย่อย */
const SUB = new Set(["save", "playWith", "chapter", "speed", "audio", "sub", "goto", "outside"]);

/** ข้อในทะเบียนเป็นข้อของตัวเมนูกลาง ไอคอนจากเมนูจริงก่อน แล้วค่อยตาราง */
const iconFor = (menu: string, id: string, fromSnap?: ReactNode) =>
  fromSnap ?? ICON_IN[menu]?.[id] ?? ICON[id] ?? iconSeen(menu, id);
const fromSnap = (menu: string, x: SnapItem, top: boolean): CtxItem => ({
  id: x.id,
  label: x.label,
  icon: top ? iconFor(menu, x.id, x.icon) : x.icon,
  why: x.why ?? null,
  on: x.on,
  hint: x.hint,
  tag: x.tag,
  lead: x.lead,
  sub: x.sub?.map((y) => fromSnap(menu, y, false)),
  stars: x.stars ? { value: x.stars.value, onRate: () => {} } : undefined,
});
/** ยังไม่เคยเห็นเมนูจริง ข้อที่มีเมนูย่อยใส่ข้อบอกให้ไปเปิดเมนูจริงก่อน */
const NO_SUB: CtxItem[] = [{ id: "_wait", label: "ข้อย่อยขึ้นหลังเปิดเมนูนี้ในหน้าจริงหนึ่งครั้ง", why: "ยังไม่เคยเปิดเมนูนี้ในหน้าจริง" }];

function groupsOf(m: MenuDef): CtxItem[][] {
  const reg = itemsOf(m).filter((it, i, a) => a.findIndex((x) => x.id === it.id) === i);
  const regItem = (it: { id: string; label: string }): CtxItem =>
    it.id === "rate"
      ? { id: it.id, label: it.label, stars: { value: 0, onRate: () => {} } }
      : { id: it.id, label: it.label, icon: iconFor(m.id, it.id), sub: SUB.has(it.id) ? NO_SUB : undefined };
  const snap = snapOf(m.id);
  if (!snap) return [reg.map(regItem)];
  const groups = snap.map((g) => g.map((x) => fromSnap(m.id, x, true)));
  // ข้อในทะเบียนที่เมนูจริงยังไม่เคยแสดง (ขึ้นเฉพาะบางตอน เช่นออกจากเต็มจอ) เป็นกลุ่มของตัวเอง วางก่อนข้อถัดไปในทะเบียน
  const has = (id: string) => groups.some((g) => g.some((x) => x.id === id));
  reg.forEach((it, i) => {
    if (has(it.id)) return;
    const next = reg.slice(i + 1).find((x) => has(x.id));
    const at = next ? groups.findIndex((g) => g.some((x) => x.id === next.id)) : groups.length;
    groups.splice(at, 0, [regItem(it)]);
  });
  return groups;
}

export default function CtxPreview({ m, report }: { m: MenuDef; report?: (g: CtxItem[][]) => void }) {
  const hidden = useCtxHidden();
  const seen = useCtxSeen();
  const groups = groupsOf(m);
  // หมายเหตุของข้อที่ขึ้นเฉพาะบางตอน เขียนนอกเมนูทางซ้าย ลูกศรชี้ข้อนั้น ไม่ใส่วงเล็บในชื่อ
  const notes = itemsOf(m).filter((it) => it.note && isShown(m.id, it.id));
  const box = useRef<HTMLDivElement>(null);
  const [tops, setTops] = useState<Record<string, number>>({});
  // วัดตอนมองเห็นเท่านั้น หัวข้อที่เตรียมไว้ล่วงหน้าตอนซ่อนอยู่วัดได้ศูนย์ทุกข้อ หมายเหตุไปกองทับกันบนสุด (BUGS ข้อ 728.1)
  // เปิดหัวข้อแล้วขนาดกล่องเปลี่ยนจากศูนย์ ตัวเฝ้าขนาดวัดให้ใหม่ก่อนจอวาด
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      if (!el.clientWidth) return;
      const t: Record<string, number> = {};
      const base = el.getBoundingClientRect().top;
      for (const it of itemsOf(m)) {
        const r = it.note && el.querySelector(`.mm-demo [data-mm="${it.id}"]`)?.getBoundingClientRect();
        if (r) t[it.id] = r.top - base + r.height / 2;
      }
      setTops((p) => (JSON.stringify(p) === JSON.stringify(t) ? p : t));
    };
    fit();
    const ro = new ResizeObserver(() => flushSync(fit));
    ro.observe(el);
    return () => ro.disconnect();
  }, [m, hidden, seen]);
  return (
    <div ref={box} className={"ctxpv" + (notes.length ? " withnote" : "")} data-ctxpreview={m.id}>
      {notes.map(
        (it) =>
          tops[it.id] != null && (
            <div key={it.id} className="ctxnote small" style={{ top: tops[it.id] }} data-ctxnote={it.id}>
              {it.note}
              <svg
                width="22"
                height="12"
                viewBox="0 0 22 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M1 6h19M15 1l5 5-5 5" />
              </svg>
            </div>
          ),
      )}
      {/* ชิ้นเมนูจริงของหน้านั้นทั้งชิ้น (ctxSamples.tsx BUGS ข้อ 286.3) · ชั้นวางว่างใช้รายการทะเบียน */}
      <CtxSample
        id={m.id}
        report={report}
        fallback={<CtxMenu demo menu={m.id} title={m.title} x={0} y={0} groups={groups} onClose={() => {}} />}
      />
    </div>
  );
}
