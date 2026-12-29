/* ชั้นของคลังหนังผู้ใหญ่แบบสันกล่องดีวีดี (BUGS ข้อ 1385 · แผนชั้นกล่องดีวีดีสามมิติ ขั้น 4 กับ 5)
   ภาพสามมิติผืนเดียวสูงเท่าจอ ตรึงอยู่กับที่ เลื่อนแล้วกล้องเลื่อนตาม · ทับด้วยปุ่มใสหนึ่งปุ่มต่อหนึ่งสัน
   เมนูคลิกขวา เลือกหลายเรื่อง คีย์บอร์ด และตัวอ่านจอ จึงใช้ของเดิมทั้งหมด */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { JavMeta, Movie } from "../../../lib/api";
import { canvasFamily } from "../../../lib/jaFont";
import { scrollerOf } from "../../../lib/nearRows";
import { kb } from "../../../lib/popup";
import { studioJa } from "../../../lib/studioNames";
import { useLatestRef } from "../../../lib/useLatestRef";
import { useShelfWidth, type ShelfSize } from "../bookParts";
import { shelfLabels } from "../studioSort";
import BoxOut, { type OutBox } from "./BoxOut";
import { loadFilm } from "./dvdFilm";
import { arrange, PITCH, slotAt } from "./dvdLayout";
import { CASE, SHELF } from "./dvdModel";
import { makePull, type Pull } from "./dvdPull";
import { SpineSheet } from "./dvdSheet";
import { makeShelf, roomOf, type Shelf, type ShelfLook, shelfHeight } from "./dvdShelf";
import type { ShelfTone } from "./dvdSign";
import type { Film } from "./dvdStage";
import { shelfTone, toneOf } from "./shelfLooks";
import { useSpines } from "./useSpines";

/** จุดบนจอต่อเซนติเมตร สันสูง 160 230 320 จุด */
const SCALE: Record<ShelfSize, number> = { s: 8.5, m: 12, l: 17 };
/** ชี้ค้างเท่านี้กล่องถึงเลื่อนออก ลากเมาส์ผ่านเร็ว ๆ ไม่ขยับทั้งแถว · เมาส์อยู่บนปกที่ดึงออกมาแล้ว รอนานกว่า */
const DWELL = 150,
  DWELL_ON_COVER = 420,
  LEAVE = 120;
/** เมาส์นิ่งเท่านี้เริ่มอ่านปกไว้ก่อน */
const PEEK = 40;
const KEEP_FILMS = 8;

/** place ที่วางกล่องกลางจอ อยู่นอกกล่องเลื่อน (ShelfPage.tsx) */
type Kit = { shelf: Shelf; pull: Pull; place: HTMLElement | null };
type Props = {
  list: Movie[];
  all: Movie[];
  jav: Record<string, JavMeta>;
  nameMode: "romaji" | "kanji" | "both";
  sort: string;
  size: ShelfSize;
  selId: string | null;
  /** สีกล่อง รหัสใน caseColors.ts */
  color: string;
  look: ShelfLook;
  /** รหัสโทนของโปรแกรม (lib/tones) */
  tone: string | undefined;
  multi?: Set<string>;
  onDetail: (id: string) => void;
  onPlay: (m: Movie) => void;
};

