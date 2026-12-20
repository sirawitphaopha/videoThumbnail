/* แถบกรองของหน้าคลังหนังผู้ใหญ่ นักแสดง สตูดิโอ ป้าย ซีรีส์ แท็ก ปี สถานะข้อมูล กับปุ่มทำทั้งคลัง
   แยกจาก JavParts.tsx ตอนเพิ่มตัวกรองป้ายกับซีรีส์ ไฟล์เดิมจะเกิน 450 บรรทัด (BUGS ข้อ 584.143) */
import { useState } from "react";
import Dropdown from "../../components/Dropdown";
import { IbEraser, IbPencil, IcFile, IcLike, IcPoster, IcDownload, LIKE_PINK } from "../../components/icons";
import type { Movie } from "../../lib/api";
import { actressLabel, isFavActress, useJavMeta } from "../../lib/javMeta";
import { favPeople } from "../../lib/actressAlias";
import { useSettings } from "../../lib/settings";
import { catLabel, catOrder, groupOf, shownTags } from "../../lib/tagGroups";

/** แท็กเรียงตามหมวด ในหมวดคงลำดับเดิม (ตามชื่อหรือจำนวนเรื่อง) · BUGS ข้อ 584.158 */
const byCat = (list: string[]) =>
  list
    .map((t, i) => ({ t, i, c: catOrder(groupOf(t)?.cat) }))
    .sort((a, b) => a.c - b.c || a.i - b.i)
    .map((x) => x.t);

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
};

