/* หน้า "นักแสดงที่ชอบ" (เมนูแยกในแถบซ้าย) — กดที่นักแสดงแล้วแสดงรูปฝั่งขวา + ลิสต์หนังของนักแสดงคนนั้นฝั่งซ้าย */
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import SearchBox from "../../components/SearchBox";
import { Seg } from "../../components/ui";
import {
  IbBack,
  IcCoverL,
  IcCoverM,
  IcCoverS,
  IcLike,
  IcPoster,
  IcTall,
  IcWide,
  LIKE_PINK,
} from "../../components/icons";
import { useSay } from "../../components/Say";
import { api, type Movie } from "../../lib/api";
import { useLibrary } from "../../lib/library";
import { actressLabel, useJavMeta } from "../../lib/javMeta";
import { studioName, studioWords } from "../../lib/studioNames";
import { actressIs, favPeople } from "../../lib/actressAlias";
import JavActressBar, { NO_ACT_FILTER, type ActFilter } from "./JavActressBar";
import { scopeOf, scopeRules } from "../../lib/adultScope";
import { useSettings } from "../../lib/settings";
import { withCover } from "./ShelfGrid";
import { JavGrid } from "./JavGrid";
import { ShelfTable } from "./ShelfTable";
import JavActressesView from "./JavActressesView";
import JavActressDetail from "./JavActressDetail";
import { ACTRESS_SELECT_EVENT, peekPendingActress, takePendingActress } from "../../lib/actressNav";
import { useTtlAlign } from "./useTtlAlign";