export default function SpineShelf(p: Props) {
  const { list, all, jav, size, selId, multi, look } = p;
  const { ref: root, w } = useShelfWidth(),
    holder = useRef<HTMLDivElement>(null);
  const ppc = SCALE[size],
    width = roomOf(w / ppc, look),
    edge = w / 2 - (width / 2) * ppc;
  const lay = useMemo(() => {
    const l = arrange(shelfLabels(list, all, jav, p.sort), width);
    return p.sort === "studio" ? { ...l, signs: l.signs.map((x) => ({ ...x, sub: studioJa(x.label) })) } : l;
  }, [list, all, jav, p.sort, width]);
  const height = shelfHeight(lay.rows) * ppc;

  /* ---------- ผืนสามมิติ ---------- */
  const [kit, setKit] = useState<Kit | null>(null),
    [failed, setFailed] = useState("");
  /** กรอบของใบที่ดึงออกมา กับใบที่หยิบมากลางจอ */
  const [cover, setCover] = useState<{ slot: number; left: number; top: number; width: number; height: number } | null>(
      null,
    ),
    [out, setOut] = useState<OutBox | null>(null);
  // จองช่องเผื่อเรื่องที่เพิ่มทีหลัง คลังโตเกินแล้วค่อยทำใหม่
  const seats = Math.ceil((all.length + 40) / 200) * 200;
  const wideRef = useLatestRef(width);
  // รูปรวมสันอยู่ข้ามการเปลี่ยนหน้าตาชั้น ไม่ต้องอ่านสันเก้าร้อยรูปใหม่
  const [sheet, setSheet] = useState<SpineSheet | null>(null);
  useEffect(() => {
    let gone = false,
      made: SpineSheet | null = null;
    queueMicrotask(() => {
      if (gone) return;
      try {
        made = new SpineSheet(seats, "#ddd");
        setSheet(made);
      } catch (e) {
        setFailed(String(e));
      }
    });
    return () => {
      gone = true;
      setSheet(null);
      made?.dispose();
    };
  }, [seats]);
  const tone = toneOf(p.tone),
    // ไม้กับเหล็กสีเดิมทุกโทน เปลี่ยนโทนแล้วไม่ต้องสร้างชั้นใหม่
    paint = JSON.stringify(shelfTone(look, tone, canvasFamily()));
  useEffect(() => {
    const el = holder.current;
    if (!el || !sheet) return;
    let gone = false,
      made: Kit | null = null;
    void (async () => {
      const shelf = await makeShelf(el, look, sheet, JSON.parse(paint) as ShelfTone),
        still = matchMedia("(prefers-reduced-motion: reduce)").matches,
        pull = await makePull(shelf, () => wideRef.current, still);
      made = {
        shelf,
        pull,
        place: el.closest(".content")?.querySelector<HTMLElement>(":scope > [data-dvdslot]") ?? null,
      };
      if (gone) drop(made);
      else setKit(made);
    })().catch((e: unknown) => !gone && setFailed(String(e)));
    return () => {
      gone = true;
      if (made) drop(made);
      setKit(null);
      setOut(null);
      setCover(null);
    };
  }, [sheet, look, paint, wideRef]);
  const draw = useCallback(() => kit?.shelf.view.draw(), [kit]);
  const { cells, infoOf } = useSpines({
    all,
    list,
    jav,
    nameMode: p.nameMode,
    base: tone.v.accent,
    sheet,
    onDraw: draw,
  });

  /* ---------- เลื่อน ---------- */
  const [near, setNear] = useState<readonly [number, number]>([0, 6]);
  const sync = useCallback(() => {
    const [r, h] = [root.current, holder.current];
    if (!r || !h?.clientHeight) return;
    const y = h.getBoundingClientRect().top - r.getBoundingClientRect().top,
      a = Math.max(0, Math.floor(y / ppc / SHELF.row) - 1),
      b = Math.ceil((y + h.clientHeight) / ppc / SHELF.row) + 1;
    kit?.shelf.scroll(y);
    setNear((was) => (was[0] === a && was[1] === b ? was : [a, b]));
  }, [kit, ppc, root]);
  const boxes = useMemo(
    () => list.map((m) => ({ cell: cells.get(m.id) ?? 0, fill: infoOf(m).fill, gone: !!m.missing })),
    [list, cells, infoOf],
  );

  /* ---------- ปกเต็มของเรื่องที่ชี้ ---------- */
  const [films] = useState(() => new Map<string, { info: string; film: Promise<Film> }>());
  const filmOf = (m: Movie) => {
    const info = infoOf(m),
      key = JSON.stringify(info),
      had = films.get(m.id);
    films.delete(m.id);
    const kept = had?.info === key ? had : { info: key, film: loadFilm(info, canvasFamily()) };
    films.set(m.id, kept);
    for (const id of films.keys()) if (films.size > KEEP_FILMS) films.delete(id);
    return kept.film;
  };

  /* ---------- ชี้แล้วกล่องเลื่อนออก ---------- */
  const aim = useRef({ slot: -1, timer: 0 });
  const wait = (slot: number, ms: number, run: () => void) => {
    clearTimeout(aim.current.timer);
    aim.current = { slot, timer: window.setTimeout(run, ms) };
  };
  const put = () => {
    setCover(null);
    kit?.pull.show(null);
  };
  const hushNow = () => {
    clearTimeout(aim.current.timer);
    if (aim.current.slot < 0 && !cover) return;
    aim.current.slot = -1;
    put();
  };
  const hush = useLatestRef(hushNow);
  useEffect(() => {
    kit?.shelf.tint(p.color);
    kit?.pull.tint(p.color);
  }, [kit, p.color]);
  const [view, setView] = useState(600);
  useEffect(() => {
    const sc = root.current && scrollerOf(root.current);
    if (!sc) return;
    const on = () => {
      if (sc.clientHeight) setView(sc.clientHeight);
      hush.current();
      sync();
    };
    const ro = new ResizeObserver(on);
    ro.observe(sc);
    sc.addEventListener("scroll", on, { passive: true });
    return () => {
      ro.disconnect();
      sc.removeEventListener("scroll", on);
    };
  }, [root, sync, hush]);
  const pullOut = async (slot: number) => {
    const m = list[lay.slots[slot]?.index ?? -1];
    if (!m || !kit) return;
    const film = await filmOf(m);
    // ระหว่างอ่านปก เมาส์ไปที่อื่นแล้ว หรือหยิบกล่องออกไปแล้ว
    if (aim.current.slot !== slot || outRef.current) return;
    kit.pull.show(slot, film);
    const f = kit.pull.frame(slot),
      r = root.current!.getBoundingClientRect();
    setCover({ slot, left: f.left - r.left, top: f.top - r.top, width: f.width, height: f.height });
  };
  const over = (e: React.PointerEvent) => {
    if (e.pointerType === "touch" || out || !root.current) return;
    const r = root.current.getBoundingClientRect(),
      slot = slotAt(lay, (e.clientX - r.left - edge) / ppc, (e.clientY - r.top) / ppc),
      onCover = !!(e.target as HTMLElement).closest("[data-dvdcover]");
    if (slot === aim.current.slot || (slot < 0 && onCover)) return;
    if (slot === cover?.slot) {
      clearTimeout(aim.current.timer);
      aim.current.slot = slot;
    } else if (slot < 0) wait(-1, LEAVE, put);
    else
      // อ่านปกไว้ก่อนครบเวลา พอครบแล้วกล่องขยับทันที · ลากผ่านเร็ว ๆ ไม่อ่าน
      wait(slot, PEEK, () => {
        const m = list[lay.slots[slot]?.index ?? -1];
        if (m) void filmOf(m);
        wait(slot, (onCover ? DWELL_ON_COVER : DWELL) - PEEK, () => void pullOut(slot));
      });
  };

  /* ---------- หยิบมากลางจอ ---------- */
  const outRef = useLatestRef(out);
  const slotOf = (id: string) => lay.slots.findIndex((s) => list[s.index]?.id === id);
  const pick = async (id: string) => {
    const slot = slotOf(id),
      m = list[lay.slots[slot]?.index ?? -1];
    if (!m || !kit || outRef.current) return;
    clearTimeout(aim.current.timer);
    const film = await filmOf(m);
    if (outRef.current) return;
    setCover(null);
    setOut({ info: infoOf(m), film, from: kit.pull.spot(slot) });
  };
  const outMovie = out && all.find((m) => m.id === out.info.id);
  // เรื่องนั้นหายไปจากชั้นระหว่างที่กล่องอยู่กลางจอ เช่น ลบไฟล์ หรือกรองออก
  if (out && slotOf(out.info.id) < 0) setOut(null);
  // ป้ายกับกล่องจัดใหม่ · ใบที่ดึงค้างอยู่เก็บเข้าที่ทันที ใบที่อยู่กลางจอ ช่องว่างของมันย้ายไปตามที่ใหม่
  const holdRef = useLatestRef(() => {
    if (out) kit?.pull.hold(slotOf(out.info.id), out.film, true);
  });
  useLayoutEffect(() => {
    if (!kit) return;
    kit.pull.reset();
    kit.shelf.lay(boxes, lay, width, ppc);
    holdRef.current();
    sync();
  }, [kit, boxes, lay, width, ppc, sync, holdRef]);
  const back = () => {
    if (!out || !kit) return;
    kit.pull.hold(slotOf(out.info.id), out.film, false);
    aim.current.slot = -1;
    setOut(null);
    root.current?.querySelector<HTMLElement>(`[data-mid="${CSS.escape(out.info.id)}"]`)?.focus({ preventScroll: true });
  };
  // แผงรายละเอียดลอยทับทางขวา กล่องขยับไปอยู่กลางส่วนที่เหลือ
  const [side, setSide] = useState(0);
  useEffect(() => {
    const panel = selId && kit?.place?.parentElement?.querySelector<HTMLElement>(":scope > .detail");
    if (!panel) return;
    const ro = new ResizeObserver(() => setSide(panel.offsetWidth));
    ro.observe(panel);
    return () => {
      ro.disconnect();
      setSide(0);
    };
  }, [selId, kit]);

  /* ---------- ปุ่มใสทับสัน ---------- */
  const rows = useMemo(() => {
    const r: Hit[][] = Array.from({ length: lay.rows }, () => []);
    for (const s of lay.slots) {
      const m = list[s.index]!,
        i = infoOf(m);
      r[s.row]?.push({
        id: m.id,
        name: m.name,
        left: edge + (s.x - PITCH / 2) * ppc,
        tip: [
          i.title === i.code ? i.code : `${i.code} ${i.title}`,
          i.who,
          m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : "",
        ]
          .filter(Boolean)
          .join("\n"),
      });
    }
    return r;
  }, [lay, list, infoOf, edge, ppc]);
  const pickRef = useLatestRef(pick),
    onPick = useCallback((id: string) => void pickRef.current(id), [pickRef]);
  const marked = (id: string) => id === selId || !!multi?.has(id),
    held = cover && list[lay.slots[cover.slot]?.index ?? -1];

  if (failed)
    return (
      <div className="empty-search" data-dvdfail>
        <div>เปิดชั้นสามมิติไม่ได้</div>
        <div className="small">{failed}</div>
      </div>
    );
  return (
    <div
      ref={root}
      className="dvd-shelf"
      data-dvdshelf={kit ? "ready" : "wait"}
      data-look={look}
      style={{ height, "--dvd-view": `${view}px` } as React.CSSProperties}
      onPointerMove={over}
      onPointerLeave={() => !out && wait(-1, LEAVE, put)}
    >
      <div ref={holder} className="dvd-shelf-cv" />
      {rows.map((hits, row) =>
        (row >= near[0] && row < near[1]) || hits.some((h) => h.id === selId) ? (
          <HitRow
            key={row}
            hits={hits}
            top={(SHELF.row * (row + 1) - CASE.h) * ppc}
            wide={PITCH * ppc}
            tall={CASE.h * ppc}
            marks={hits
              .filter((h) => marked(h.id))
              .map((h) => h.id)
              .join(" ")}
            onPick={onPick}
          />
        ) : null,
      )}
      {cover && held && (
        <div
          className="dvd-cover"
          data-dvdcover
          data-mid={held.id}
          data-movie={held.name}
          aria-hidden="true"
          style={{ left: cover.left, top: cover.top, width: cover.width, height: cover.height }}
          onClick={() => onPick(held.id)}
        />
      )}
      {kit?.place &&
        createPortal(
          <BoxOut
            out={out}
            missing={!!outMovie?.missing}
            side={side}
            home={() => kit.pull.spot(slotOf(out?.info.id ?? ""), true)}
            onTaken={() => holdRef.current()}
            onHome={back}
            onPlay={() => outMovie && p.onPlay(outMovie)}
            onDetail={() => out && p.onDetail(out.info.id)}
            detail={!!out && out.info.id === selId}
            color={p.color}
          />,
          kit.place,
        )}
    </div>
  );
}

