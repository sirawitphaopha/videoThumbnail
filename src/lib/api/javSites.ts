/* คำสั่งของหน้าเทียบข้อมูลจากเว็บ ข้อมูลของแต่ละเว็บเก็บแยกกัน (BUGS ข้อ 987.5 · src-tauri/src/app/javmeta/site_cmd.rs) */
import { call } from "./core";
import type { JavMeta } from "./jav";

/** สิ่งที่เว็บหนึ่งให้มา · pageBytes ขนาดหน้าเว็บที่เก็บไว้หลังบีบ 0 คือไม่มี */
export type SiteRec = { meta: JavMeta; at: string; url: string; pageBytes: number };
/** ทุกเว็บของรหัสหนึ่ง · errs เว็บที่ถามรอบล่าสุดแล้วไม่ได้ พร้อมเหตุผล */
export type SiteBook = { code: string; sites: Record<string, SiteRec>; errs: Record<string, string> };
export type SitePage = { url: string; text: string };

export const javSiteApi = {
  list: () => call<SiteBook[] | null>("jav_site_list").then((x) => x ?? []),
  one: (code: string) => call<SiteBook>("jav_site_one", { code }),
  page: (code: string, site: string) => call<SitePage>("jav_site_page", { code, site }),
  /** ค่าของเรื่องหลังใช้ค่าจากเว็บที่เลือก ช่อง → เว็บ ยังไม่บันทึก */
  pick: (movieId: string, code: string, picks: Record<string, string>) =>
    call<JavMeta>("jav_site_pick", { movieId, code, picks }),
  clearPages: () => call<number>("jav_site_pages_clear"),
};
