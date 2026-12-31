/* ตัวเลือกพร้อมจำนวนเรื่องของแถบกรองคลังหนังผู้ใหญ่ นักแสดง สตูดิโอ ป้าย ซีรีส์ แท็ก ปี
   แยกจาก JavFilterBar.tsx และจำผลไว้ (BUGS ข้อ 1012.1) เดิมนับใหม่ทั้งคลังทุกครั้งที่กดเข้าเมนูหรือกดเลือกหนัง ทั้งที่ไม่มีอะไรเปลี่ยน */
import { useMemo, useState } from "react";
import type { DdOption } from "../../components/Dropdown";
import { aliasRules } from "../../lib/actressAlias";
import type { JavMeta, Movie } from "../../lib/api";
import { actressLabel, isFavActress } from "../../lib/javMeta";
import { useLibrary } from "../../lib/library";
import { studioBoth, studioName } from "../../lib/studioNames";
import { useSame } from "../../lib/useSame";
import { catLabel, catOrder, groupOf, shownTags } from "../../lib/tagGroups";

type NameMode = "romaji" | "kanji" | "both";
export type FilterSort = "name" | "count";
type Args = {
  movies: Movie[];
  map: Record<string, JavMeta>;
  mode: NameMode;
  favs: string[];
  sortBy: FilterSort;
};
type Opts = Record<"actOpts" | "stuOpts" | "lblOpts" | "serOpts" | "tagOpts" | "yearOpts", DdOption<string>[]>;

/** แท็กเรียงตามหมวด ในหมวดคงลำดับเดิม (ตามชื่อหรือจำนวนเรื่อง) · BUGS ข้อ 584.158 */
const byCat = (list: string[]) =>
  list
    .map((t, i) => ({ t, i, c: catOrder(groupOf(t)?.cat) }))
    .sort((a, b) => a.c - b.c || a.i - b.i)
    .map((x) => x.t);

function buildOpts({ metas, mode, favs, sortBy }: Omit<Args, "movies" | "map"> & { metas: JavMeta[] }): Opts {
  // จำนวนเรื่องของแต่ละนักแสดง ค่าย แท็ก ชิดขวาสุดของแถวในดรอปดาวน์ (BUGS ข้อ 399 พี่กัน "ใส่จำนวน" · 399.2 "เอาเลข ฝั่งขวาสุด")
  const tally = (list: string[]) => {
    const c = new Map<string, number>();
    for (const x of list) c.set(x, (c.get(x) ?? 0) + 1);
    return c;
  };
  const actN = tally(
    metas.flatMap((m) => [...new Set((m.actresses ?? []).map((a) => actressLabel(a, mode)).filter(Boolean))]),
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
  // ชื่อญี่ปุ่นกับอังกฤษของค่ายเดียวกันนับรวม (BUGS ข้อ 1386)
  const stuN = caseTally(metas.map((m) => studioName(m.studio ?? "")));
  const lblN = caseTally(metas.map((m) => m.label?.trim() ?? ""));
  const serN = caseTally(metas.map((m) => m.series?.trim() ?? ""));
  // แท็กนับตามกลุ่มที่รวมไว้ รวมแท็กที่ใส่เอง ไม่นับที่ซ่อน (BUGS ข้อ 584.145)
  const tagN = tally(metas.flatMap((m) => shownTags(m.tags, m.code)));
  const actresses = [
    ...new Set(metas.flatMap((m) => (m.actresses ?? []).map((a) => actressLabel(a, mode)).filter(Boolean))),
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

  const order = (list: string[], n: Map<string, number>) =>
    sortBy === "count" ? [...list].sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0) || a.localeCompare(b)) : list;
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
    ...order(studios, stuN).map((s) => ({ value: s, label: studioBoth(s), note: String(stuN.get(s) ?? 0) })),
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
  const yearN = tally(metas.map((m) => (m.releaseDate ?? "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)));
  const yearOpts = [
    { value: "", label: `ทุกปี (${yearN.size})` },
    ...[...yearN.keys()]
      .sort((a, b) => b.localeCompare(a))
      .map((y) => ({ value: y, label: `ปี ${y}`, note: String(yearN.get(y) ?? 0) })),
  ];
  return { actOpts, stuOpts, lblOpts, serOpts, tagOpts, yearOpts };
}

/** tags ค่าตั้งแท็ก ใช้เป็นตัวบอกให้นับใหม่เมื่อแก้แท็ก · กติกาชื่อนักแสดงเปลี่ยนก็นับใหม่ */
export function useJavFilterOpts({ movies, map, mode, favs, sortBy }: Args, tags: unknown): Opts {
  const rules = aliasRules();
  // ตัวเลือกมาจากข้อมูลที่ดึงไว้เท่านั้น หนังใหม่ที่ยังไม่มีข้อมูลเข้าคลังมาไม่ต้องนับใหม่ (BUGS ข้อ 1424.2)
  const now = useSame(movies.flatMap((m) => map[m.id] ?? []));
  // ระหว่างอ่านโฟลเดอร์หนังเข้ามาวินาทีละหลายก้อน นับใหม่ทั้งคลังทุกก้อนกินเวลาจอมากที่สุด อ่านจบแล้วค่อยนับทีเดียว (BUGS ข้อ 1450)
  const { scanning } = useLibrary();
  const [metas, setMetas] = useState(now);
  if (!scanning && metas !== now) setMetas(now);
  return useMemo(
    () => buildOpts({ metas, mode, favs, sortBy }),
    [metas, mode, favs, sortBy, tags, rules], // eslint-disable-line react-hooks/exhaustive-deps
  );
}
