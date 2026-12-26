/* แถบกรองของหน้าคลังหนังผู้ใหญ่ นักแสดง สตูดิโอ ป้าย ซีรีส์ แท็ก ปี สถานะข้อมูล กับปุ่มทำทั้งคลัง
   แยกจาก JavParts.tsx ตอนเพิ่มตัวกรองป้ายกับซีรีส์ ไฟล์เดิมจะเกิน 450 บรรทัด (BUGS ข้อ 584.143) */
import { useState } from "react";
import Dropdown from "../../components/Dropdown";
import { IbEraser, IcCalendar, IcLike, LIKE_PINK } from "../../components/icons";
import type { Movie } from "../../lib/api";
import { useJavMeta } from "../../lib/javMeta";
import { favPeople } from "../../lib/actressAlias";
import { useSettings } from "../../lib/settings";
import type { WordPick } from "../../lib/poses/filmWords";
import { setByDay, useByDay } from "../../lib/shelfDays";
import { JavFilterActs, SortTools } from "./JavFilterActs";
import PoseFilter from "./PoseFilter";
import { useJavFilterOpts, type FilterSort } from "./useJavFilterOpts";

/** year ปีที่วางขาย สี่หลักจากวันออก ว่างคือทุกปี (BUGS ข้อ 471.6) */
/** label ป้าย series ซีรีส์ ค่ายเดียวมีหลายป้ายหลายซีรีส์ (BUGS ข้อ 584.143) */
export type JavFilter = {
  actress: string;
  studio: string;
  label: string;
  series: string;
  tag: string;
  year: string;
  state: "all" | "has" | "none";
  favOnly: boolean;
  /** ท่ากับการกระทำ เลือกได้หลายคำ (BUGS ข้อ 1232) */
  marks: WordPick;
};

/** ไม่กรองอะไร */
export const NO_JAV_FILTER: JavFilter = {
  actress: "",
  studio: "",
  label: "",
  series: "",
  tag: "",
  year: "",
  state: "all",
  favOnly: false,
  marks: { words: [], all: true },
};

