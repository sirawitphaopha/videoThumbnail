// วัดเส้นแบ่งซีนของหน้าติดแท็กเทียบกับจุดเปลี่ยนห้องจริง ในโปรแกรมที่เปิดอยู่ (BUGS ข้อ 1231 · แผนขั้น 5) · อ่านหนังอย่างเดียว ออกเป็นตัวเลข
// ใช้: เปิดโปรแกรมโหมดพัฒนาก่อน แล้ว node scripts/measure-scene-cuts.mjs [--dir=โฟลเดอร์หนัง] [รหัสเรื่อง]...
// จุดจริงของ APAA-384 กับ 385 พี่กันเฉลยเอง ที่เหลืออ่านจากการลองโมเดล (docs/REPORT-2026-12-23-ลองโมเดลหาฉาก.md ข้อ 3)
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { connect } from "./lib/cdp-client.mjs";

/** ใกล้จุดจริงกี่วินาทีนับว่าเจอ เท่ากับตอนลองโมเดล */
const NEAR = 90,
  /** จุดเปลี่ยนห้องเป็นนาที */
  REAL = Object.fromEntries(
    Object.entries({
      "APAA-384": [51.6, 78.05, 99.35],
      "APAA-385": [60.6, 97.3, 126.45],
      "ADN-381": [80, 119],
      "APAA-386": [27, 79.5, 117.5],
      "BAGR-004": [9, 80],
      "SQTE-416": [41.5, 55.3, 96],
      "MIDV-286": [3, 45, 119.5],
      "WAAA-058": [46, 66],
      "MKMP-467": [3, 61, 91, 102],
      "CAWD-366": [24, 67, 90, 123.5],
      "PPPE-036": [50, 66, 107],
      "JUFE-358": [5.5, 40.5, 56, 115],
      "NHDTB-688": [61],
      "DASS-031": [42, 55, 62],
    }).map(([code, minutes]) => [code, minutes.map((m) => m * 60)]),
  ),
  KEYED = ["APAA-384", "APAA-385"];
const dir = process.argv.find((a) => a.startsWith("--dir="))?.slice(6) ?? "E:\\AV เทส2",
  asked = process.argv.slice(2).filter((a) => !a.startsWith("--")),
  files = readdirSync(dir),
  sleep = (ms) => new Promise((go) => setTimeout(go, ms));

const c = await connect(),
  invoke = (cmd, args) =>
    c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`),
  sum = { keyed: [0, 0, 0, 0], rest: [0, 0, 0, 0] };
for (const code of asked.length ? asked : Object.keys(REAL)) {
  const file = files.find((f) => f.includes(code));
  if (!file) {
    console.log(`${code} ไม่มีไฟล์ในโฟลเดอร์นี้`);
    continue;
  }
  const path = join(dir, file),
    from = Date.now();
  let map = await invoke("filmtag_map", { path });
  while (!map.done && Date.now() - from < 600_000) {
    await sleep(1000);
    map = await invoke("filmtag_map", { path });
  }
  const real = REAL[code],
    near = (list, at) => list.some((x) => Math.abs(x - at) <= NEAR),
    lines = [map.cuts.map((x) => x.at), map.cuts.filter((x) => x.sure).map((x) => x.at)],
    got = lines.flatMap((list) => [
      real.filter((t) => near(list, t)).length,
      list.filter((t) => !near(real, t)).length,
    ]);
  got.forEach((n, i) => (sum[KEYED.includes(code) ? "keyed" : "rest"][i] += n));
  const spots = map.cuts.map((x) => `${Math.round(x.at)}${x.sure ? "" : "?"}`).join(" ");
  console.log(
    `${code} จุดจริง ${real.length} · ทุกเส้นเจอ ${got[0]} เกิน ${got[1]} · เส้นที่แน่เจอ ${got[2]} เกิน ${got[3]} · ${((Date.now() - from) / 1000).toFixed(0)} วินาที · ${spots}`,
  );
}
const told = ([a, b, x, y]) => `ทุกเส้นเจอ ${a} เกิน ${b} · เส้นที่แน่เจอ ${x} เกิน ${y}`;
console.log(`\nสองเรื่องที่พี่กันเฉลย 6 จุด ${told(sum.keyed)}\nเรื่องอื่น 34 จุด ${told(sum.rest)}`);
c.close();
