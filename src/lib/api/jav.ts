/* คำสั่งฝั่ง Rust สำหรับคลังหนังผู้ใหญ่ตามรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md) */
import { call } from "./core";

export type CodeConfidence = "exact" | "guess" | "none";

export type ParsedCode = {
  code: string;
  kind: "standard" | "mgs" | "fc2" | "uncensored" | "";
  confidence: CodeConfidence;
  dmmCid: string | null;
};

export type Actress = {
  name: string;
  romaji: string;
  kanji: string;
  aliases: string[];
};

export type JavMeta = {
  movieId: string;
  code: string;
  titleOrig: string;
  titleEn: string;
  releaseDate: string;
  studio: string;
  label: string;
  series: string;
  director: string;
  actresses: Actress[];
  tags: string[];
  coverUrl: string;
  source: string;
  updatedAt: string;
};

export type RenamePreview = {
  movieId: string;
  moviePath: string;
  oldName: string;
  newStem: string;
  newName: string;
  sidecars: string[];
  conflict: string | null;
};

export const javApi = {
  parseCode: (filename: string) => call<ParsedCode>("jav_parse_code", { filename }),
  list: () => call<JavMeta[]>("jav_meta_list"),
  save: (meta: JavMeta) => call<JavMeta>("jav_meta_save", { meta }),
  remove: (movieId: string) => call<boolean>("jav_meta_remove", { movieId }),
  nfoImport: (movieId: string, moviePath: string) => call<JavMeta | null>("jav_nfo_import", { movieId, moviePath }),
  nfoExport: (movieId: string, moviePath: string) => call<string>("jav_nfo_export", { movieId, moviePath }),
  fetchOne: (movieId: string, code: string, force = false) => call<JavMeta>("jav_fetch_one", { movieId, code, force }),
  downloadCover: (url: string, code: string) => call<string>("jav_download_cover", { url, code }),
  downloadCoverTo: (url: string, destPath: string) => call<string>("jav_download_cover_to", { url, destPath }),
  saveActressPhoto: (name: string, srcPath: string) => call<string>("jav_save_actress_photo", { name, srcPath }),
  cacheClear: () => call<number>("jav_cache_clear"),
  renamePreview: (items: { movieId: string; moviePath: string }[], pattern: string, nameMode: string) =>
    call<RenamePreview[]>("jav_rename_preview", { items, pattern, nameMode }),
  renameApply: (items: { moviePath: string; newStem: string }[]) =>
    call<number>("jav_rename_apply", { items }),
  webOpen: (site: "javbus" | "javlibrary" | "javdb", code: string, movieId: string) =>
    call<void>("jav_web_open", { site, code, movieId }),
  webGrab: () => call<JavMeta>("jav_web_grab"),
  webRegionStart: () => call<void>("jav_web_region_start"),
  webRegionPoll: () => call<{ text: string; links: string[]; imageUrl: string } | null>("jav_web_region_poll"),
  webClose: () => call<void>("jav_web_close"),
  webClearProfile: () => call<void>("jav_web_clear_profile"),
};
