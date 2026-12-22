/* คำสั่งของหน้าเทียบข้อมูลจากเว็บ ข้อมูลของแต่ละเว็บเก็บแยกกัน (BUGS ข้อ 987.5 · src-tauri/src/app/javmeta/site_cmd.rs) */
import { call } from "./core";
import type { JavMeta } from "./jav";

/** สิ่งที่เว็บหนึ่งให้มา · pageBytes ขนาดหน้าเว็บที่เก็บไว้หลังบีบ 0 คือไม่มี */
export type SiteRec = { meta: JavMeta; at: string; url: string; pageBytes: number };
/** ทุกเว็บของรหัสหนึ่ง · errs เว็บที่ถามรอบล่าสุดแล้วไม่ได้ พร้อมเหตุผล */
export type SiteBook = { code: string; sites: Record<string, SiteRec>; errs: Record<string, string> };
export type SitePage = { url: string; text: string };

export type JavHome = {
  root: string;
  outside: boolean;
  missing: boolean;
  files: number;
  bytes: number;
  free: number;
  drive: string;
};
export type JavHomeProgress = { phase: "copy" | "check" | "switch" | "clean"; done: number; total: number };

export const javSiteApi = {
  list: () => call<SiteBook[] | null>("jav_site_list").then((x) => x ?? []),
  one: (code: string) => call<SiteBook>("jav_site_one", { code }),
  page: (code: string, site: string) => call<SitePage>("jav_site_page", { code, site }),
  /** ค่าของเรื่องหลังใช้ค่าจากเว็บที่เลือก ช่อง → เว็บ ยังไม่บันทึก */
  pick: (movieId: string, code: string, picks: Record<string, string>) =>
    call<JavMeta>("jav_site_pick", { movieId, code, picks }),
  /** เปิด Explorer ที่โฟลเดอร์ข้อมูลแยกเว็บ ข้าง ๆ คือปกกับข้อมูลอื่นของคลังหนังผู้ใหญ่ (BUGS ข้อ 1000) */
  openDir: () => call<void>("jav_home_open"),
  /** รูปในข้อมูลของเว็บ โหลดลงแคช คืนที่อยู่ไฟล์ (BUGS ข้อ 999.2) */
  image: (url: string, code: string) => call<string>("jav_page_image", { url, code }),
  /** ที่เก็บปก ข้อมูลแยกเว็บ แคชรูป · dest ว่างคือย้ายกลับ AppData · คืนคำเตือนถ้าลบของเดิมไม่หมด (BUGS ข้อ 1000.1 · home_cmd.rs) */
  home: () => call<JavHome>("jav_home_info"),
  moveHome: (dest: string | null) => call<string | null>("jav_home_move", { dest }),
  stopHome: () => call<void>("jav_home_stop"),
  clearPages: () => call<number>("jav_site_pages_clear"),
};
