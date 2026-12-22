/* เตรียมหน้าเว็บที่เก็บไว้ให้แสดงในกรอบ กับลิงก์หน้าจริงของแต่ละเว็บ (BUGS ข้อ 987.5) */
import type { SiteRec } from "./api";

/** ส่วนของหน้าที่เป็นข้อมูลเรื่อง ตัดเมนู โฆษณา คอมเมนต์ และเรื่องแนะนำออก · เว็บที่ไม่อยู่ในนี้ใช้ทั้งหน้า */
const MAIN_PART: Record<string, string[]> = {
  JavLibrary: ["#video_title", "#video_info"],
  Jav321: [".panel"],
};
const DROP =
  "script,style,link,meta,base,iframe,frame,object,embed,noscript,template,ins,svg,canvas,video,audio,source,img,button,form,input,select,textarea,.star-rating-control";

/** สไตล์ของกรอบ ตัวหนังสืออ่านง่าย ไม่เลียนหน้าตาเว็บเดิม */
const LOOK = `body{margin:12px 14px;font:13px/1.55 "Segoe UI","Yu Gothic UI",sans-serif;color:#333;overflow-wrap:anywhere}
h1,h2,h3,h4{font-size:15px;line-height:1.45;margin:0 0 10px}
table{border-collapse:collapse}td,th{padding:1px 12px 1px 0;vertical-align:top;text-align:left}
td.header,b{font-weight:700}td.header{white-space:nowrap}.genre{margin-right:10px}a{color:inherit;text-decoration:none}`;

/** หน้าเว็บที่ตัดของที่ทำงานหรือต่อเน็ตได้ออกหมด เหลือข้อความกับโครง */
export function sitePageHtml(html: string, site: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const parts = (MAIN_PART[site] ?? []).map((q) => doc.querySelector(q)).filter((x) => x !== null);
  const root = doc.createElement("div");
  root.append(...(parts.length ? parts : [...doc.body.childNodes]));
  root.querySelectorAll(DROP).forEach((x) => x.remove());
  for (const el of root.querySelectorAll("*"))
    for (const a of el.getAttributeNames()) if (!["class", "colspan", "rowspan"].includes(a)) el.removeAttribute(a);
  return `<!doctype html><html><head><meta charset="utf-8"><style>${LOOK}</style></head><body>${root.innerHTML}</body></html>`;
}

/** หน้าของเรื่องนี้ที่คนเปิดดูได้ · เว็บที่ตัวดึงถามเป็นข้อมูลไม่ใช่หน้าเว็บ ต่อลิงก์จากรหัสภายในในลิงก์ปก */
export function sitePublicUrl(site: string, code: string, rec: SiteRec): string {
  const cid = /\/([a-z0-9_]+)\/\1p[ls]\.jpg/i.exec(rec.meta.coverUrl)?.[1];
  if (site === "FANZA" && cid) return `https://video.dmm.co.jp/av/content/?id=${cid}`;
  if (site === "r18.dev" && cid) return `https://r18.dev/videos/vod/movies/detail/-/id=${cid}/`;
  if (site === "libredmm") return `https://www.libredmm.com/movies/${encodeURIComponent(code)}`;
  return rec.url;
}
