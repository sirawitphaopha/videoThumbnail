/* ชิ้นส่วนการ์ดที่ชั้นวางปกติ (ShelfGrid) กับชั้นหนังผู้ใหญ่ (JavGrid) ใช้ร่วมกัน · โครงการ์ดกับปก ดาว ป้าย โครงจาง
   แยกจาก ShelfGrid.tsx ตอนแยกชั้นหนังผู้ใหญ่เป็นของตัวเอง (BUGS ข้อ 694.6) เนื้อโค้ดยกมาทั้งก้อน */
import { useSettings } from "../../lib/settings";
import { watchFit } from "../../lib/fitBatch";
import { aliasRules } from "../../lib/actressAlias";
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Image as LuImage, Star as LuStar } from "lucide-react";
import { Swap } from "../../components/icons";
import { Badge, Skel, chText } from "../../components/ui";
import { useToast } from "../../components/Toasts";
import { useMovieFrame } from "../../lib/frames";
import { api, thumbUrl, type Movie } from "../../lib/api";
import { brokenText, kindOf, labelOf } from "../../lib/status";
import { kb } from "../../lib/popup";
import { LikeMark, LinkMark, SIZES, tracks } from "./common";
import { EncodeTags } from "./EncodeMark";
export { ShelfRows, type DayHead } from "./ShelfRows";

export type ShelfSize = keyof typeof SIZES;
/** ค่าที่ทั้งสองชั้นรับเหมือนกัน */
export type GridProps = {
  multi?: Set<string>;
  list: Movie[];
  size: ShelfSize;
  selId: string | null;
  onSel: (id: string) => void;
  used: string;
  reminder: number;
  showNames: boolean;
  showDots: boolean;
  showFrames: boolean;
  pending: number;
};
/** dep เปลี่ยนเมื่อค่าตั้งที่ชื่อนักแสดงกับป้ายบนการ์ดใช้เปลี่ยน ตัวการ์ดอ่านค่าเหล่านั้นจากตัวกลาง ไม่ได้รับตรง ๆ (BUGS ข้อ 715.3) */
export type BookProps = {
  dep?: unknown;
  m: Movie;
  multi?: boolean;
  sel: boolean;
  onSel: (id: string) => void;
  used: string;
  reminder: number;
  showNames: boolean;
  showDots: boolean;
  showFrames: boolean;
};

/** ตัวกดที่เป็นชิ้นเดิมตลอด กับตัวบอกว่าค่าตั้งที่การ์ดใช้เปลี่ยน */
export function useStableSel(sel: (id: string) => void) {
  const { settings } = useSettings();
  // เฉพาะกติกาชื่อนักแสดงกับแท็ก · เดิมส่งค่าตั้งทั้งก้อน บันทึกอะไรก็คิดใหม่ทุกใบ คลัง 900 เรื่องจอค้างครึ่งวินาที
  const rules = aliasRules(),
    tags = settings?.javTags;
  const dep = useMemo(() => ({ rules, tags }), [rules, tags]);
  const live = useRef(sel);
  useLayoutEffect(() => {
    live.current = sel;
  });
  const onSel = useCallback((id: string) => live.current(id), []);
  return { onSel, dep };
}
/** ของที่ทุกการ์ดบนชั้นรับเหมือนกัน ตัวกดเป็นชิ้นเดิมตลอด · การ์ดจึงคิดใหม่เฉพาะเล่มที่เปลี่ยนจริง กดเลือกหนังหนึ่งเรื่องคิดสองเล่ม เดิมคิดทั้งชั้น (BUGS ข้อ 693.2) */
export function useBookShared(p: GridProps) {
  const { onSel, dep } = useStableSel(p.onSel);
  return {
    onSel,
    used: p.used,
    reminder: p.reminder,
    showNames: p.showNames,
    showDots: p.showDots,
    showFrames: p.showFrames,
    dep,
  };
}

/** ความกว้างของชั้นที่วัดจริง */
export function useShelfWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(700);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // หน้าถูกซ่อน (เปลี่ยนเมนู) กว้าง 0 ข้ามไป จำผังเดิมไว้ · เดิมจำ 0 ผังตอนซ่อนเป็นแถวละเรื่อง กลับมาหน้าชั้นวางเฟรมแรกการ์ดกว้าง 100 ตารางสูง 4,471
    // แล้วจัดใหม่เป็นการ์ด 104 สูง 505 ในเฟรมเดียว ขึ้นข้อความเตือน ResizeObserver loop ทุกครั้งที่เข้าหน้าชั้นวาง (เจอใน check-look ชุด BUGS ข้อ 113 ถึง 121)
    const take = () => {
      if (el.clientWidth) setW(el.clientWidth);
    };
    const ro = new ResizeObserver(take);
    ro.observe(el);
    take();
    return () => ro.disconnect();
  }, []);
  return { ref, w };
}

