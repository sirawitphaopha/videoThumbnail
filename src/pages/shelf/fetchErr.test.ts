/* แยกเหตุผลที่เว็บถามไม่ได้ ออกจากเว็บที่ตอบว่าไม่มีเรื่องนี้ ข้อความตรงกับฝั่ง Rust (BUGS ข้อ 1424.3) */
import { expect, it } from "vitest";
import net from "../../../src-tauri/src/app/javmeta/fetch_net.rs?raw";
import quota from "../../../src-tauri/src/app/javmeta/quota.rs?raw";
import rest from "../../../src-tauri/src/app/javmeta/site_rest.rs?raw";
import { askedSplit, cantAsk, whySay } from "./fetchErr";

/** ข้อความในเครื่องหมายคำพูดของไฟล์ Rust ที่มีคำนี้ */
const said = (rust: string, word: string) => rust.match(new RegExp(`"[^"\\n]*${word}[^"\\n]*"`))?.[0] ?? "";

it.each([
  ["ต่อไม่ติด", said(net, "ติดต่อเว็บ")],
  ["หาเว็บไม่เจอ", said(net, "หาเว็บ")],
  ["ครบโควตา", said(quota, "ให้ถามได้")],
  ["พักไว้", said(rest, "พักเว็บ")],
  ["ให้ยืนยันว่าเป็นคน", said(rest, "ขอให้ยืนยัน")],
  ["เว็บปฏิเสธ", "curl: (22) The requested URL returned error: 403"],
])("%s นับว่าถามไม่ได้", (_, why) => {
  expect(why).not.toBe("");
  expect(cantAsk(why)).toBe(true);
});

it.each(["libredmm ไม่มีเรื่อง SSIS-403", "The requested URL returned error: 404", "DLgetchu ไม่มีเรื่อง ABC-429"])(
  "%s เว็บตอบแล้ว",
  (why) => expect(cantAsk(why)).toBe(false),
);

it("ที่เก็บปกใหญ่ไม่นับว่าให้ข้อมูล", () => {
  const asked = [
    { site: "Caribbeancom", err: "" },
    { site: "JavDB", err: "ไม่พบ" },
    ...["FANZA รูปใหญ่", "XCITY", "av-channel"].map((site) => ({ site, err: "" })),
  ];
  expect(askedSplit(asked)).toEqual({ got: 1, failed: [{ site: "JavDB", why: "ไม่พบ" }] });
});

it("เหตุผลของ curl เป็นภาษาคน ข้อความอื่นคงเดิม", () => {
  expect(whySay("curl: (22) The requested URL returned error: 404")).toBe("ไม่มีเรื่องนี้");
  expect(whySay("curl: (22) The requested URL returned error: 403 (พัก)")).toBe("เว็บปฏิเสธ ตอบรหัส 403");
  expect(whySay("av-wiki ไม่มีเรื่อง A-1")).toBe("av-wiki ไม่มีเรื่อง A-1");
});
