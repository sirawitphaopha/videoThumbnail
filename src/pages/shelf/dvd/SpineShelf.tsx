/* ชั้นของคลังหนังผู้ใหญ่แบบสันกล่องดีวีดี (BUGS ข้อ 1385 · แผนชั้นกล่องดีวีดีสามมิติ ขั้น 4 กับ 5)
   ภาพสามมิติผืนเดียวสูงเท่าจอ ตรึงอยู่กับที่ เลื่อนแล้วกล้องเลื่อนตาม · ทับด้วยปุ่มใสหนึ่งปุ่มต่อหนึ่งสัน
   เมนูคลิกขวา เลือกหลายเรื่อง คีย์บอร์ด และตัวอ่านจอ จึงใช้ของเดิมทั้งหมด */
import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { JavMeta, Movie } from "../../../lib/api";
import { canvasFamily } from "../../../lib/jaFont";
import { scrollQuiet } from "../../../components/ovbar/ovCalc";
import { scrollerOf } from "../../../lib/nearRows";
import { kb } from "../../../lib/popup";
import { usePageActive } from "../../../lib/pageActive";
import { useLatestRef } from "../../../lib/useLatestRef";
import { useShelfWidth, type ShelfSize } from "../bookParts";
import { shelfLabels, twoNames } from "../studioSort";
import BoxOut, { type OutBox } from "./BoxOut";
import { loadFilm } from "./dvdFilm";
import { arrange, PITCH } from "./dvdLayout";
import { CASE, SHELF } from "./dvdModel";
import { makePull, type Pull } from "./dvdPull";
import { SpineSheet } from "./dvdSheet";
import { makeShelf, roomOf, type Shelf, type ShelfLook, shelfHeight } from "./dvdShelf";
import type { ShelfTone } from "./dvdSign";
import type { Film } from "./dvdStage";
import { shelfTone, toneOf } from "./shelfLooks";
import { usePointing } from "./usePointing";
import { useSpines } from "./useSpines";

/** จุดบนจอต่อเซนติเมตร สันสูง 160 230 320 จุด */
const SCALE: Record<ShelfSize, number> = { s: 8.5, m: 12, l: 17 };
const KEEP_FILMS = 8;
/** อ่านสันเผื่อไว้บนล่างของแถวใกล้จอข้างละกี่แถว */
const MARGIN = 1;
/** ออกจากหน้านี้เกินเท่านี้ คืนแรมการ์ดจอ · สลับไปมาเร็วกว่านี้ชั้นยังอยู่ ไม่ต้องรอสร้างใหม่ */
const REST_MS = 60_000;

const ShotDialog = lazy(() => import("./ShotDialog"));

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
  /** เปิดหน้าต่างบันทึกชั้นเป็นรูปอยู่ (BUGS ข้อ 1399) */
  shot: boolean;
  onShotClose: () => void;
  onDetail: (id: string) => void;
  onPlay: (m: Movie) => void;
};

/** หน้านี้ถูกซ่อนนานเกิน ms แล้วไหม กลับมาเปิดเป็นเท็จทันที (BUGS ข้อ 1424.2) */
function useRest(ms: number): boolean {
  const active = usePageActive(),
    [rest, setRest] = useState(false);
  if (active && rest) setRest(false);
  useEffect(() => {
    if (active) return;
    const t = window.setTimeout(() => setRest(true), ms);
    return () => clearTimeout(t);
  }, [active, ms]);
  return rest;
}