/** ชิ้นเดิมตลอด ตัวเลือกที่จำไว้ไม่ถูกนับใหม่ */
const NO_FAVS: string[] = [];
/** ปุ่มที่เป็นรายชื่อกว้างเท่ากันทุกปุ่ม เดิมยืดตามชื่อที่ยาวสุด ซีรีส์ปุ่มเดียวกว้าง 819 จุด (BUGS ข้อ 1017) */
const NAME_W = 200;
export type JavBarProps = {
  movies: Movie[];
  onlyImages: boolean;
  onOnlyImages: () => void;
  /** มุมมองภาพปก การแบ่งตามวันใช้กับมุมมองนี้ */
  grid: boolean;
  filter: JavFilter;
  onChange: (f: JavFilter) => void;
  onImportAll: () => void;
  onOpenBatch: () => void;
  onOpenRename: () => void;
  importing: boolean;
};
export function JavFilterBar(p: JavBarProps) {
  const { map } = useJavMeta();
  const { settings } = useSettings();
  const mode = settings?.javNameMode ?? "romaji";
  const favs = settings?.javFavActresses ?? NO_FAVS;

  // เรียงตามชื่อหรือตามจำนวนเรื่อง ใช้ร่วมกันทุกดรอปดาวน์ จำไว้ในเครื่อง (BUGS ข้อ 399.1 พี่กัน "กดเรียง เเละค้นหาได้")
  const [sortBy, setSortBy] = useState<FilterSort>(() =>
    localStorage.getItem("javFilterSort") === "count" ? "count" : "name",
  );
  const setSort = (v: FilterSort) => {
    setSortBy(v);
    localStorage.setItem("javFilterSort", v);
  };
  const sortTools = <SortTools sortBy={sortBy} setSort={setSort} />;
  const byDay = useByDay();
  const { actOpts, stuOpts, lblOpts, serOpts, tagOpts, yearOpts } = useJavFilterOpts(
    { movies: p.movies, map, mode, favs, sortBy },
    settings?.javTags,
  );
  const stOpts: { value: "all" | "has" | "none"; label: string }[] = [
    { value: "all", label: "ข้อมูลทั้งหมด" },
    { value: "has", label: "มีข้อมูลแล้ว" },
    { value: "none", label: "ยังไม่มีข้อมูล" },
  ];

  // เรื่องที่ยังไม่มีข้อมูล นิยามเดียวกับตัวกรองสถานะ ยังไม่มีข้อมูล (useJavShelf.ts) เลขบนปุ่มดึงนับเฉพาะพวกนี้ (BUGS ข้อ 584.41)
  const noData = p.movies.filter((m) => !map[m.id]).length;
  const hasAny = !!(
    p.filter.actress ||
    p.filter.studio ||
    p.filter.label ||
    p.filter.series ||
    p.filter.tag ||
    p.filter.year ||
    p.filter.favOnly ||
    p.filter.marks.words.length ||
    p.filter.state !== "all"
  );

  return (
    <div className="javbar" data-jav-bar>
      <Dropdown
        label="กรองนักแสดง"
        search
        cap={NAME_W}
        hint="ค้นชื่อนักแสดง"
        tools={sortTools}
        value={p.filter.actress}
        onChange={(v) => p.onChange({ ...p.filter, actress: v })}
        options={actOpts}
      />
      <button
        type="button"
        className={p.filter.favOnly ? "btn btn-main btn-sm" : "btn btn-ghost btn-sm"}
        aria-pressed={p.filter.favOnly}
        title="แสดงเฉพาะเรื่องที่มีนักแสดงที่กดหัวใจไว้"
        onClick={() => p.onChange({ ...p.filter, favOnly: !p.filter.favOnly })}
      >
        <IcLike size={14} fill={p.filter.favOnly || favs.length > 0} stroke={p.filter.favOnly ? "#fff" : LIKE_PINK} />
        นักแสดงที่ชอบ{favs.length > 0 ? ` (${favPeople(favs)})` : ""}
      </button>
      <Dropdown
        label="กรองสตูดิโอ"
        search
        cap={NAME_W}
        hint="ค้นชื่อค่าย"
        tools={sortTools}
        value={p.filter.studio}
        onChange={(v) => p.onChange({ ...p.filter, studio: v })}
        options={stuOpts}
      />
      <Dropdown
        label="กรองป้าย"
        search
        cap={NAME_W}
        hint="ค้นชื่อป้าย (Label)"
        tools={sortTools}
        value={p.filter.label}
        onChange={(v) => p.onChange({ ...p.filter, label: v })}
        options={lblOpts}
      />
      <Dropdown
        label="กรองซีรีส์"
        search
        cap={NAME_W}
        hint="ค้นชื่อซีรีส์"
        tools={sortTools}
        value={p.filter.series}
        onChange={(v) => p.onChange({ ...p.filter, series: v })}
        options={serOpts}
      />
      <Dropdown
        label="กรองแท็ก"
        search
        cap={NAME_W}
        hint="ค้นแท็ก"
        tools={sortTools}
        value={p.filter.tag}
        onChange={(v) => p.onChange({ ...p.filter, tag: v })}
        options={tagOpts}
      />
      <PoseFilter movies={p.movies} value={p.filter.marks} onChange={(marks) => p.onChange({ ...p.filter, marks })} />
      <Dropdown
        label="กรองปี"
        value={p.filter.year}
        onChange={(v) => p.onChange({ ...p.filter, year: v })}
        options={yearOpts}
      />
      <Dropdown
        label="สถานะข้อมูล"
        value={p.filter.state}
        onChange={(v) => p.onChange({ ...p.filter, state: v })}
        options={stOpts}
      />
      {/* แบ่งคลังเป็นช่วงตามวันวางขาย ค่าเดียวกับสวิตช์ในหน้าตั้งค่า (BUGS ข้อ 1024) */}
      <button
        type="button"
        className={"btn btn-sm " + (!p.grid ? "btn-wait" : byDay ? "btn-main" : "btn-ghost")}
        aria-pressed={byDay}
        aria-disabled={!p.grid || undefined}
        title={!p.grid ? "ใช้ได้ในมุมมองภาพปก" : byDay ? "กดเพื่อเลิกแบ่งตามวัน กลับไปเรียงต่อกันทั้งคลัง" : "แบ่งคลังเป็นช่วงตามวันวางขาย"}
        onClick={() => {
          if (p.grid) setByDay(!byDay);
        }}
        data-jav-byday
      >
        <IcCalendar size={14} />
        แยกตามวันขาย
      </button>
      {/* ปุ่มล้างตัวกรองแบบปุ่มล้างของหน้าอื่น ไอคอนยางลบ อยู่ที่เดิมเสมอ ไม่มีตัวกรองจางพร้อมเหตุผล แถบไม่ขยับ
          (BUGS ข้อ 584.37 พี่กัน "เราขอปุ่มล้างค่าการกรองด้วย เอาปุ่มให้เหมือนเมนูอื่นนะ" · เดิมขึ้นเฉพาะตอนกรอง ไม่มีไอคอน) */}
      <button
        type="button"
        className={"btn btn-sm " + (hasAny ? "btn-ghost" : "btn-wait")}
        aria-disabled={!hasAny || undefined}
        title={hasAny ? "ล้างตัวกรองทุกช่อง กลับไปเห็นทุกเรื่อง" : "ยังไม่ได้กรองอะไร"}
        onClick={() => {
          if (hasAny) p.onChange(NO_JAV_FILTER);
        }}
        data-jav-clear-filter
      >
        <IbEraser size={14} />
        ล้างตัวกรอง
      </button>
      <JavFilterActs p={p} noData={noData} />
    </div>
  );
}