// ปิดชั้นก่อน กล่องที่ดึงค้างอยู่ยังอยู่ในฉากให้บอกลืมตัววาดได้ครบ
const drop = (k: Kit) => {
  k.shelf.dispose();
  k.pull.dispose();
};

type Hit = { id: string; name: string; left: number; tip: string };
/** ปุ่มของหนึ่งแถว · marks รหัสเรื่องที่เลือกอยู่ในแถวนี้ แถวอื่นจึงไม่ถูกคิดใหม่ */
const HitRow = memo(function HitRow(p: {
  hits: Hit[];
  top: number;
  wide: number;
  tall: number;
  marks: string;
  onPick: (id: string) => void;
}) {
  const on = new Set(p.marks.split(" "));
  return (
    <div className="dvd-row" style={{ top: p.top, height: p.tall }}>
      {p.hits.map((h) => (
        <div
          key={h.id}
          className={"dvd-hit" + (on.has(h.id) ? " sel" : "")}
          style={{ left: h.left, width: p.wide }}
          data-mid={h.id}
          data-movie={h.name}
          data-htitle={h.tip}
          aria-label={h.tip.replaceAll("\n", ", ")}
          aria-pressed={on.has(h.id)}
          {...kb(() => p.onPick(h.id))}
        />
      ))}
    </div>
  );
});
