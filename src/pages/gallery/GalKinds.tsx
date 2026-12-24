/* แถวบนสุดของคลังภาพ เลือกชนิด ภาพนิ่ง ภาพเคลื่อนไหว ฉาก กับแท็กของฉาก (BUGS ข้อ 1113)
   แถวสูงคงที่ แท็กเรียงแถวเดียว ที่วางไม่หมดอยู่ในแผงแท็กทั้งหมด หน้าจึงไม่ขยับตามจำนวนแท็ก */
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { IcClose, IcFilter, IcGallery } from "../../components/icons";
import { IcDedup } from "../../components/icons/encode";
import { IcTag } from "../../components/icons/guide";
import { useClickOutside, useEscClose } from "../../lib/popup";
import { useDropPlacement } from "../../lib/popupFit";
import type { KindCounts, KindPick, TagCount } from "./galleryCalc";
import { KIND_ICON } from "./galleryIcons";

const n2 = (v: number) => v.toLocaleString("en-US");
const KINDS: { kind: KindPick; name: string; Icon: typeof IcGallery }[] = [
  { kind: "all", name: "ทั้งหมด", Icon: IcGallery },
  { kind: "still", name: "ภาพนิ่ง", Icon: KIND_ICON.still },
  { kind: "anim", name: "ภาพเคลื่อนไหว", Icon: KIND_ICON.anim },
  { kind: "scene", name: "ฉาก", Icon: KIND_ICON.scene },
];

type KindsProps = {
  kind: KindPick;
  onKind: (k: KindPick) => void;
  /** null คือยังอ่านรายการอยู่ */
  counts: KindCounts | null;
  words: TagCount[];
  tags: string[];
  onTag: (tag: string) => void;
  onClearTags: () => void;
  /** เฟรมละภาพเดียว · null ไม่มีเฟรมไหนมีภาพจากหลายไฟล์ */
  one: { on: boolean; hidden: number; flip: () => void } | null;
};
export default function GalKinds({ kind, onKind, counts, words, tags, onTag, onClearTags, one }: KindsProps) {
  return (
    <div className="galhead" data-gal-kinds>
      <div className="galrow">
        <div className="seg" role="group" aria-label="ชนิดของในคลัง">
          {KINDS.map(({ kind: k, name, Icon }) => (
            <button
              key={k}
              type="button"
              className={k === kind ? "on" : ""}
              aria-pressed={k === kind}
              onClick={() => onKind(k)}
              data-gal-kind={k}
            >
              <Icon size={14} />
              {name}
              {counts ? <span className="galnum">{n2(counts[k])}</span> : <span className="skel galnumskel" />}
            </button>
          ))}
        </div>
        {one && (
          <button
            type="button"
            className={"galmore" + (one.on ? " on" : "")}
            aria-pressed={one.on}
            title={one.on ? "กดเพื่อดูครบทุกภาพ" : "เฟรมที่มีภาพจากหลายไฟล์ เหลือภาพของต้นฉบับภาพเดียว"}
            onClick={one.flip}
            data-gal-one
          >
            <IcDedup size={14} />
            เฟรมละภาพเดียว
            {one.on && <span className="galnum">ซ่อนไป {n2(one.hidden)} ภาพ</span>}
          </button>
        )}
        {!!words.length && <Tags words={words} tags={tags} onTag={onTag} onClear={onClearTags} />}
      </div>
    </div>
  );
}