export default function SpineShelf(p: Props) {
  const { list, all, jav, sort, size, selId, multi, look } = p;
  const { ref: root, w } = useShelfWidth(),
    holder = useRef<HTMLDivElement>(null);
  const ppc = SCALE[size],
    width = roomOf(w / ppc, look),
    edge = w / 2 - (width / 2) * ppc;
  const { labels, lay } = useMemo(() => {
    const names = shelfLabels(list, all, jav, sort);
    return { labels: names, lay: twoNames(arrange(names, width), sort) };
  }, [list, all, jav, sort, width]);
  const height = shelfHeight(lay.rows) * ppc;

  /* ---------- ผืนสามมิติ ---------- */
  const [kit, setKit] = useState<Kit | null>(null),
    [failed, setFailed] = useState("");
  /** ใบที่หยิบมากลางจอ */
  const [out, setOut] = useState<OutBox | null>(null);
  // จองช่องเท่าที่เต็มจอนี้ใช้ เผื่อแถวบนล่าง · ขยายอย่างเดียว ย่อขนาดสันแล้วค่อยทำแผ่นใหญ่ขึ้น (BUGS ข้อ 1434.1)
  const fits =
    Math.ceil(window.innerWidth / ppc / PITCH) * (Math.ceil(window.innerHeight / ppc / SHELF.row) + MARGIN * 2 + 2);
  const [seats, setSeats] = useState(fits);
  if (fits > seats) setSeats(fits);
  const wideRef = useLatestRef(width);
  // ไปอยู่หน้าอื่นนาน ๆ ปิดชั้นคืนแรมการ์ดจอ กลับมาแล้วสร้างใหม่เอง
  const rest = useRest(REST_MS);
  // รูปรวมสันอยู่ข้ามการเปลี่ยนหน้าตาชั้น ไม่ต้องอ่านสันเก้าร้อยรูปใหม่
  const [sheet, setSheet] = useState<SpineSheet | null>(null);
  useEffect(() => {
    let gone = false;
    queueMicrotask(() => {
      if (gone) return;
      try {
        setSheet(rest ? null : new SpineSheet(seats));
      } catch (e) {
        setFailed(String(e));
      }
    });
    return () => {
      gone = true;
    };
  }, [seats, rest]);
  useEffect(() => () => sheet?.dispose(), [sheet]);
  const sheetRef = useLatestRef(sheet),
    open = !!sheet;
  const tone = toneOf(p.tone),
    // ไม้กับเหล็กสีเดิมทุกโทน เปลี่ยนโทนแล้วไม่ต้องสร้างชั้นใหม่
    paint = JSON.stringify(shelfTone(look, tone, canvasFamily()));
  const paintTone = useMemo(() => JSON.parse(paint) as ShelfTone, [paint]),
    // สร้างชั้นครั้งเดียว เปลี่ยนหน้าตาทีหลังใช้ dress ไม่สร้างใหม่ (BUGS ข้อ 1411.1)
    dressRef = useLatestRef({ look, tone: paintTone });
  useEffect(() => {
    const el = holder.current,
      first = sheetRef.current;
    if (!el || !open || !first) return;
    let gone = false,
      made: Kit | null = null;
    const now = dressRef.current;
    void (async () => {
      const shelf = await makeShelf(el, now.look, first, now.tone),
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
    };
  }, [open, sheetRef, dressRef, wideRef]);
  // แผ่นรวมสันใหญ่ขึ้น เปลี่ยนแค่แผ่น ชั้นไม่ต้องสร้างใหม่
  useEffect(() => {
    if (sheet) kit?.shelf.use(sheet);
  }, [kit, sheet]);
  const draw = useCallback(() => {
    if (!kit || !sheet) return;
    sheet.send(kit.shelf.view.renderer);
    kit.shelf.arrive();
  }, [kit, sheet]);
  const [near, setNear] = useState<readonly [number, number]>([0, 6]);
  // แถวบนจอมาก่อน แถวที่เลื่อนผ่านไปแล้วมาทีหลัง
  const soon = useMemo(() => {
    const [a, b] = near,
      of = (from: number, to: number) =>
        lay.slots.filter((s) => s.row >= from && s.row < to).map((s) => list[s.index]!);
    // near เผื่อแถวเหนือจอไว้หนึ่งแถว อยู่บนสุดของชั้นไม่มีแถวเหนือจอ
    const first = a ? a + 1 : 0;
    return [...of(first, b + MARGIN), ...of(a - MARGIN, first)];
  }, [near, lay, list]);
  const { infoOf, fileOf, ready } = useSpines({
    all,
    near: soon,
    jav,
    nameMode: p.nameMode,
    base: tone.v.accent,
    sheet,
    onDraw: draw,
  });

  /* ---------- เลื่อน ---------- */
  const sync = useCallback(() => {
    const [r, h] = [root.current, holder.current];
    if (!r || !h?.clientHeight) return;
    const y = h.getBoundingClientRect().top - r.getBoundingClientRect().top,
      a = Math.max(0, Math.floor(y / ppc / SHELF.row) - 1),
      b = Math.ceil((y + h.clientHeight) / ppc / SHELF.row) + 1;
    kit?.shelf.scroll(y);
    setNear((was) => (was[0] === a && was[1] === b ? was : [a, b]));
  }, [kit, ppc, root]);
  const boxes = useMemo(() => list.map((m) => ({ id: m.id, fill: infoOf(m).fill, gone: !!m.missing })), [list, infoOf]);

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

  const { cover, hush, forget, on } = usePointing({
    root,
    kit,
    list,
    lay,
    edge,
    ppc,
    // กล่องอยู่กลางจอ หรือเปิดหน้าต่างบันทึกอยู่ ชั้นข้างหลังไม่รับเมาส์ (BUGS ข้อ 1407)
    off: !!out || p.shot,
    filmOf,
    onTake: (m, film, from) => setOut({ info: infoOf(m), film, from }),
  });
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
  /* ---------- หยิบมากลางจอ ---------- */
  const outRef = useLatestRef(out);
  const slotOf = (id: string) => lay.slots.findIndex((s) => list[s.index]?.id === id);
  const pick = async (id: string) => {
    const slot = slotOf(id),
      m = list[lay.slots[slot]?.index ?? -1];
    if (!m || !kit || outRef.current) return;
    forget();
    const film = await filmOf(m);
    if (outRef.current) return;
    forget();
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
    kit.shelf.dress(look, paintTone);
    kit.shelf.lay(boxes, lay, width, ppc);
    holdRef.current();
    sync();
  }, [kit, look, paintTone, boxes, lay, width, ppc, sync, holdRef]);
  useEffect(() => {
    if (!kit) return;
    const id = requestIdleCallback(() => kit.pull.warm(), { timeout: 2500 });
    return () => cancelIdleCallback(id);
  }, [kit]);
  const land = (box: OutBox) => {
    const slot = slotOf(box.info.id);
    if (slot >= 0) kit?.pull.hold(slot, box.film, false);
  };
  /** เรื่องที่อยู่ห่างจากใบกลางจอเท่านี้ช่อง ตามลำดับบนชั้น */
  const beside = (by: number) => {
    const at = out ? slotOf(out.info.id) : -1;
    return at < 0 ? undefined : list[lay.slots[at + by]?.index ?? -1];
  };
  const stepRef = useRef(0);
  const stepTo = async (by: -1 | 1) => {
    const m = beside(by);
    if (!m || !kit) return;
    const mine = ++stepRef.current,
      film = await filmOf(m),
      slot = slotOf(m.id);
    if (mine !== stepRef.current || !outRef.current || slot < 0) return;
    // แถวของเรื่องนั้นอยู่นอกจอ เลื่อนชั้นไปก่อน กล่องจะได้วิ่งออกจากชั้นให้เห็น
    const sc = root.current && scrollerOf(root.current),
      row = lay.slots[slot]!.row;
    if (sc && root.current) {
      const top = root.current.getBoundingClientRect().top - sc.getBoundingClientRect().top + row * SHELF.row * ppc,
        over = top < 0 ? top : Math.max(0, top + (SHELF.row + 2) * ppc - sc.clientHeight);
      if (over) scrollQuiet(sc, sc.scrollTop + over);
      sync();
    }
    setOut({ info: infoOf(m), film, from: kit.pull.spot(slot) });
  };
  // อ่านปกของเรื่องข้าง ๆ ไว้ก่อน กดแล้ววิ่งออกมาทันที
  const peekRef = useLatestRef(() => [1, -1].forEach((by) => beside(by) && void filmOf(beside(by)!)));
  const outId = out?.info.id;
  useEffect(() => {
    if (!outId) return;
    const t = setTimeout(() => peekRef.current(), 350);
    return () => clearTimeout(t);
  }, [outId, peekRef]);
  const back = () => {
    if (!out) return;
    forget();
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
      {...on}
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
        // ชื่อเรื่องขึ้นต่อแม้ปกมาอยู่ใต้เมาส์แทนสัน วางใต้ปก ไม่บังหน้าปก (BUGS ข้อ 1399.9)
        <div
          key={held.id}
          className="dvd-cover"
          data-htitle={rows.flat().find((h) => h.id === held.id)?.tip}
          data-dvdcover
          data-hclear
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
            home={(id) => kit.pull.spot(slotOf(id), true)}
            near={{ prev: beside(-1)?.id ?? "", next: beside(1)?.id ?? "" }}
            onStep={(by) => void stepTo(by)}
            onTaken={() => holdRef.current()}
            onLand={land}
            onHome={back}
            onPlay={() => outMovie && p.onPlay(outMovie)}
            onDetail={() => out && p.onDetail(out.info.id)}
            detail={!!out && out.info.id === selId}
            color={p.color}
          />,
          kit.place,
        )}
      {p.shot && kit && ready && (
        <Suspense fallback={null}>
          <ShotDialog
            list={list}
            labels={labels}
            sort={sort}
            boxes={boxes}
            infoOf={infoOf}
            fileOf={fileOf}
            look={look}
            tone={paintTone}
            color={p.color}
            screenWide={w / ppc}
            back={tone.v.canvas}
            onClose={p.onShotClose}
          />
        </Suspense>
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
