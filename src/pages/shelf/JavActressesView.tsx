/* แท็บ "นักแสดงที่ชอบ" ในคลังหนังผู้ใหญ่ — รวมนักแสดงที่กดหัวใจไว้ พร้อมใส่/เปลี่ยนรูปนักแสดงและกดกรองดูหนังได้ทันที */
import { Swap } from "../../components/icons";
import { User as LuUser } from "lucide-react";
import { matchEra, matchZodiac } from "../../lib/zodiac";
import { useState } from "react";
import CtxMenu from "../../components/CtxMenu";
import { IbTrash, IcLike, IcPoster, IcShelf, LIKE_PINK } from "../../components/icons";
import { pickFile, thumbUrl, type JavMeta, type Movie } from "../../lib/api";
import { getActressPhoto, toggleFavActress, withActressPhoto } from "../../lib/javMeta";
import { actressIs, aliasesOf, aliasKey, canonName } from "../../lib/actressAlias";
import JavActressCrop from "./JavActressCrop";
import type { ActFilter } from "./JavActressBar";
import { isWebPhoto } from "../../lib/actressPhotos";
import { matchProfile, useActressProfiles } from "../../lib/actressProfiles";
import { useSettings } from "../../lib/settings";
import { soundMatch } from "../../lib/phonetic";
import { L } from "../../lib/ctxLabels";

