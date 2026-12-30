/* แท็บ "นักแสดงที่ชอบ" ในคลังหนังผู้ใหญ่ — รวมนักแสดงที่กดหัวใจไว้ พร้อมใส่/เปลี่ยนรูปนักแสดงและกดกรองดูหนังได้ทันที */
import { matchEra, matchZodiac } from "../../lib/zodiac";
import { useMemo, useState } from "react";
import CtxMenu from "../../components/CtxMenu";
import InfoTip from "../../components/InfoTip";
import { tip } from "../../lib/tips";
import { IbTrash, IcLike, IcPoster, LIKE_PINK } from "../../components/icons";
import { pickFile, thumbUrl, type JavMeta, type Movie } from "../../lib/api";
import { actressLabel, getActressPhoto, toggleFavActress, withActressPhoto } from "../../lib/javMeta";
import { studioName } from "../../lib/studioNames";
import { actressIs, filmsByPerson, aliasesOf, aliasKey, canonName } from "../../lib/actressAlias";
import { useLatestRef } from "../../lib/useLatestRef";
import JavActressCard, { type CardActs, type CardItem } from "./JavActressCard";
import JavActressCrop from "./JavActressCrop";
import type { ActFilter } from "./JavActressBar";
import { isWebPhoto } from "../../lib/actressPhotos";
import { matchProfile, useActressProfiles } from "../../lib/actressProfiles";
import { japaneseName } from "../../lib/japaneseName";
import { nameGap } from "../../lib/nameGap";
import { useSettings } from "../../lib/settings";
import { webReading } from "../../lib/webReading";
import { soundMatch } from "../../lib/phonetic";
import { L } from "../../lib/ctxLabels";

const CARD_TIP = tip("JavActressesView.CARD_TIP");

/** ค่าว่างชิ้นเดิมทุกครั้ง รายการการ์ดที่จำไว้จะไม่ถูกคิดใหม่เพราะได้ชิ้นใหม่ (BUGS ข้อ 971) */
const NO_FAVS: string[] = [];
const NO_PHOTOS: Record<string, string> = {};

