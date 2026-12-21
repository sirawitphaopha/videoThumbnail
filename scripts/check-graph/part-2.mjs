// part-2 · ส่วนหนึ่งของ check-graph.mjs เนื้อในบล็อก if บรรทัด 939 ถึง 1048 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  A,
  c,
  check,
  hoverMid,
  openDrop,
  plotReady,
  q,
  shot,
  shotHere,
  sleep,
  text,
  view,
  vtext,
  waitFor,
} from "./head.mjs";
import { SONG_SECS, allOn, kxAll, kxIn, mid, rh0, rh1, rh2, sp } from "./part-1.mjs";

check(
  "แถบซูมเวลา ลากขวาช่วงสั้นลง ซูมรอบกลางเดิม · ลากซ้ายสุดกลับทั้งเรื่อง · กดปุ่มซูมเข้าแล้วปุ่มบนแถบเลื่อนขวาตาม",
  sp(rh1) < sp(rh0) - 5 &&
    Math.abs(mid(rh1) - mid(rh0)) <= 2 &&
    allOn &&
    rh2[0] === 0 &&
    rh2[1] === SONG_SECS &&
    kxIn > kxAll + 5,
  `${rh0.join("–")} → ${rh1.join("–")} วิ · ลากซ้ายสุด ${rh2.join("–")} ทั้งเรื่อง ${allOn} · ปุ่มบนแถบ ${Math.round(kxAll)} → ${Math.round(kxIn)}`,
);
await c.click("[data-zoomout]");
await sleep(300);
await c.evaluate(`document.querySelector('[data-zoom="all"]').click()`);
await c.click('[data-vz="1"]');
await q("document.querySelector('[data-style=aud]').click()");
await sleep(300);
await view("loud");
check("เพลงจริง ความดังรวม", /LUFS/.test(await text("[data-graphtiles]")), await text("[data-graphtiles]"));
await shot("27-เพลงจริง-ความดัง.png");
await view("spek");
await sleep(600);
const vSong = await vtext();
check("เพลงจริง FLAC วิเคราะห์ ไม่ขึ้นเตือนว่าแปลงมาจาก MP3", !vSong.includes("แปลงมาจาก MP3"), vSong);
await shot("28-เพลงจริง-วิเคราะห์-FLAC.png");
await openDrop(A("เพลงจริง MP3 320k.mp3"), "เพลงจริง MP3 320k");
await plotReady();
await sleep(600);
const vMp3 = await vtext();
check("เพลงจริง MP3 320k วิเคราะห์ บอกเสียงสูงสุด และว่าเป็นปกติของ MP3", vMp3.includes("ปกติตัวเข้ารหัส MP3"), vMp3);
await shot("29-เพลงจริง-วิเคราะห์-MP3.png");
await openDrop(A("เพลงจริง AAC 256k.m4a"), "เพลงจริง AAC 256k");
await plotReady();
await sleep(600);
const vAac = await vtext();
check(
  "เพลงจริง AAC 256k เปิดได้ วิเคราะห์บอกว่าเป็นปกติของ AAC",
  vAac.includes("ปกติของ AAC") && (await text("[data-graphinfo]")).includes("AAC"),
  vAac,
);
await shot("30-เพลงจริง-วิเคราะห์-AAC.png");
await openDrop(A("เพลงจริง FLAC แปลงจาก MP3.flac"), "เพลงจริง FLAC แปลงจาก");
await plotReady();
await sleep(600);
const vSongFake = await vtext();
check("เพลงจริง FLAC ที่แปลงมาจาก MP3 128k ขึ้นเตือนว่าน่าจะแปลงมา", vSongFake.includes("แปลงมาจาก MP3 หรือ AAC"), vSongFake);
await shot("31-เพลงจริง-FLAC-ปลอม.png");
await view("psd");
await waitFor("return !!document.querySelector('[data-psdchecks]')", 30000);
await openDrop(A("เพลงจริง 96k 24-bit.flac"), "เพลงจริง 96k 24-bit");
await plotReady();
await waitFor("return !!document.querySelector('[data-psdchecks]')", 30000);
await hoverMid("[data-psdbox]", 0.3, 0.5);
// เพลงจริงไม่มีเสียงฮัม (เดิมโน้ตเบสใกล้ 60 Hz โดนเตือน เจอตอนตรวจภาพ 7 พ.ย. 2569)
const realChecks = await text("[data-psdchecks]");
check(
  "เพลงจริง ความถี่เฉลี่ย ไม่ขึ้นเตือนเสียงหึ่งจากไฟบ้าน",
  !(await q("return !!document.querySelector('[data-psdcheck=hum]')")) && !realChecks.includes("เสียงหึ่ง"),
  realChecks.replace(/\s+/g, " "),
);
check(
  "เพลงจริง ความถี่เฉลี่ย ชี้แล้วช่องใต้กราฟบอกความถี่กับโน้ต",
  /Hz \([A-G]#?-?\d+\)/.test(await text("[data-psdcursor]")),
  `${await text("[data-psdcursor]")} · ${await text("[data-psdpeak]")}`,
);
await shotHere("32-เพลงจริง-ความถี่เฉลี่ย.png");
await c.move(500, 12);

// ซ้อนทุกช่อง แบบ SpectrumAnalyzer (พี่กัน *"เราอยากให้มันซ้อนกันแบบนี้ได้ของ spectrum ที่ดูได้ทุกความถี่ เเละมีสีที่ต่างกัน"*)
await q("document.querySelector('[data-psdch=all]').click()");
await waitFor(
  "return document.querySelectorAll('[data-psdkey]').length === 4 && !/—/.test(document.querySelector('[data-psdcursor]').textContent)",
  30000,
);
await hoverMid("[data-psdbox]", 0.3, 0.5);
const keys = await q(
  "return [...document.querySelectorAll('[data-psdkey]')].map((b) => b.dataset.psdkey + ' ' + getComputedStyle(b.querySelector('i')).backgroundColor)",
);
const curAll = await text("[data-psdcursor]");
const mv = Number((curAll.match(/M (−?[\d.]+) dB/) ?? [])[1]?.replace("−", "-")),
  sv = Number((curAll.match(/S (−?[\d.]+) dB/) ?? [])[1]?.replace("−", "-"));
check(
  "เพลงจริง ความถี่เฉลี่ยซ้อนทุกช่อง ได้ 4 เส้น L R M S สีไม่ซ้ำกัน ช่องบอกค่าครบ 4 ค่า · เส้นข้างเบากว่าเส้นกลางแบบเพลงทั่วไป",
  keys.length === 4 &&
    keys.map((k) => k.split(" ")[0]).join(" ") === "FL FR M S" &&
    new Set(keys.map((k) => k.slice(k.indexOf(" ")))).size === 4 &&
    /L .* R .* M .* S /.test(curAll) &&
    sv < mv,
  `${keys.join(" · ")} · ${curAll}`,
);
await shotHere("32ข-เพลงจริง-ซ้อนทุกช่อง.png");
await c.move(500, 12);
await c.click('[data-psdkey="S"]');
await sleep(300);
await hoverMid("[data-psdbox]", 0.3, 0.5);
const curNoS = await text("[data-psdcursor]");
await c.click('[data-psdkey="FL"]');
await c.click('[data-psdkey="FR"]');
await c.click('[data-psdkey="M"]');
await sleep(300);
const lastOn = await q(
  "return [...document.querySelectorAll('[data-psdkey][aria-pressed=true]')].map((b) => b.dataset.psdkey).join(' ')",
);
check(
  "กดป้าย S ซ่อนเส้นข้าง ช่องบอกค่าเหลือ 3 ค่า · กดซ่อนจนเหลือเส้นสุดท้าย ซ่อนต่อไม่ได้",
  !/ S /.test(curNoS + " ") && /M /.test(curNoS) && lastOn === "M",
  `${curNoS} · เหลือแสดง ${lastOn}`,
);
await q("document.querySelector('[data-psdch=mix]').click()");
await sleep(300);
await view("wave");

export { vSong, vMp3, vAac, vSongFake, realChecks, keys, curAll, mv, sv, curNoS, lastOn };
