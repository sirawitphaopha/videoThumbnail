/* แถบกรองของหน้าคลังหนังผู้ใหญ่ นักแสดง สตูดิโอ ป้าย ซีรีส์ แท็ก ปี สถานะข้อมูล กับปุ่มทำทั้งคลัง
   แยกจาก JavParts.tsx ตอนเพิ่มตัวกรองป้ายกับซีรีส์ ไฟล์เดิมจะเกิน 450 บรรทัด (BUGS ข้อ 584.143) */
import { Building2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import Dropdown from "../../components/Dropdown";
import { IbEraser } from "../../components/icons";
import { IcPeople, IcTag } from "../../components/icons/guide";
import type { Movie } from "../../lib/api";
import { useJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import type { WordPick } from "../../lib/poses/filmWords";
import { FetchBtns, LibraryActs, SortTools } from "./JavFilterActs";
import JavMore from "./JavMore";
import PoseFilter from "./PoseFilter";
import type { useMovieMenu } from "./useMovieMenu";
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
  /** sample ตัวอย่างหนัง ดูจากความยาวไฟล์ */
  state: "all" | "has" | "none" | "sample";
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
export const NAME_W = 200;
export type ShelfPick = ReturnType<ReturnType<typeof useMovieMenu>["pickOf"]>;
export type JavBarProps = {
  movies: Movie[];
  /** เหตุผลที่แบ่งตามวันวางขายไม่ได้ตอนนี้ ว่างคือใช้ได้ */
  dayWhy: string;
  /** ปุ่มหน้าตาชั้นกับสีกล่อง มีเฉพาะมุมมองสันกล่อง (BUGS ข้อ 1411) */
  spineTools?: ReactNode;
  /** บันทึกชั้นเป็นรูป มีเฉพาะมุมมองสันกล่อง (BUGS ข้อ 1399) */
  onShot?: () => void;
  filter: JavFilter;
  onChange: (f: JavFilter) => void;
  onImportAll: () => void;
  /** โหมดเลือกหลายเรื่องบนชั้น · shown จำนวนเรื่องที่ชั้นแสดงอยู่ */
  pick: ShelfPick;
  shown: number;
  onOpenBatch: () => void;
  onOpenRename: () => void;
  importing: boolean;
};
/** wide จอใหญ่ งานทั้งคลังย้ายไปอยู่แถบบน แถวนี้เหลือแต่ตัวกรอง (BUGS ข้อ 1404.1) */
export function JavFilterBar({ wide, ...p }: JavBarProps & { wide: boolean }) {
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
  const opts = useJavFilterOpts({ movies: p.movies, map, mode, favs, sortBy }, settings?.javTags);
  const { actOpts, stuOpts, tagOpts } = opts;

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
    <div className={"javbar" + (wide ? " inline" : "")} data-jav-bar>
      <Dropdown
        label="กรองนักแสดง"
        icon={<IcPeople size={15} />}
        search
        cap={NAME_W}
        fit
        hint="ค้นชื่อนักแสดง"
        tools={sortTools}
        value={p.filter.actress}
        onChange={(v) => p.onChange({ ...p.filter, actress: v })}
        options={actOpts}
      />
      <Dropdown
        label="กรองสตูดิโอ"
        icon={<Building2 size={15} />}
        search
        cap={NAME_W}
        fit
        hint="ค้นชื่อค่าย"
        tools={sortTools}
        value={p.filter.studio}
        onChange={(v) => p.onChange({ ...p.filter, studio: v })}
        options={stuOpts}
      />
      <Dropdown
        label="กรองแท็ก"
        icon={<IcTag size={15} />}
        search
        cap={NAME_W}
        fit
        hint="ค้นแท็ก"
        tools={sortTools}
        value={p.filter.tag}
        onChange={(v) => p.onChange({ ...p.filter, tag: v })}
        options={tagOpts}
      />
      <PoseFilter movies={p.movies} value={p.filter.marks} onChange={(marks) => p.onChange({ ...p.filter, marks })} />
      <JavMore p={p} favs={favs} opts={opts} sortTools={sortTools} acts={wide ? undefined : <LibraryActs p={p} />} />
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
      {!wide && p.spineTools}
      {!wide && (
        <div className="javbar-acts">
          <FetchBtns p={p} />
        </div>
      )}
    </div>
  );
}
