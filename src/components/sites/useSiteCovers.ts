/* รูปปกของแต่ละเว็บในหน้าต่างเทียบข้อมูล กับผลเทียบว่าใกล้กับปกที่ใช้อยู่แค่ไหน (BUGS ข้อ 998.1)
   รูปที่ดึงไว้แล้วใช้จากเครื่อง ที่เหลือโหลดลงแคชปกตอนเปิดหน้าต่าง ลิงก์เดียวกันหลายเว็บโหลดครั้งเดียว · ตัวเทียบตัวเดียวกับหน้าตรวจทานปก */
import { useEffect, useMemo, useState } from "react";
import { javApi, type CoverRec, type ImgCompare } from "../../lib/api";
import type { SiteRow } from "../../lib/siteCompare";

/** ผลเทียบกับใบหลัก · base ใบหลักเอง · file ลิงก์เดียวกันคือไฟล์เดียวกันแน่นอน */
type Near = "base" | "file" | ImgCompare;
export type SiteCover = { url: string; path?: string; err?: string; near?: Near };
type Files = Record<string, { path?: string; err?: string; cmp?: ImgCompare }>;

/** ปกที่ดึงไว้ของเรื่องนี้ · อ่านไม่ได้ก็โหลดใหม่จากลิงก์ */
const savedOf = (code: string): Promise<CoverRec | undefined> =>
  javApi
    .coverList()
    .then((l) => l?.find((c) => c.code.toUpperCase() === code))
    .catch(() => undefined);

export function useSiteCovers(row: SiteRow, sites: string[]) {
  const urlOf = (s: string) => row.book?.sites[s]?.meta.coverUrl.trim() ?? "";
  // ผูกกับตัวลิงก์ ไม่ผูกกับก้อนข้อมูล บันทึกค่าหรือดึงใหม่แล้วลิงก์เดิม รูปไม่ต้องโหลดและเทียบใหม่
  const key = [...new Set(sites.map(urlOf).filter((u) => u.startsWith("http")))].join("\n");
  const urls = useMemo(() => key.split("\n").filter(Boolean), [key]);
  // ใบหลักคือปกที่คลังใช้อยู่ ไม่มีในรายการใช้ของเว็บแรก
  const base = urls.find((u) => u === row.meta.coverUrl.trim()) ?? urls[0];
  // ผลของชุดลิงก์ไหน เปลี่ยนเรื่องหรือลิงก์แล้วของเก่าไม่นับ
  const id = `${row.code}|${base}|${key}`;
  const [got, setGot] = useState<{ id: string; files: Files }>({ id, files: {} });
  const files = got.id === id ? got.files : {};

  useEffect(() => {
    let live = true;
    const put = (u: string, x: Files[string]) =>
      live &&
      setGot((g) => {
        const f = g.id === id ? g.files : {};
        return { id, files: { ...f, [u]: { ...f[u], ...x } } };
      });
    const run = async () => {
      const saved = await savedOf(row.code);
      if (!live) return;
      const load = async (u: string) => {
        try {
          const path = saved?.cands?.find((c) => c.urls.includes(u))?.path ?? (await javApi.downloadCover(u, row.code));
          put(u, { path });
          return path;
        } catch (e) {
          put(u, { err: String(e) });
          return undefined;
        }
      };
      const got = new Map(urls.map((u) => [u, load(u)]));
      const main = base && (await got.get(base));
      if (!main) return;
      for (const u of urls) {
        if (u === base) continue;
        void got.get(u)?.then(async (path) => {
          // เทียบไม่ได้ยังดูรูปได้ แค่ไม่มีค่าเทียบ
          const cmp = path && (await javApi.imageCompare(main, path).catch(() => undefined));
          if (cmp) put(u, { cmp });
        });
      }
    };
    void run();
    return () => {
      live = false;
    };
  }, [urls, base, row.code, id]);

  /** ปกของเว็บนี้ · เว็บไม่ให้ปกได้ null */
  const coverOf = (s: string): SiteCover | null => {
    const url = urlOf(s);
    if (!urls.includes(url)) return null;
    const { path, err, cmp } = files[url] ?? {};
    const first = sites.find((x) => urlOf(x) === url) === s;
    return { url, path, err, near: url !== base ? cmp : first ? "base" : "file" };
  };
  return { coverOf, baseSite: sites.find((s) => urlOf(s) === base), inUse: base === row.meta.coverUrl.trim() };
}
