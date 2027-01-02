// ตัวตรวจในโปรแกรมจริง ซับที่จับคู่ไว้หายไปแล้ว เปิดหนังต้องบอกชื่อไฟล์ ซับที่ยังดีต้องใส่ได้ (BUGS ข้อ 1534)
// เดิมข้ามเงียบ ๆ หนังขึ้นมาโดยไม่มีซับ ไม่มีใครรู้ว่าไฟล์ถูกย้าย
// ใช้: เปิดโปรแกรมทดสอบ (scripts/dev-app.ps1 -Front) แล้ว node scripts/check-watch-lost-sub.mjs · มีหนังเปิดอยู่ไม่แตะ
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const DIR = resolve("test-media/สร้าง/หนัง"),
  name = existsSync(DIR) && readdirSync(DIR).find((n) => n.endsWith(".mkv"));
if (!name) {
  console.log("ไม่มีหนังทดสอบ รัน node scripts/make-test-media.mjs ก่อน");
  process.exit(1);
}
const c = await connect(),
  js = (s) => c.evaluate(s);
if (await js("!!window.__watch().movie")) {
  console.log("มีหนังเปิดอยู่ ไม่แตะ");
  process.exit(2);
}
let bad = 0;
const check = (what, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${what}  ${JSON.stringify(got)}`);
};
const dir = mkdtempSync(join(tmpdir(), "medikammer-lostsub-")),
  good = join(dir, "ดี.th.srt"),
  gone = join(dir, "หาย.th.srt"),
  movie = join(DIR, name);
writeFileSync(good, "1\r\n00:00:01,000 --> 00:00:04,000\r\nซับทดสอบ\r\n");
const toasts = () => js("[...document.querySelectorAll('.toasts .toast')].map((t)=>t.textContent).join(' | ')");
try {
  await js(
    "[...document.querySelectorAll('[data-navbar] button')].find((x)=>x.querySelector('.navtxt')?.textContent.trim()==='ดูหนัง')?.click()",
  );
  // หนังทดสอบไม่ได้อยู่ในคลัง จึงเติมซับที่จับคู่ไว้ตอนหน้าจอส่งคำสั่งเปิด ส่วนที่เหลือเป็นของจริงทั้งหมด
  await js(`(async()=>{
    const {vidApi}=await import("/src/lib/api/video.ts"), real=vidApi.watchOpen;
    window.__lostsub={got:null,undo:()=>{vidApi.watchOpen=real}};
    vidApi.watchOpen=async(a)=>(window.__lostsub.got=await real({...a,subs:${JSON.stringify([good, gone])}}));
  })()`);
  await js(`window.__watchOpen(${JSON.stringify(movie)},null,0,false,true)`);
  for (let i = 0; i < 60 && !(await js("!!window.__lostsub.got")); i++) await sleep(200);
  await sleep(400);
  const got = await js("window.__lostsub.got");
  check("บอกเฉพาะไฟล์ที่หาย", JSON.stringify(got?.lost) === JSON.stringify(["หาย.th.srt"]), got?.lost);
  check(
    "ซับที่ยังดีใส่ได้",
    got?.tracks.some((t) => t.kind === "sub" && t.external && t.ext === "srt"),
    got?.tracks.filter((t) => t.external).map((t) => t.title || t.ext),
  );
  const said = await toasts();
  check("ขึ้นแถบบอกชื่อไฟล์", said.includes("ใส่ซับที่จับคู่ไว้ไม่ได้") && said.includes("หาย.th.srt"), said);
  check("หนังยังเปิดได้", !(await js("window.__watch().mpvErr")), await js("window.__watch().mpvErr"));
} finally {
  await js(
    "if(window.__lostsub){window.__lostsub.undo();delete window.__lostsub}document.querySelector('[data-wclose]')?.click()",
  );
  await js("document.querySelectorAll('.toasts .toast .x').forEach((x)=>x.click())");
  await sleep(600);
  rmSync(dir, { recursive: true, force: true });
}
c.close();
console.log(bad ? `\nไม่ผ่าน ${bad} ข้อ` : "\nผ่านครบ");
process.exit(bad ? 1 : 0);
