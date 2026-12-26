/* หน้าแดชบอร์ดนักแสดงในโปรแกรมจริง เมนูแดชบอร์ดในคลังหนังผู้ใหญ่ (BUGS ข้อ 944.9)
   ต่อข้อมูลจริงเข้า AdultDashboard.tsx ตัวเดียวกับหน้ามอคอัป ประวัติจาก useActressProfiles (minnano-av ที่ดึงไว้)
   จำนวนเรื่องนับจากคลังหนังผู้ใหญ่ เทียบทุกชื่อของคนเดียวกัน (actressIs) · นักแสดงที่ชอบจากค่าตั้ง */
import { useEffect, useMemo, useState } from "react";
import { actressIs } from "../../lib/actressAlias";
import { useActressProfiles } from "../../lib/actressProfiles";
import type { DashActress } from "../../lib/actressStats";
import { scopeOf, scopeRules } from "../../lib/adultScope";
import { useJavMeta } from "../../lib/javMeta";
import { useLibrary } from "../../lib/library";
import { useSettings } from "../../lib/settings";
import AdultDashboard from "./AdultDashboard";
import { loadDemo } from "./demoData";
import PoseDash from "./PoseDash";
import { useDashMenu, type DashGo } from "./useDashMenu";

const NO_FAVS: string[] = [];

type Tab = "people" | "poses";
const TABS: [Tab, string][] = [
  ["people", "นักแสดง"],
  ["poses", "ท่า"],
];

export default function AdultDashPage(go: DashGo) {
  const { settings } = useSettings();
  const { movies } = useLibrary();
  const jav = useJavMeta();
  const profiles = useActressProfiles();
  const favs = settings?.javFavActresses ?? NO_FAVS;
  const adultMovies = useMemo(() => {
    const rules = scopeRules(settings);
    return movies.filter((m) => scopeOf(m, rules) === "adult");
  }, [movies, settings?.folders, settings?.adultFolders, settings?.javScopeOverride]); // eslint-disable-line react-hooks/exhaustive-deps
  const dm = useDashMenu(adultMovies, go);
  const list = useMemo<DashActress[]>(() => {
    const casts = adultMovies.map((m) => jav.map[m.id]?.actresses ?? []);
    return Object.entries(profiles).map(([name, p]) => ({
      kanji: p.kanji || name,
      kana: p.kana,
      roman: p.roman,
      birth: p.birth,
      height: p.height,
      bust: p.bust,
      waist: p.waist,
      hip: p.hip,
      cup: p.cup,
      hometown: p.hometown,
      periods: p.periods,
      debutDate: p.debutDate,
      zodiac: p.zodiac,
      photo: p.photo,
      movies: casts.filter((c) => c.some((a) => actressIs(a, name))).length,
    }));
  }, [profiles, adultMovies, jav.map]);
  // โหมดพัฒนาแสดงข้อมูลตัวอย่างราว 400 คนแทน ไม่เขียนลงคลัง ตัวติดตั้งใช้ข้อมูลจริงเสมอ (BUGS ข้อ 946)
  const [demo, setDemo] = useState<DashActress[]>([]);
  useEffect(() => {
    if (import.meta.env.DEV) void loadDemo().then(setDemo);
  }, []);
  const [tab, setTab] = useState<Tab>("people"),
    tabs = (
      <div className="adash-seg" role="group" aria-label="แท็บของแดชบอร์ด">
        {TABS.map(([k, name]) => (
          <button
            type="button"
            key={k}
            className={tab === k ? "on" : ""}
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
            data-adash-tab={k}
          >
            {name}
          </button>
        ))}
      </div>
    );
  if (tab === "poses") return <PoseDash movies={adultMovies} tabs={tabs} />;
  if (demo.length)
    return (
      <>
        <AdultDashboard list={demo} favs={favs} demo coverMenu={dm.menu} tabs={tabs} />
        {dm.node}
      </>
    );
  if (!list.length) {
    return (
      <div className="adash adash-empty" data-adash-empty>
        {tabs}
        <h1>แดชบอร์ดนักแสดง</h1>
        <p>ยังไม่มีประวัตินักแสดงที่ดึงไว้ ดึงประวัติได้ที่หน้านักแสดง แล้วแดชบอร์ดจะขึ้นเอง</p>
      </div>
    );
  }
  return (
    <>
      <AdultDashboard list={list} favs={favs} coverMenu={dm.menu} tabs={tabs} />
      {dm.node}
    </>
  );
}
