/* ตัวแปลงชื่อที่ใช้ประวัติ minnano-av เติมคานะและยืนยันชื่อโรมัน (BUGS ข้อ 985.1) */
import { expect, it } from "vitest";
import type { Actress, ActressProfile } from "./api";
import rustDefaults from "../../src-tauri/src/app/store_defaults.rs?raw";
import { DEFAULT_READER, nameReader, readTs, setNameReader } from "./nameReaders";

const act = (kanji: string, kana: string, romaji: string): Actress => ({
  name: kanji,
  kanji,
  kana,
  romaji,
  aliases: [],
});
const prof = (kanji: string, kana: string, roman: string, aliasNotes: object[] = []) => ({
  x: { kanji, kana, roman, aliasNotes } as unknown as ActressProfile,
});

it("ค่าตั้งต้นเป็นรุ่น 4 ตรงกับฝั่ง Rust ค่าที่ไม่รู้จักกลับมาที่ค่าตั้งต้น (BUGS ข้อ 954.2)", () => {
  expect(DEFAULT_READER).toBe("ts4");
  expect(rustDefaults).toContain(`jav_name_reader: "${DEFAULT_READER}".into()`);
  setNameReader("ts1");
  expect(nameReader()).toBe("ts1");
  setNameReader("ts9");
  expect(nameReader()).toBe("ts4");
  setNameReader(undefined);
  expect(nameReader()).toBe("ts4");
});

it("เว็บไม่ให้คานะ ใช้คานะจากประวัติของคันจิเดียวกัน", async () => {
  const p = prof("芹沢恋", "せりざわれん", "Serizawa Ren");
  expect(await readTs(2, act("芹沢恋", "", "Serizawa Rin"), p)).toBe("Serizawa Ren");
  expect(await readTs(2, act("芹沢恋", "", "Serizawa Rin"))).toBe("");
});

it("รุ่น 4 ไม่ใช้ชื่อโรมันที่พิมพ์ผิดหรือสลับลำดับ", async () => {
  const typo = prof("如月ゆの", "きさらぎゆの", "Ksaragi Yuno");
  expect(await readTs(4, act("如月ゆの", "きさらぎゆの", "Yuno Kisaragi"), typo)).toBe("Kisaragi Yuno");
  const swapped = prof("水川スミレ", "みずかわすみれ", "Sumire Mizukawa");
  expect(await readTs(4, act("水川スミレ", "みずかわすみれ", "Sumire Mizukawa"), swapped)).toBe("Mizukawa Sumire");
  const good = prof("音羽詩空", "おとはねしずく", "Otohane Shizuku");
  expect(await readTs(4, act("音羽詩空", "おとはねしずく", "Shizora Otowa"), good)).toBe("Otohane Shizuku");
});

it("รุ่น 4 ชื่อที่มินนาโนพิมพ์ตัวเล็กมา ขึ้นต้นด้วยตัวใหญ่", async () => {
  const nanami = prof("岬ななみ", "みさきななみ", "misaki nanami");
  expect(await readTs(4, act("岬ななみ", "みさきななみ", ""), nanami)).toBe("Misaki Nanami");
  const kana = prof("森沢かな", "もりさわかな", "Morisawa kana");
  expect(await readTs(4, act("森沢かな", "もりさわかな", ""), kana)).toBe("Morisawa Kana");
});

it("รุ่น 4 มินนาโนแบ่งคำต่างจากเว็บอื่น ใช้การแบ่งของเว็บอื่น", async () => {
  const p = prof("古知亜美莉", "こちあみり", "Kochia Miri");
  expect(await readTs(4, act("古知亜美莉", "こちあみり", "Amiri Kochi"), p)).toBe("Kochi Amiri");
  expect(await readTs(4, act("古知亜美莉", "こちあみり", ""), p)).toBe("Kochia Miri");
});

it("ชื่อในคลังเป็นชื่ออื่นของประวัติ ได้ชื่อโรมันของชื่อนั้น", async () => {
  const p = prof("真白みのり", "ましろみのり", "Mashiro Minori", [
    { name: "白鳥えみか", kana: "しらとりえみか", roman: "Shiratori Emika", note: "" },
  ]);
  expect(await readTs(4, act("白鳥えみか", "", "Emika Shiratori"), p)).toBe("Shiratori Emika");
});

it("ชื่อฝรั่งคั่นจุด ไม่แปลงกลับจากคานะ", async () => {
  const p = prof("ジューン・ラブジョイ", "じゅーんらぶじょい", "June Lovejoy");
  const a = act("ジューン・ラブジョイ", "じゅーんらぶじょい", "Lovejoy June");
  expect(await readTs(4, a, p)).toBe("June Lovejoy");
  expect(await readTs(2, a, p)).toBe("");
});

it("ชื่อที่ใช้ตามประวัติ minnano-av ตัดเสียงยาวเหมือนชื่อที่แปลงจากคานะ (BUGS ข้อ 1424.3)", async () => {
  const p = prof("大場ゆい", "おおばゆい", "Ooba Yui");
  expect(await readTs(4, act("大場ゆい", "おおばゆい", "Yui Ooba"), p)).toBe("Oba Yui");
  expect(await readTs(2, act("大場ゆい", "おおばゆい", "Yui Ooba"), p)).toBe("Oba Yui");
});