export default function JavActressesView(p: {
  movies: Movie[];
  javMap: Record<string, JavMeta>;
  query: string;
  size: "s" | "m" | "l";
  onlyImages: boolean;
  selActress: string | null;
  onSelActress: (name: string) => void;
  onSelectActress: (name: string) => void;
  /** กดป้ายค่ายบนการ์ด กดซ้ำเลิกกรอง (BUGS ข้อ 924) */
  onFilterStudio: (studio: string) => void;
  /** ตัวกรองจากแถบตรึงด้านบน (BUGS ข้อ 584.56 · JavActressBar.tsx) */
  filter: ActFilter;
}) {
  const { settings, update } = useSettings();
  const favs = settings?.javFavActresses ?? NO_FAVS;
  const photos = settings?.javActressPhotos ?? NO_PHOTOS;
  const [ctx, setCtx] = useState<{ name: string; count: number; hasPhoto: boolean; x: number; y: number } | null>(null);
  const [cropReq, setCropReq] = useState<{ name: string; path: string } | null>(null);
  const favOnly = p.filter.favOnly;
  const q = p.query.trim().toLowerCase();

  const profiles = useActressProfiles();
  // รายการการ์ดคิดใหม่เฉพาะตอนค่าที่ใช้เปลี่ยน · เดิมคิดชื่อทุกคนทุกครั้งที่วาด กดพับเมนูแล้วหน้าค้าง (BUGS ข้อ 971)
  const { items, others, libNames, favKeys } = useMemo(() => {
    // คนเดียวหลายชื่อที่กดหัวใจไว้ทั้งชื่อเก่าและชื่อใหม่ รวมเป็นการ์ดเดียวชื่อหลักของกลุ่ม · ค้นด้วยชื่ออื่นก็เจอ (BUGS ข้อ 395)
    // นักแสดงอื่นในคลังที่ยังไม่กดหัวใจ ขึ้นต่อท้ายให้กดหัวใจเพิ่มได้จากหน้านี้ (BUGS ข้อ 583.6 เดิมหน้านี้ว่างทั้งหน้าจนกว่าจะไปกดหัวใจในแผงข้างทีละเรื่อง)
    const favKeys = new Set(favs.map((n) => aliasKey(canonName(n))));
    const libNames = [
      ...new Set(
        p.movies.flatMap((m) => (p.javMap[m.id]?.actresses ?? []).map((a) => actressLabel(a))).filter(Boolean),
      ),
    ]
      .filter((n) => !favKeys.has(aliasKey(n)))
      .sort((a, b) => a.localeCompare(b));
    // ข้อมูลหนังไม่มีชื่อญี่ปุ่น ใช้ชื่อจากประวัติ แบบเดียวกับปุ่มชื่อ (BUGS ข้อ 909 913)
    const nameFromProfile = (name: string) => {
      const jp = japaneseName({ name, romaji: name, kanji: "", aliases: [] }, profiles);
      return jp === name ? "" : jp;
    };
    const films = filmsByPerson(p.movies, (m) => p.javMap[m.id]?.actresses);
    const rank = (names: string[]) => {
      const seen = new Set<string>();
      return (
        names
          .map((name) => canonName(name))
          .filter((name) => {
            const k = aliasKey(name);
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          })
          // ตรงตัวอักษรก่อน ตรงตามเสียงตามมา พิมพ์ผิดนิดหน่อยไว้ท้าย (BUGS ข้อ 522)
          .map((name) => {
            if (!q) return { name, score: 3 };
            // ค้นด้วยตัวอ่านของ minnano-av ก็เจอ (BUGS ข้อ 916)
            const ns = [name, webReading(name, profiles[name.trim()]), ...aliasesOf(name).map((x) => x.name)].filter(
              Boolean,
            );
            return {
              name,
              score: ns.some((n) => n.toLowerCase().includes(q)) ? 3 : Math.max(0, ...ns.map((n) => soundMatch(q, n))),
            };
          })
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .map(({ name }) => {
            const matched = films.get(aliasKey(name)) ?? [];
            const studios = [...new Set(matched.map((m) => studioName(p.javMap[m.id]?.studio ?? "")).filter(Boolean))];
            const photoPath = getActressPhoto(photos, name) ?? null;
            // ชื่อญี่ปุ่นของคนนี้จากข้อมูลเรื่อง ขึ้นใต้ชื่อโรมันในการ์ด (BUGS ข้อ 584.54 พี่กัน "เอาชื่อญี่ปุ่นด้วย")
            const kanji =
              matched
                .flatMap((m) => p.javMap[m.id]?.actresses ?? [])
                .find((a) => actressIs(a, name) && a.kanji.trim() && a.kanji.trim() !== name)
                ?.kanji.trim() || nameFromProfile(name);
            const mine = matched.flatMap((m) => p.javMap[m.id]?.actresses ?? []).filter((a) => actressIs(a, name));
            return {
              name,
              kanji,
              gap: nameGap(name, mine, profiles),
              count: matched.length,
              studios,
              photoUrl: thumbUrl(photoPath),
              hasPhoto: !!photoPath,
              photoWeb: isWebPhoto(photoPath),
            };
          })
      );
    };
    // ตัวกรองค่าย รูป และการเรียงจากแถบตรึง (BUGS ข้อ 584.56)
    const f = p.filter.photo;
    const keep = (x: { name: string; studios: string[]; hasPhoto: boolean; photoWeb: boolean }) =>
      matchProfile(profiles[x.name.trim()], p.filter) &&
      matchEra(profiles[x.name.trim()], p.filter.era) &&
      matchZodiac(profiles[x.name.trim()], p.filter.zodiac) &&
      (!p.filter.studio || x.studios.includes(p.filter.studio)) &&
      (f === "all" ||
        (f === "has" && x.hasPhoto) ||
        (f === "none" && !x.hasPhoto) ||
        (f === "web" && x.hasPhoto && x.photoWeb) ||
        (f === "own" && x.hasPhoto && !x.photoWeb));
    const order = <T extends { count: number }>(xs: T[]) =>
      p.filter.sort === "count" && !q ? [...xs].sort((a, b) => b.count - a.count) : xs;
    const items = order(rank(favs).filter(keep));
    const others = order(rank(libNames).filter(keep));
    return { items, others, libNames, favKeys };
  }, [favs, p.movies, p.javMap, q, p.filter, profiles, photos]);

  const pickPhoto = async (name: string) => {
    const picked = await pickFile("image");
    if (!picked) return;
    setCropReq({ name, path: picked });
  };

  const clearPhoto = async (name: string) => {
    await update({ javActressPhotos: withActressPhoto(photos, name, null) });
  };

  const acts = useLatestRef<CardActs>({
    open: p.onSelActress,
    menu: setCtx,
    fav: (name) => void update({ javFavActresses: toggleFavActress(favs, name) }),
    studio: p.onFilterStudio,
  });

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

  const selKey = p.selActress && aliasKey(p.selActress);
  const card = (it: CardItem, fav: boolean) => (
    <JavActressCard
      key={it.name}
      it={it}
      fav={fav}
      sel={!!selKey && selKey === aliasKey(it.name)}
      onlyImages={p.onlyImages}
      studio={p.filter.studio}
      prof={profiles[it.name.trim()]}
      acts={acts}
    />
  );

  // ปุ่มหมายเหตุแถวตัวเลขบนการ์ด อยู่หัวกลุ่มแรกที่เดียว ดูแค่รูปไม่มีแถวนี้ (BUGS ข้อ 920)
  const tipBtn = !p.onlyImages && <InfoTip title="ตัวเลขบนการ์ด" tip={CARD_TIP} noAbbr />;
  return (
    <div className="javact-page" data-jav-actresses>
      {/* ปุ่มดึงรูปนักแสดงทุกคนที่ยังไม่มีรูป แบบปุ่มดึงข้อมูลจากรหัส (BUGS ข้อ 584.50) */}
      {favs.length === 0 && (
        <div className="small javact-hint" data-jav-actresses-empty>
          ยังไม่มีนักแสดงที่กดหัวใจไว้ กดหัวใจบนรูปนักแสดงข้างล่างเพื่อเพิ่มเข้ากลุ่มที่ชอบ
        </div>
      )}
      {items.length > 0 && (
        <>
          <div className="javact-head">
            นักแสดงที่ชอบ ({items.length}) {tipBtn}
          </div>
          <div className={"javact-grid size-" + p.size + (p.onlyImages ? " only" : "")} data-jav-actresses-fav>
            {items.map((it) => card(it, true))}
          </div>
        </>
      )}
      {!favOnly && others.length > 0 && (
        <>
          <div className="javact-head">
            นักแสดงอื่นในคลัง ({others.length}) {items.length === 0 && tipBtn}
          </div>
          <div className={"javact-grid size-" + p.size + (p.onlyImages ? " only" : "")} data-jav-actresses-others>
            {others.map((it) => card(it, false))}
          </div>
        </>
      )}
      {ctx && (
        <CtxMenu
          menu="jav-actress"
          title={ctx.name}
          x={ctx.x}
          y={ctx.y}
          onClose={() => setCtx(null)}
          groups={[
            [
              {
                id: "open",
                label: L("actressMovies", { n: ctx.count }),
                icon: <IcLike size={15} fill stroke={LIKE_PINK} />,
                run: () => p.onSelActress(ctx.name),
              },
              {
                id: "photo",
                label: ctx.hasPhoto ? L("photoChange") : L("photoAdd"),
                icon: <IcPoster size={15} />,
                run: () => void pickPhoto(ctx.name),
              },
              ...(ctx.hasPhoto
                ? [
                    {
                      id: "clear",
                      label: L("photoClear"),
                      icon: <IbTrash size={15} />,
                      run: () => void clearPhoto(ctx.name),
                    },
                  ]
                : []),
              ...(favKeys.has(aliasKey(ctx.name))
                ? [
                    {
                      id: "unfav",
                      label: L("unfav"),
                      icon: <IbTrash size={15} />,
                      run: () => void update({ javFavActresses: toggleFavActress(favs, ctx.name) }),
                    },
                  ]
                : []),
            ],
          ]}
        />
      )}
      {/* หน้าต่างครอปรูปนักแสดงมีชุดเดียว เดิมวางซ้ำในทุกการ์ดทุกชั้น เปิดแล้วซ้อนหลายสิบหน้าต่าง (แคลร์เจอตอนทำข้อ 395) */}
      {cropReq && (
        <JavActressCrop actressName={cropReq.name} imagePath={cropReq.path} onClose={() => setCropReq(null)} />
      )}
    </div>
  );
}