/** แถวละกี่ใบ เมื่อใบหนึ่งกว้างอย่างน้อย base */
export const perRowOf = (w: number, base: number, gap: number) => Math.max(1, Math.floor((w + gap) / (base + gap)));

type SkelBookProps = { size: ShelfSize; i: number; ratio?: number; w?: number };
export function SkelBook({ size, i, ratio = 2 / 3, w = SIZES[size].w }: SkelBookProps) {
  return (
    <div className="book" style={{ cursor: "default", width: w }} aria-hidden="true" data-skel>
      <Skel w={w} h={w / ratio} r={6} />
      <Skel w={w * (0.5 + ((i * 37) % 40) / 100)} h={10} style={{ marginTop: 22 }} />
    </div>
  );
}

/** ป้ายใต้ปก ไฟล์ เสียง ซับ · สูงสุด 2 บรรทัด ล้นตัดแชนแนลเฉพาะเรื่องนี้ ยังล้นซ่อนป้ายท้ายขึ้น +จำนวน
    (พี่กันสั่ง 9 พ.ย. 2569 "เเต่มันจะเป็นตัวหนาเหมือน tag" · "เสียง ใส่เเชเเนลที" · "ทำให้มันเหลือสูสุดเเค่ 2 บรรทัดได้มั้ย เช่น ถ้าแบบนี้ เฉพาะจุดนี้ เอาเเชเเนลออก" · ข้อ +จำนวนแคลร์ตั้ง) */
function BookTags({ m }: { m: Movie }) {
  const ref = useRef<HTMLDivElement>(null);
  const audio = [...new Map(m.audio.map((a) => [a.codec + "|" + (a.layout ?? ""), a])).values()];
  const subs = [...new Set(m.subs.map((x) => x.codec).filter(Boolean))];
  const key = audio.map((a) => a.codec + a.layout).join() + "|" + subs.join() + "|" + m.ext + (m.encode?.id ?? "");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let touched = false,
      lastW = -1;
    // วัดกับเขียนคั่นด้วย yield การ์ดทุกใบเดินพร้อมกัน (lib/fitBatch.ts)
    const job = function* () {
      const w = el.clientWidth;
      // หน้าถูกซ่อน (เปลี่ยนเมนู) กว้าง 0 ข้ามไป แถบที่จัดไว้คงเดิม · เดิมรีเซ็ตทุกแถบตอนซ่อน กลับมาหน้าชั้นวางต้องจัดใหม่ทุกเรื่องในเฟรมเดียว
      // ความสูงเปลี่ยนซ้ำระหว่างวัด ขึ้นข้อความเตือน ResizeObserver loop ทุกครั้งที่เข้าหน้าชั้นวาง (เจอใน check-look ชุด BUGS ข้อ 113 ถึง 121)
      if (!w || w === lastW) return;
      lastW = w;
      // ป้าย +จำนวน มีคลาส bt ด้วย ต้องตัดออก เดิมลูปซ่อนจากท้ายซ่อนตัวมันเองก่อน ป้ายนี้จึงไม่เคยขึ้น (AUDIT 12 พ.ย. 2569 ข้อ 4)
      const tags = [...el.querySelectorAll<HTMLElement>(":scope > .bt:not(.btmore)")];
      const more = el.querySelector<HTMLElement>(":scope > .btmore");
      if (!more) return;
      yield;
      if (touched) {
        el.classList.remove("nochan");
        tags.forEach((t) => {
          t.style.display = "";
        });
        more.style.display = "none";
        touched = false;
      }
      yield;
      const lines = () =>
        new Set(
          [...el.children]
            .filter((x) => (x as HTMLElement).style.display !== "none")
            .map((x) => (x as HTMLElement).offsetTop),
        ).size;
      if (lines() <= 2) return;
      yield;
      touched = true;
      el.classList.add("nochan");
      // ตัดแชนแนลแล้วชื่อซ้ำ เช่น AAC 2.0 กับ AAC 5.1 เหลือป้ายเดียว
      const seen = new Set<string>();
      tags.forEach((t) => {
        const b = t.dataset.base;
        if (b && seen.has(b)) t.style.display = "none";
        if (b) seen.add(b);
      });
      yield;
      if (lines() <= 2) return;
      yield;
      more.style.display = "";
      const on = tags.filter((t) => t.style.display !== "none");
      for (let i = on.length - 1; i > 0; i--) {
        yield;
        if (lines() <= 2) return;
        yield;
        on[i].style.display = "none";
        more.textContent = "+" + (on.length - i);
      }
    };
    // เฝ้าที่ช่องปก กว้างเท่ากันแต่ความสูงไม่เปลี่ยนตามจำนวนป้าย
    return watchFit(el.closest(".book")?.querySelector(".cover") ?? el, job);
  }, [key]);
  const title = [
    `ไฟล์ ${m.ext.toUpperCase()}`,
    audio.length ? "เสียง " + tracks(m.audio, true) : "ไม่มีเสียง",
    m.subs.length ? "ซับ " + tracks(m.subs, false) : "ไม่มีซับ",
  ].join("\n");
  return (
    <div ref={ref} className="bn3" title={title} data-booktags>
      <EncodeTags m={m} />
      <span className="bt f">{m.ext.toUpperCase()}</span>
      {audio.map((a) => (
        <span key={a.codec + a.layout} className="bt a" data-base={"a" + a.codec}>
          {a.codec}
          {a.layout && <span className="ch"> {chText(a.layout)}</span>}
        </span>
      ))}
      {subs.map((c) => (
        <span key={c} className="bt s">
          {c}
        </span>
      ))}
      <span className="bt btmore" style={{ display: "none" }} />
    </div>
  );
}

