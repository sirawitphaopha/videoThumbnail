/* รายชื่อหนังให้เลือกมาติดแท็ก (BUGS ข้อ 1229) · ฟังก์ชันล้วน */
import type { JavMeta, Movie, TaggedFilm } from "../api";
import { searchByName } from "../thaiSearch";

/** none ยังไม่ได้ติด · part ติดค้างไว้ · done ติดครบแล้ว */
export type Stage = "none" | "part" | "done";
export type PickItem = {
  m: Movie;
  /** บรรทัดแรก ชื่อไฟล์ */
  name: string;
  /** บรรทัดสอง ชื่อเรื่องจากเว็บ */
  title: string;
  stage: Stage;
  /** กี่ช่วงกับกี่จุด */
  tags: number;
};
export type PickShow = "all" | Stage;

export function pickItems(movies: Movie[], meta: Record<string, JavMeta>, films: TaggedFilm[] | null): PickItem[] {
  const byId = new Map(films?.flatMap((f) => (f.movie ? [[f.movie, f] as const] : []))),
    byPath = new Map(films?.map((f) => [f.file.path.toLowerCase(), f] as const));
  return movies
    .map((m) => {
      const f = byId.get(m.id) ?? byPath.get(m.path.toLowerCase()),
        info = meta[m.id],
        tags = f ? f.spans.length + f.pins.length : 0;
      return {
        m,
        name: m.name,
        title: info?.titleEn || info?.titleOrig || "",
        tags,
        stage: (f?.done ? "done" : tags ? "part" : "none") as Stage,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "th", { numeric: true }));
}

export const countOf = (items: PickItem[]): Record<PickShow, number> => {
  const out = { all: items.length, none: 0, part: 0, done: 0 };
  for (const x of items) out[x.stage]++;
  return out;
};

export function pickShown(items: PickItem[], show: PickShow, query: string) {
  const mine = show === "all" ? items : items.filter((x) => x.stage === show);
  return searchByName(mine, query, (x) => `${x.name} ${x.title}`);
}