type TagsProps = { words: TagCount[]; tags: string[]; onTag: (tag: string) => void; onClear: () => void };
function Tags({ words, tags, onTag, onClear }: TagsProps) {
  const strip = useRef<HTMLDivElement>(null),
    more = useRef<HTMLButtonElement>(null),
    [open, setOpen] = useState(false),
    /** แท็กที่เลือกจากแผง เอามาไว้หน้าแถวให้เห็น · เลือกจากแถวไม่สลับที่ เมาส์ยังอยู่ที่ปุ่มเดิม */
    [front, setFront] = useState<string[]>([]);
  const lead = front.filter((t) => tags.includes(t)),
    row = [...lead.flatMap((t) => words.find((w) => w.tag === t) ?? []), ...words.filter((w) => !lead.includes(w.tag))],
    fit = useFit(strip, row.map((w) => `${w.tag} ${w.n}`).join("|"));
  return (
    <>
      <span className="galbreak" />
      <div ref={strip} className="galtags" role="group" aria-label="แท็กของฉาก">
        {row.map((w, i) => (
          <Tag key={w.tag} w={w} on={tags.includes(w.tag)} hidden={i >= fit} onTag={onTag} />
        ))}
      </div>
      {fit < row.length && (
        <button
          ref={more}
          type="button"
          className={"galmore" + (open ? " on" : "")}
          aria-haspopup="dialog"
          aria-expanded={open}
          title="เลือกจากแท็กทุกคำของคลังนี้"
          onClick={() => setOpen(!open)}
          data-gal-tag-more
        >
          <IcFilter size={13} />
          แท็กทั้งหมด <span className="galnum">{n2(words.length)}</span>
        </button>
      )}
      {!!tags.length && (
        <button type="button" className="galmore" title="เลิกกรองแท็กทุกคำ" onClick={onClear} data-gal-tag-clear>
          <IcClose size={13} />
          ล้างแท็ก
        </button>
      )}
      {open && fit < row.length && (
        <TagPanel
          from={more}
          words={words}
          tags={tags}
          onTag={(t) => {
            if (!tags.includes(t) && row.findIndex((w) => w.tag === t) >= fit) setFront([t, ...lead]);
            onTag(t);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** แถวเดียววางแท็กได้กี่คำ · ที่เหลือตกไปแถวที่สองซึ่งซ่อนอยู่ */
function useFit(strip: RefObject<HTMLElement | null>, key: string): number {
  const [fit, setFit] = useState(Infinity);
  useLayoutEffect(() => {
    const el = strip.current;
    if (!el) return;
    const read = () => {
      const all = [...el.children] as HTMLElement[],
        n = all.findIndex((x) => x.offsetTop > 4);
      if (el.clientWidth) setFit(n < 0 ? Infinity : n);
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [strip, key]);
  return fit;
}

function Tag({ w, on, hidden, onTag }: { w: TagCount; on: boolean; hidden?: boolean; onTag: (t: string) => void }) {
  const none = !on && !w.n;
  return (
    <button
      type="button"
      className={"galtag" + (on ? " on" : "") + (none ? " none" : "")}
      aria-pressed={on}
      aria-disabled={none || undefined}
      title={none ? "ไม่มีฉากที่มีแท็กนี้คู่กับที่เลือกอยู่" : on ? "กดเพื่อเลิกกรองแท็กนี้" : "ดูฉากที่มีแท็กนี้จากทุกเรื่อง"}
      tabIndex={hidden ? -1 : undefined}
      aria-hidden={hidden || undefined}
      onClick={() => !none && onTag(w.tag)}
      data-gal-tag={w.tag}
    >
      <IcTag size={12} />
      {w.tag.replaceAll("/", " / ")}
      <span className="galnum">{n2(w.n)}</span>
    </button>
  );
}

type PanelProps = {
  from: RefObject<HTMLElement | null>;
  words: TagCount[];
  tags: string[];
  onTag: (t: string) => void;
  onClose: () => void;
};
/** แท็กทุกคำของคลัง เลือกได้หลายคำแล้วค่อยปิด · วัดที่ว่างก่อนกางด้วยตัวกลาง lib/popupFit.ts */
function TagPanel({ from, words, tags, onTag, onClose }: PanelProps) {
  const panel = useRef<HTMLDivElement>(null),
    place = useDropPlacement(true, from, panel),
    [at] = useState(() => from.current?.getBoundingClientRect() ?? null),
    inside = useRef<HTMLElement | null>(null);
  useEscClose(true, onClose);
  useLayoutEffect(() => {
    // กดปุ่มที่กางซ้ำ ปุ่มนั้นปิดเอง
    inside.current = {
      contains: (n: Node) => !!panel.current?.contains(n) || !!from.current?.contains(n),
    } as HTMLElement;
  }, [from]);
  useClickOutside(true, inside, onClose);
  if (!at) return null;
  return createPortal(
    <div
      ref={panel}
      className="menu pop-in galtagmenu"
      role="dialog"
      aria-label="แท็กทั้งหมด"
      style={{
        right: Math.max(8, window.innerWidth - at.right),
        maxHeight: Math.min(place.max, 420),
        ...(place.up ? { bottom: window.innerHeight - at.top + 6 } : { top: at.bottom + 6 }),
      }}
      data-gal-tagmenu
    >
      {words.map((w) => (
        <Tag key={w.tag} w={w} on={tags.includes(w.tag)} onTag={onTag} />
      ))}
    </div>,
    document.body,
  );
}