export function JavFilterBar(p: {
  movies: Movie[];
  onlyImages: boolean;
  onOnlyImages: () => void;
  filter: JavFilter;
  onChange: (f: JavFilter) => void;
  onImportAll: () => void;
  onOpenBatch: () => void;
  onOpenRename: () => void;
  importing: boolean;
}) {
  const { map } = useJavMeta();
  const { settings } = useSettings();
  const mode = settings?.javNameMode ?? "romaji";
  const favs = settings?.javFavActresses ?? [];

  // จำนวนเรื่องของแต่ละนักแสดง ค่าย แท็ก ชิดขวาสุดของแถวในดรอปดาวน์ (BUGS ข้อ 399 พี่กัน "ใส่จำนวน" · 399.2 "เอาเลข ฝั่งขวาสุด")
  const tally = (list: string[]) => {
    const c = new Map<string, number>();
    for (const x of list) c.set(x, (c.get(x) ?? 0) + 1);
    return c;
  };
  const actN = tally(
    p.movies.flatMap((m) => [
      ...new Set((map[m.id]?.actresses ?? []).map((a) => actressLabel(a, mode)).filter(Boolean)),
    ]),
  );
  // ค่ายเดียวกันตัวพิมพ์ต่างตามเว็บ (Prestige กับ PRESTIGE) นับเป็นค่ายเดียว ชื่อที่ขึ้นใช้แบบที่เจอบ่อยสุด (BUGS ข้อ 424 พี่กัน "ต้องตัวเดียวกัน")
  // ป้ายกับซีรีส์นับแบบเดียวกัน (BUGS ข้อ 584.143)
  const caseTally = (list: string[]) => {
    const raw = tally(list.filter(Boolean));
    const pick = new Map<string, string>();
    for (const [name, n] of raw) {
      const k = name.toLowerCase(),
        cur = pick.get(k);
      if (!cur || (raw.get(cur) ?? 0) < n) pick.set(k, name);
    }
    const out = new Map<string, number>();
    for (const [name, n] of raw) {
      const show = pick.get(name.toLowerCase()) ?? name;
      out.set(show, (out.get(show) ?? 0) + n);
    }
    return out;
  };
  const stuN = caseTally(p.movies.map((m) => map[m.id]?.studio?.trim() ?? ""));
  const lblN = caseTally(p.movies.map((m) => map[m.id]?.label?.trim() ?? ""));
  const serN = caseTally(p.movies.map((m) => map[m.id]?.series?.trim() ?? ""));
  // แท็กนับตามกลุ่มที่รวมไว้ รวมแท็กที่ใส่เอง ไม่นับที่ซ่อน (BUGS ข้อ 584.145)
  const tagN = tally(p.movies.flatMap((m) => shownTags(map[m.id]?.tags, map[m.id]?.code)));
  const actresses = [
    ...new Set(p.movies.flatMap((m) => (map[m.id]?.actresses ?? []).map((a) => actressLabel(a, mode)).filter(Boolean))),
  ].sort((a, b) => {
    const fa = isFavActress(favs, a) ? 0 : 1;
    const fb = isFavActress(favs, b) ? 0 : 1;
    return fa !== fb ? fa - fb : a.localeCompare(b);
  });

  const byName = (n: Map<string, number>) => [...n.keys()].sort((a, b) => a.localeCompare(b));
  const studios = byName(stuN);
  const labels = byName(lblN);
  const serieses = byName(serN);

  const tags = byName(tagN);

  // เรียงตามชื่อหรือตามจำนวนเรื่อง ใช้ร่วมกันทุกดรอปดาวน์ จำไว้ในเครื่อง (BUGS ข้อ 399.1 พี่กัน "กดเรียง เเละค้นหาได้")
  const [sortBy, setSortBy] = useState<"name" | "count">(() =>
    localStorage.getItem("javFilterSort") === "count" ? "count" : "name",
  );
  const setSort = (v: "name" | "count") => {
    setSortBy(v);
    localStorage.setItem("javFilterSort", v);
  };
  const order = (list: string[], n: Map<string, number>) =>
    sortBy === "count" ? [...list].sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0) || a.localeCompare(b)) : list;
  const sortTools = (
    <div className="ddsort" role="group" aria-label="เรียงรายการ">
      <span className="small">เรียง</span>
      <button
        type="button"
        className={"btn btn-sm " + (sortBy === "name" ? "btn-main" : "btn-ghost")}
        aria-pressed={sortBy === "name"}
        onClick={() => setSort("name")}
        data-ddsort="name"
      >
        ตามชื่อ
      </button>
      <button
        type="button"
        className={"btn btn-sm " + (sortBy === "count" ? "btn-main" : "btn-ghost")}
        aria-pressed={sortBy === "count"}
        onClick={() => setSort("count")}
        data-ddsort="count"
      >
        ตามจำนวนเรื่อง
      </button>
    </div>
  );
  const actOpts = [
    { value: "", label: `นักแสดงทั้งหมด (${actresses.length})` },
    ...order(actresses, actN).map((a) => ({
      value: a,
      label: `${isFavActress(favs, a) ? "♥ " : ""}${a}`,
      note: String(actN.get(a) ?? 0),
    })),
  ];
  const stuOpts = [
    { value: "", label: `สตูดิโอทั้งหมด (${studios.length})` },
    ...order(studios, stuN).map((s) => ({ value: s, label: s, note: String(stuN.get(s) ?? 0) })),
  ];
  const lblOpts = [
    { value: "", label: `ป้ายทั้งหมด (${labels.length})` },
    ...order(labels, lblN).map((s) => ({ value: s, label: s, note: String(lblN.get(s) ?? 0) })),
  ];
  const serOpts = [
    { value: "", label: `ซีรีส์ทั้งหมด (${serieses.length})` },
    ...order(serieses, serN).map((s) => ({ value: s, label: s, note: String(serN.get(s) ?? 0) })),
  ];
  const tagOpts = [
    { value: "", label: `แท็กทั้งหมด (${tags.length})` },
    ...byCat(order(tags, tagN)).map((t) => ({
      value: t,
      label: `#${t}`,
      note: String(tagN.get(t) ?? 0),
      hint: groupOf(t)?.meaning || undefined,
      group: catLabel(groupOf(t)?.cat),
    })),
  ];
  // ปีที่วางขาย ใหม่ไปเก่า พร้อมจำนวนเรื่องชิดขวา (BUGS ข้อ 471.6 พี่กันสั่ง "กรองตามปีได้") · เรื่องที่ไม่มีวันออกไม่นับ
  const yearN = tally(p.movies.map((m) => (map[m.id]?.releaseDate ?? "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)));
  const yearOpts = [
    { value: "", label: `ทุกปี (${yearN.size})` },
    ...[...yearN.keys()]
      .sort((a, b) => b.localeCompare(a))
      .map((y) => ({ value: y, label: `ปี ${y}`, note: String(yearN.get(y) ?? 0) })),
  ];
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
    p.filter.state !== "all"
  );

  return (
    <div className="javbar" data-jav-bar>
      <Dropdown
        label="กรองนักแสดง"
        search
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
        hint="ค้นชื่อค่าย"
        tools={sortTools}
        value={p.filter.studio}
        onChange={(v) => p.onChange({ ...p.filter, studio: v })}
        options={stuOpts}
      />
      <Dropdown
        label="กรองป้าย"
        search
        hint="ค้นชื่อป้าย (Label)"
        tools={sortTools}
        value={p.filter.label}
        onChange={(v) => p.onChange({ ...p.filter, label: v })}
        options={lblOpts}
      />
      <Dropdown
        label="กรองซีรีส์"
        search
        hint="ค้นชื่อซีรีส์"
        tools={sortTools}
        value={p.filter.series}
        onChange={(v) => p.onChange({ ...p.filter, series: v })}
        options={serOpts}
      />
      <Dropdown
        label="กรองแท็ก"
        search
        hint="ค้นแท็ก"
        tools={sortTools}
        value={p.filter.tag}
        onChange={(v) => p.onChange({ ...p.filter, tag: v })}
        options={tagOpts}
      />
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
      {/* จอ 2K แถวปุ่มนี้กว้างเท่าแผงรายละเอียด ขอบซ้ายตรงกัน (BUGS ข้อ 875) */}
      <div className="javbar-acts">
        <button
          type="button"
          className={p.onlyImages ? "btn btn-main btn-sm" : "btn btn-ghost btn-sm"}
          aria-pressed={p.onlyImages}
          title="ซ่อนข้อความ แสดงเฉพาะรูปปก"
          onClick={p.onOnlyImages}
        >
          <IcPoster size={14} />
          ดูแค่รูป
        </button>
        {/* ปุ่มที่กดไม่ได้จางและบอกเหตุผล (BUGS ข้อ 369.6) */}
        <button
          type="button"
          className={"btn btn-sm " + (p.importing || p.movies.length === 0 ? "btn-wait" : "btn-ghost")}
          aria-disabled={p.importing || p.movies.length === 0 || undefined}
          title={p.importing ? "กำลังอ่าน .nfo รอให้เสร็จก่อน" : p.movies.length === 0 ? "ยังไม่มีเรื่องในคลังนี้" : undefined}
          onClick={() => {
            if (!p.importing && p.movies.length) p.onImportAll();
          }}
        >
          {p.importing ? <span className="spinner" /> : <IcFile size={14} />}
          {p.importing ? "กำลังอ่าน .nfo…" : "นำเข้า .nfo ทั้งหมด"}
        </button>
        <button
          type="button"
          className={"btn btn-sm " + (p.movies.length === 0 ? "btn-wait" : "btn-ghost")}
          aria-disabled={p.movies.length === 0 || undefined}
          title={p.movies.length === 0 ? "ยังไม่มีเรื่องในคลังนี้" : undefined}
          onClick={() => {
            if (p.movies.length) p.onOpenRename();
          }}
        >
          <IbPencil size={14} />
          ตั้งชื่อตามรหัส
        </button>
        <button
          type="button"
          className={"btn btn-sm " + (p.movies.length === 0 ? "btn-wait" : "btn-main")}
          aria-disabled={p.movies.length === 0 || undefined}
          title={
            p.movies.length === 0
              ? "ยังไม่มีเรื่องในคลังนี้"
              : `ยังไม่มีข้อมูล ${noData} จาก ${p.movies.length} เรื่อง หน้าต่างเลือกไว้เฉพาะเรื่องที่ยังไม่มีข้อมูล`
          }
          onClick={() => {
            if (p.movies.length) p.onOpenBatch();
          }}
          data-jav-open-batch
        >
          {/* ลูกศรลงแบบปุ่มดึงในหน้าต่างดึงข้อมูล ไม่ใช่แว่นขยาย (BUGS ข้อ 584.31 พี่กัน "เปลี่ยน icon") */}
          <IcDownload size={14} />
          ดึงข้อมูลจากรหัส ({noData})
        </button>
      </div>
    </div>
  );
}