/** ดาวห้าดวงให้คะแนน (พี่กันเลือก 9 พ.ย. 2569 "ดวงเเบบนี้" แบบ ช จากมอคอัป) · กดดวงเดิมซ้ำล้างคะแนน (แคลร์ตั้ง) · ไม่เลือกเรื่องตอนกดดาว */
export function Stars({ m }: { m: Movie }) {
  const toast = useToast();
  const [val, setVal] = useState(m.rating ?? 0);
  const [hover, setHover] = useState(0);
  // คะแนนเปลี่ยนจากที่อื่น ดาวตามทันที
  const [was, setWas] = useState(m.rating);
  if (was !== m.rating) {
    setWas(m.rating);
    setVal(m.rating ?? 0);
  }
  const pick = (e: React.MouseEvent, n: number) => {
    e.stopPropagation();
    const old = val,
      next = val === n ? 0 : n;
    setVal(next);
    api.setRating(m.id, next).catch((err) => {
      setVal(old);
      toast({ kind: "bad", title: "ให้คะแนนไม่สำเร็จ", detail: String(err) });
    });
  };
  const show = hover || val;
  return (
    <span
      className="stars"
      role="group"
      aria-label={`คะแนน ${val} จาก 5 ดาว`}
      data-stars={val}
      onMouseLeave={() => setHover(0)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className={"star" + (n <= show ? " on" : "")}
          title={val === n ? "กดอีกครั้งเพื่อล้างคะแนน" : `ให้ ${n} ดาว`}
          aria-label={`ให้ ${n} ดาว`}
          aria-pressed={val === n}
          data-star={n}
          onMouseEnter={() => setHover(n)}
          onClick={(e) => pick(e, n)}
        >
          <Swap
            L={LuStar}
            c={
              <svg width="12" height="12" viewBox="0 0 24 24" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z" />
              </svg>
            }
          />
        </button>
      ))}
    </span>
  );
}