export default function JavActressesView(p: {
  movies: Movie[];
  javMap: Record<string, JavMeta>;
  query: string;
  size: "s" | "m" | "l";
  onlyImages: boolean;
  selActress: string | null;
  onSelActress: (name: string) => void;
  onSelectActress: (name: string) => void;
  /** ตัวกรองจากแถบตรึงด้านบน (BUGS ข้อ 584.56 · JavActressBar.tsx) */
  filter: ActFilter;
}) {
  const { settings, update } = useSettings();
  const favs = settings?.javFavActresses ?? [];
  const photos = settings?.javActressPhotos ?? {};
  const [ctx, setCtx] = useState<{ name: string; count: number; hasPhoto: boolean; x: number; y: number } | null>(null);
  const [cropReq, setCropReq] = useState<{ name: string; path: string } | null>(null);
  const favOnly = p.filter.favOnly;
  const q = p.query.trim().toLowerCase();

  // คนเดียวหลายชื่อที่กดหัวใจไว้ทั้งชื่อเก่าและชื่อใหม่ รวมเป็นการ์ดเดียวชื่อหลักของกลุ่ม · ค้นด้วยชื่ออื่นก็เจอ (BUGS ข้อ 395)
  // นักแสดงอื่นในคลังที่ยังไม่กดหัวใจ ขึ้นต่อท้ายให้กดหัวใจเพิ่มได้จากหน้านี้ (BUGS ข้อ 583.6 เดิมหน้านี้ว่างทั้งหน้าจนกว่าจะไปกดหัวใจในแผงข้างทีละเรื่อง)
  const favKeys = new Set(favs.map((n) => aliasKey(canonName(n))));
  const libNames = [...new Set(p.movies.flatMap((m) => (p.javMap[m.id]?.actresses ?? []).map((a) => canonName(a.romaji || a.name || a.kanji))).filter(Boolean))]
    .filter((n) => !favKeys.has(aliasKey(n)))
    .sort((a, b) => a.localeCompare(b));
  const rank = (names: string[]) => {
  const seen = new Set<string>();
  return names
    .map((name) => canonName(name))
    .filter((name) => { const k = aliasKey(name); if (seen.has(k)) return false; seen.add(k); return true; })
    // ตรงตัวอักษรก่อน ตรงตามเสียงตามมา พิมพ์ผิดนิดหน่อยไว้ท้าย (BUGS ข้อ 522)
    .map((name) => {
      if (!q) return { name, score: 3 };
      const ns = [name, ...aliasesOf(name).map((x) => x.name)];
      return { name, score: ns.some((n) => n.toLowerCase().includes(q)) ? 3 : Math.max(0, ...ns.map((n) => soundMatch(q, n))) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ name }) => {
      const matched = p.movies.filter((m) => (p.javMap[m.id]?.actresses ?? []).some((a) => actressIs(a, name)));
      const studios = [...new Set(matched.map((m) => p.javMap[m.id]?.studio ?? "").filter(Boolean))];
      const photoPath = getActressPhoto(photos, name) ?? null;
      // ชื่อญี่ปุ่นของคนนี้จากข้อมูลเรื่อง ขึ้นใต้ชื่อโรมันในการ์ด (BUGS ข้อ 584.54 พี่กัน "เอาชื่อญี่ปุ่นด้วย")
      const kanji = matched.flatMap((m) => p.javMap[m.id]?.actresses ?? []).find((a) => actressIs(a, name) && a.kanji.trim() && a.kanji.trim() !== name)?.kanji.trim() ?? "";
      return { name, kanji, count: matched.length, studios, photoUrl: thumbUrl(photoPath), hasPhoto: !!photoPath, photoWeb: isWebPhoto(photoPath) };
    });
  };
  // ตัวกรองค่าย รูป และการเรียงจากแถบตรึง (BUGS ข้อ 584.56)
  const f = p.filter.photo;
  const profiles = useActressProfiles();
  const keep = (x: { name: string; studios: string[]; hasPhoto: boolean; photoWeb: boolean }) => matchProfile(profiles[x.name.trim()], p.filter) && matchEra(profiles[x.name.trim()], p.filter.era) && matchZodiac(profiles[x.name.trim()], p.filter.zodiac) && (!p.filter.studio || x.studios.includes(p.filter.studio))
    && (f === "all" || (f === "has" && x.hasPhoto) || (f === "none" && !x.hasPhoto) || (f === "web" && x.hasPhoto && x.photoWeb) || (f === "own" && x.hasPhoto && !x.photoWeb));
  const order = <T extends { count: number }>(xs: T[]) => (p.filter.sort === "count" && !q ? [...xs].sort((a, b) => b.count - a.count) : xs);
  const items = order(rank(favs).filter(keep));
  const others = order(rank(libNames).filter(keep));

  const pickPhoto = async (name: string) => {
    const picked = await pickFile("image");
    if (!picked) return;
    setCropReq({ name, path: picked });
  };

  const clearPhoto = async (name: string) => {
    await update({ javActressPhotos: withActressPhoto(photos, name, null) });
  };

  if (favs.length === 0 && libNames.length === 0) {
    return (
      <div className="empty-search" data-jav-actresses-empty>
        <div style={{ fontSize: 14 }}>ยังไม่มีนักแสดงที่กดหัวใจไว้</div>
        <div className="small">กดปุ่มหัวใจข้างชื่อนักแสดงในแผงรายละเอียดขวา หรือในแท็บ “ดึงล่าสุด” เพื่อเพิ่มเข้าหน้านี้</div>
      </div>
    );
  }

  if (items.length === 0 && others.length === 0) {
    return (
      <div className="empty-search" data-jav-actresses-empty>
        <div style={{ fontSize: 14 }}>ไม่พบนักแสดงที่ตรงกับ “{p.query}”</div>
      </div>
    );
  }

  const card = (it: (typeof items)[number], fav: boolean) => {
        const isSel = !!p.selActress && aliasKey(p.selActress) === aliasKey(it.name);
        return (
        <div key={it.name} className={"javact-card" + (isSel ? " sel" : "")} onClick={() => p.onSelActress(it.name)} onContextMenu={(e) => { e.preventDefault(); setCtx({ name: it.name, count: it.count, hasPhoto: it.hasPhoto, x: e.clientX, y: e.clientY }); }}>
          <div className="javact-photo" title={p.onlyImages ? it.name : "กดเพื่อดูรูปและรายการหนังฝั่งขวา"}>
            {it.photoUrl ? (
              <img src={it.photoUrl} alt={it.name} loading="lazy" draggable={false} />
            ) : (
              <div className="javact-none">
                <Swap L={LuUser} c={<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6" />
                </svg>} />
                <span>ยังไม่มีรูป</span>
    </div>
            )}
            {/* หัวใจลอยบนรูปเฉพาะแบบดูแค่รูป แบบปกติย้ายลงแถวปุ่มข้างล่าง (BUGS ข้อ 584.54 พี่กัน "เอาปุ่มหัวใจไปไว้ใต้") */}
            {p.onlyImages && <button
              type="button"
              className={"javact-heart" + (fav ? "" : " off")}
              title={fav ? "นำออกจากนักแสดงที่ชอบ" : "เพิ่มเป็นนักแสดงที่ชอบ"}
              aria-label={fav ? "นำออกจากนักแสดงที่ชอบ" : "เพิ่มเป็นนักแสดงที่ชอบ"}
              aria-pressed={fav}
              onClick={(e) => { e.stopPropagation(); void update({ javFavActresses: toggleFavActress(favs, it.name) }); }}
              data-jav-act-heart={fav ? "on" : "off"}
            >
              <IcLike size={14} fill={fav} stroke={fav ? LIKE_PINK : "currentColor"} />
            </button>}
    </div>
          {!p.onlyImages && (
            <div className="javact-info" onClick={(e) => e.stopPropagation()}>
              {/* หัวใจท้ายแถวชื่อ ใต้รูป แถวปุ่มไม่เบียด (BUGS ข้อ 584.54 584.58 · รอบแรกใส่ในแถวปุ่ม ปุ่มดูหนังโดนบีบ) */}
              <div className="javact-namerow">
                <div>
                  <div className="javact-name" title={it.name}>{it.name}</div>
                  {it.kanji && <div className="javact-kanji" lang="ja" title={it.kanji} data-jav-act-kanji>{it.kanji}</div>}
                </div>
                <button type="button" className={"btn btn-sm javact-heart2" + (fav ? " on" : "")} title={fav ? "นำออกจากนักแสดงที่ชอบ" : "เพิ่มเป็นนักแสดงที่ชอบ"} aria-label={fav ? "นำออกจากนักแสดงที่ชอบ" : "เพิ่มเป็นนักแสดงที่ชอบ"} aria-pressed={fav}
                  onClick={() => void update({ javFavActresses: toggleFavActress(favs, it.name) })} data-jav-act-heart={fav ? "on" : "off"}>
                  <IcLike size={14} fill={fav} stroke={fav ? LIKE_PINK : "currentColor"} />
                </button>
              </div>
              <div className="small" style={{ color: "var(--txt2)" }}>
                {/* จำนวนเรื่องเป็นป้ายเล็ก แยกจากชื่อค่าย (BUGS ข้อ 584.95 พี่กัน "จำนวนเรื่อง ใส่การ์ดเล็กๆ") */}
                <span className="javact-count" data-jav-act-count>{it.count} เรื่อง</span>{it.studios.length > 0 ? ` ค่าย ${it.studios.slice(0, 2).join(", ")}` : ""}
    </div>
              <div className="javact-acts">
                <button type="button" className="btn btn-main btn-sm" style={{ flex: 1 }} onClick={() => p.onSelActress(it.name)}>
                  <IcShelf size={13} />ดูหนัง ({it.count})
                </button>
                <button type="button" className="btn btn-ghost btn-sm" title={it.hasPhoto ? "ใส่รูปนักแสดงเอง เลือกรูปจากเครื่องแล้วครอป รูปเดิมยังอยู่" : "ใส่รูปนักแสดง"} onClick={() => void pickPhoto(it.name)}>
                  <IcPoster size={13} />ใส่รูปเอง
                </button>
                {/* ปุ่มลบรูปย้ายไปแผงนักแสดงกับเมนูคลิกขวา การ์ดแคบใส่สามปุ่มแล้วปุ่มดูหนังโดนตัด (BUGS ข้อ 584.54) */}
    </div>
    </div>
          )}
    </div>
      );
  };

  return (
    <div className="javact-page" data-jav-actresses>
      {/* ปุ่มดึงรูปนักแสดงทุกคนที่ยังไม่มีรูป แบบปุ่มดึงข้อมูลจากรหัส (BUGS ข้อ 584.50) */}
      {favs.length === 0 && (
        <div className="small javact-hint" data-jav-actresses-empty>ยังไม่มีนักแสดงที่กดหัวใจไว้ กดหัวใจบนรูปนักแสดงข้างล่างเพื่อเพิ่มเข้ากลุ่มที่ชอบ</div>
      )}
      {items.length > 0 && <>
        <div className="javact-head">นักแสดงที่ชอบ ({items.length})</div>
        <div className={"javact-grid size-" + p.size + (p.onlyImages ? " only" : "")} data-jav-actresses-fav>{items.map((it) => card(it, true))}</div>
      </>}
      {!favOnly && others.length > 0 && <>
        <div className="javact-head">นักแสดงอื่นในคลัง ({others.length})</div>
        <div className={"javact-grid size-" + p.size + (p.onlyImages ? " only" : "")} data-jav-actresses-others>{others.map((it) => card(it, false))}</div>
      </>}
      {ctx && (
        <CtxMenu menu="jav-actress" title={ctx.name} x={ctx.x} y={ctx.y} onClose={() => setCtx(null)} groups={[[
          { id: "open", label: L("actressMovies", { n: ctx.count }), icon: <IcLike size={15} fill stroke={LIKE_PINK} />, run: () => p.onSelActress(ctx.name) },
          { id: "photo", label: ctx.hasPhoto ? L("photoChange") : L("photoAdd"), icon: <IcPoster size={15} />, run: () => void pickPhoto(ctx.name) },
          ...(ctx.hasPhoto ? [{ id: "clear", label: L("photoClear"), icon: <IbTrash size={15} />, run: () => void clearPhoto(ctx.name) }] : []),
          ...(favKeys.has(aliasKey(ctx.name)) ? [{ id: "unfav", label: L("unfav"), icon: <IbTrash size={15} />, run: () => void update({ javFavActresses: toggleFavActress(favs, ctx.name) }) }] : []),
        ]]} />
      )}
      {/* หน้าต่างครอปรูปนักแสดงมีชุดเดียว เดิมวางซ้ำในทุกการ์ดทุกชั้น เปิดแล้วซ้อนหลายสิบหน้าต่าง (แคลร์เจอตอนทำข้อ 395) */}
      {cropReq && <JavActressCrop actressName={cropReq.name} imagePath={cropReq.path} onClose={() => setCropReq(null)} />}
    </div>
  );
}