const NO_FAVS: string[] = [];
export default function JavActressesPage(p: { onOpenMovie: (id: string) => void; onPage: (pg: "settings") => void }) {
  const { settings, update } = useSettings();
  const { movies: allMovies } = useLibrary();
  const jav = useJavMeta();
  const { say, said } = useSay();

  const [query, setQuery] = useState("");
  const [selActress, setSelActress] = useState<string | null>(peekPendingActress);
  // ตั้งชื่ออื่นเป็นชื่อหลักแล้ว แผงพาไปชื่อใหม่ (BUGS ข้อ 584.188 JavMainNames.tsx)
  useEffect(() => {
    const on = (e: Event) => {
      const n = (e as CustomEvent<string>).detail;
      if (n) {
        setSelActress(n);
        takePendingActress();
      }
    };
    takePendingActress();
    window.addEventListener(ACTRESS_SELECT_EVENT, on);
    return () => window.removeEventListener(ACTRESS_SELECT_EVENT, on);
  }, []);
  const [selMovie, setSelMovie] = useState<string | null>(null);
  const [onlyImages, setOnlyImages] = useState(false);

  const mode = settings?.javNameMode ?? "romaji";
  const favs = settings?.javFavActresses ?? NO_FAVS;
  const size = settings?.coverSize ?? "m";
  const view = settings?.viewMode ?? "grid";
  const orient = settings?.coverOrient ?? "tall";
  const reminder = settings?.recheckReminderDays ?? 30;

  // แยกคลังด้วยตัวช่วยกลาง โฟลเดอร์ที่ยาวที่สุดกับป้ายที่ติดเอง (BUGS ข้อ 365.1 365.5 · lib/adultScope.ts)
  const adultMovies = useMemo(() => {
    const rules = scopeRules(settings);
    return allMovies.filter((m) => scopeOf(m, rules) === "adult");
  }, [allMovies, settings?.folders, settings?.adultFolders, settings?.javScopeOverride]); // eslint-disable-line react-hooks/exhaustive-deps

  const ttl = useTtlAlign(adultMovies.length);
  // แถบกรองตรึงของหน้านักแสดง (BUGS ข้อ 584.56 · JavActressBar.tsx)
  const [actFilter, setActFilter] = useState<ActFilter>(NO_ACT_FILTER);
  const actNames = useMemo(
    () => [
      ...new Set(
        adultMovies.flatMap((m) => (jav.map[m.id]?.actresses ?? []).map((a) => actressLabel(a))).filter(Boolean),
      ),
    ],
    [adultMovies, jav.map],
  );
  const actStudios = useMemo(() => {
    const c = new Map<string, number>();
    for (const m of adultMovies) {
      const s = studioName(jav.map[m.id]?.studio ?? "");
      if (s && (jav.map[m.id]?.actresses ?? []).length) c.set(s, (c.get(s) ?? 0) + 1);
    }
    return [...c.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [adultMovies, jav.map]);

  const actressMovies = useMemo(() => {
    if (!selActress) return [];
    // เทียบทั้งกลุ่มชื่อ คนเดียวหลายชื่อได้หนังทุกชื่อ (BUGS ข้อ 395)
    const matched = adultMovies.filter((m) => (jav.map[m.id]?.actresses ?? []).some((a) => actressIs(a, selActress)));
    const q = query.trim().toLowerCase();
    const filtered = !q
      ? matched
      : matched.filter((m) => {
          const x = jav.map[m.id];
          const hay = [m.name, x?.code, x?.titleOrig, x?.titleEn, studioWords(x?.studio ?? "")]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        });
    return filtered.map((m) => withCover(m, orient));
  }, [selActress, adultMovies, jav.map, query, orient, settings?.javActressAliases]); // eslint-disable-line react-hooks/exhaustive-deps

  const play = (m: Movie) =>
    api.playMovie(m.path).catch((e) => {
      say({ kind: "bad", title: "เปิดเล่นไม่ได้", detail: String(e) });
      if (String(e).includes("หาโปรแกรมเล่นหนัง")) p.onPage("settings");
    });

  const top = (
    <div className="topbar shelf-ttl" data-shelfttl>
      <div className="tbleft">
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            fontWeight: 700,
            fontSize: 13.5,
            color: "var(--txt)",
          }}
        >
          <IcLike size={15} fill stroke={LIKE_PINK} />
          นักแสดง (ที่ชอบ {favPeople(favs)})
        </span>
        <span className="ttl-drag" data-tauri-drag-region />
      </div>
      <SearchBox
        value={query}
        onChange={setQuery}
        placeholder={selActress ? `ค้นหาหนังของ ${selActress}` : "ค้นหาชื่อนักแสดง"}
        label="ค้นหานักแสดง"
        width="100%"
      />
      <div />
    </div>
  );

  return (
    <>
      {ttl && createPortal(top, ttl)}
      {said}
      <div className="topbar shelfhead solo">
        <div style={{ display: "flex", alignItems: selActress ? "stretch" : "center", gap: 8, alignSelf: "stretch" }}>
          {selActress ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm javact-back"
              onClick={() => {
                setSelActress(null);
                setSelMovie(null);
              }}
            >
              <IbBack size={14} />
              กลับหน้านักแสดงทั้งหมด
            </button>
          ) : (
            <span className="small" style={{ color: "var(--txt2)", paddingLeft: 4 }}>
              กดที่การ์ดนักแสดงเพื่อดูรูปและลิสต์หนังทั้งหมด
            </span>
          )}
        </div>
        <Seg
          small
          label="มุมมอง"
          value={view}
          onChange={(v) => void update({ viewMode: v })}
          options={[
            { value: "grid", label: "ภาพปก" },
            { value: "table", label: "ตาราง" },
          ]}
        />
        <Seg
          small
          label="ขนาดปก"
          value={size}
          onChange={(v) => void update({ coverSize: v })}
          options={[
            {
              value: "s",
              label: (
                <>
                  <IcCoverS />
                  เล็ก
                </>
              ),
            },
            {
              value: "m",
              label: (
                <>
                  <IcCoverM />
                  กลาง
                </>
              ),
            },
            {
              value: "l",
              label: (
                <>
                  <IcCoverL />
                  ใหญ่
                </>
              ),
            },
          ]}
        />
        <div className="tborient">
          <Seg
            small
            label="ดูปก"
            value={orient}
            onChange={(v) => void update({ coverOrient: v })}
            options={[
              {
                value: "tall",
                label: (
                  <>
                    <IcTall />
                    ปกตั้ง
                  </>
                ),
              },
              {
                value: "wide",
                label: (
                  <>
                    <IcWide />
                    ปกนอน
                  </>
                ),
              },
            ]}
          />
          <button
            type="button"
            className={onlyImages ? "btn btn-main btn-sm" : "btn btn-ghost btn-sm"}
            style={{ margin: "0 4px" }}
            aria-pressed={onlyImages}
            onClick={() => setOnlyImages((v) => !v)}
          >
            <IcPoster size={14} />
            ดูแค่รูป
          </button>
        </div>
      </div>

      {!selActress && (
        <JavActressBar
          filter={actFilter}
          onChange={setActFilter}
          favCount={favPeople(favs)}
          studios={actStudios}
          names={actNames}
          javMap={jav.map}
        />
      )}
      <div className="content">
        <div className="shelfwrap">
          {selActress ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <b style={{ fontSize: 15 }}>{selActress}</b>
                <span className="small" style={{ color: "var(--txt2)" }}>
                  ({actressMovies.length} เรื่อง)
                </span>
              </div>
              {actressMovies.length === 0 ? (
                <div className="empty-search">
                  <div style={{ fontSize: 14 }}>ไม่พบหนังของ {selActress} ในคลังหนังผู้ใหญ่</div>
                </div>
              ) : view === "grid" ? (
                <JavGrid
                  list={actressMovies}
                  size={size}
                  selId={selMovie}
                  onSel={(id) => {
                    setSelMovie(id);
                    p.onOpenMovie(id);
                  }}
                  used={query}
                  reminder={reminder}
                  showNames={!onlyImages}
                  showDots={!onlyImages}
                  showFrames={settings?.showFrames ?? false}
                  pending={0}
                  orient={orient}
                  javMap={jav.map}
                  javNameMode={mode}
                  javFavActresses={favs}
                />
              ) : (
                <ShelfTable
                  size={size}
                  list={actressMovies}
                  selId={selMovie}
                  onSel={(id) => {
                    setSelMovie(id);
                    p.onOpenMovie(id);
                  }}
                  used={query}
                  reminder={reminder}
                  showFrames={settings?.showFrames ?? false}
                />
              )}
            </>
          ) : (
            <JavActressesView
              movies={adultMovies}
              javMap={jav.map}
              query={query}
              size={size}
              onlyImages={onlyImages}
              selActress={selActress}
              onSelActress={(name) => {
                setSelActress(name);
                setSelMovie(null);
              }}
              onFilterStudio={(studio) =>
                setActFilter((f) => ({ ...f, studio: f.studio === studio ? NO_ACT_FILTER.studio : studio }))
              }
              onSelectActress={(name) => {
                setSelActress(name);
                setSelMovie(null);
              }}
              filter={actFilter}
            />
          )}
        </div>

        {selActress && (
          <JavActressDetail
            name={selActress}
            movies={adultMovies}
            javMap={jav.map}
            onClose={() => setSelActress(null)}
            onFilterStudio={(studio) => {
              // กลับหน้ารวมพร้อมกรองค่ายนี้ ตัวกรองอื่นกับคำค้นล้างก่อน ผลจะได้ครบทั้งค่าย (BUGS ข้อ 922)
              setActFilter({ ...NO_ACT_FILTER, sort: actFilter.sort, studio });
              setQuery("");
              setSelActress(null);
              setSelMovie(null);
            }}
            onPlay={play}
            onOpenMovie={p.onOpenMovie}
          />
        )}
      </div>
    </>
  );
}