type BookCardProps = BookProps & {
  width?: number;
  wide?: boolean;
  /** ย่อรูปให้เห็นเต็มใบในช่อง */
  fit?: boolean;
  /** แถวชื่อ */
  name: ReactNode;
  /** แถวเพิ่มก่อนป้ายไฟล์ */
  extra?: ReactNode;
  /** สภาพไฟล์ที่บอกโปรแกรมอ่านจอ ไม่ส่งใช้ผลตรวจของเรื่อง */
  state?: string;
};
/** โครงการ์ดหนึ่งเรื่อง ปกกับแถบใต้ปก */
export function BookCard(p: BookCardProps) {
  const { m } = p;
  const k = kindOf(m, p.reminder);
  const src = thumbUrl(m.thumb);
  const full = m.name + (m.ext === "mkv" ? "" : "." + m.ext);
  const frame = useMovieFrame(m, p.showFrames && !src);
  return (
    <div
      className={
        "book" +
        (p.wide ? " wide" : "") +
        (p.sel ? " sel" : "") +
        (p.multi ? " multi" : "") +
        (m.missing ? " missing" : "")
      }
      style={p.width ? { width: p.width } : undefined}
      // กล่องชื่อเต็มวาดในหน้า (lib/hoverTitle.ts) แทน title ของ Windows ที่ทำให้หน้าหยุดวาด ชื่อที่วิ่งค้าง (BUGS ข้อ 257.6)
      data-htitle={[full, m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : ""].filter(Boolean).join("\n") || undefined}
      aria-label={
        full +
        ", " +
        (p.state ?? labelOf(m, p.reminder)) +
        (m.shownLink ? ", ปกจับคู่" : "") +
        (m.missing ? ", หาไฟล์ไม่เจอ" : "")
      }
      aria-pressed={p.sel}
      data-movie={m.name}
      data-mid={m.id}
      {...kb(() => p.onSel(m.id))}
    >
      {m.error && !m.missing && (
        <span className="brokentag" title={brokenText(m)} data-broken>
          อ่านไฟล์ไม่ได้
        </span>
      )}
      {(m.pairs?.length ?? 0) > 0 && (
        <span className="pairdot" title="จับคู่เสียงหรือซับไว้" aria-label="จับคู่เสียงหรือซับไว้" data-pairdot />
      )}
      {src ? (
        <div className={"cover has-img" + (p.fit ? " fit" : "")}>
          <img src={src} alt="" loading="lazy" draggable={false} />
        </div>
      ) : frame.url ? (
        <div className="cover has-img" title="ภาพจากหนัง ยังไม่ใช่ปก" data-frame>
          <img src={thumbUrl(frame.url) ?? undefined} alt="" draggable={false} />
        </div>
      ) : (
        <div ref={frame.ref} className="cover none">
          <Swap
            L={LuImage}
            c={
              <svg
                width="30"
                height="30"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#c99aad"
                strokeWidth="2"
                aria-hidden="true"
              >
                <rect x="4" y="3" width="16" height="18" rx="2" />
                <path d="M8 15l3-3 2 2 3-3 2 2" />
              </svg>
            }
          />
          ยังไม่มีโปสเตอร์
        </div>
      )}
      {(p.showNames || p.showDots || m.shownLink) && (
        <div className="bname">
          {/* สามบรรทัด ชื่อ · เครื่องหมาย · ป้าย ตรงแนวกันทุกเรื่อง (พี่กันสั่ง 9 พ.ย. 2569 "ให้มันเป้นระเบีบย" · เลือกแบบ ค จากมอคอัป pick-ui แท็บ 5) · ชื่อยาวตัดท้าย ชี้ดูชื่อเต็ม */}
          {p.showNames && p.name}
          {(p.showNames || p.showDots || m.shownLink || !!m.likes?.length) && (
            <div className="bn2">
              {p.showDots && <Badge kind={k} title={labelOf(m, p.reminder)} />}
              {m.shownLink && <LinkMark />}
              {p.showNames && <Stars m={m} />}
              <LikeMark m={m} />
            </div>
          )}
          {p.showNames && p.extra}
          {p.showNames && <BookTags m={m} />}
        </div>
      )}
    </div>
  );
}

/** กว้างเท่าการ์ดจริงของแถวนั้น โหลดเสร็จแล้วไม่มีใบไหนขยับ · tall สัดส่วนช่องปกตั้งของคลังนั้น ใช้เมื่อ ratio เป็นปกนอน */
export function SkeletonShelf({
  size,
  ratio = 2 / 3,
  tall = ratio,
}: {
  size: ShelfSize;
  ratio?: number;
  tall?: number;
}) {
  const { ref, w } = useShelfWidth();
  const { w: base, gap } = SIZES[size];
  const perRow = perRowOf(w, (base / tall) * ratio, gap),
    wide = w ? (w - (perRow - 1) * gap) / perRow : base;
  return (
    <div ref={ref} className={"size-" + size} aria-busy="true" aria-label="กำลังอ่านโฟลเดอร์">
      {[0, 1].map((r) => (
        <div key={r} className="shelf">
          {Array.from({ length: perRow }, (_, i) => (
            <SkelBook key={i} size={size} i={i} ratio={ratio} w={wide} />
          ))}
        </div>
      ))}
    </div>
  );
}
