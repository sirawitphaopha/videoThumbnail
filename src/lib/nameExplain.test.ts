/* เทสการแยกเสียงคันจิในชื่อ เสียงขุ่น เสียงกัก คำที่อ่านรวม และชื่อที่อ่านพิเศษ (BUGS ข้อ 1039.1) */
import { describe, expect, it } from "vitest";
import { kanaToHepburn } from "./kana";
import { nameParts, readsAs } from "./kanjiReading";
import { explainName as nameExplain } from "./nameExplain";
import { nameSound } from "./nameSound";

const reads = (jp: string, kana: string) => readsAs(jp, kanaToHepburn(kana));
const story = (jp: string, kana: string, roman = "") => {
  const s = nameExplain(jp, kana, roman);
  return `${s.kind} ${s.parts.map((x) => `${x.text}${x.word ? `(${x.word})` : ""}${x.odd ? "*" : ""}=${x.sound}`).join(" ")}`;
};

describe("เสียงที่เปลี่ยนตอนคันจิต่อกัน", () => {
  it.each([
    ["小野六花", "おのりっか"],
    ["一平", "いっぺい"],
    ["一色", "いっしき"],
    ["一丁", "いっちょう"],
    ["小川", "おがわ"],
    ["立花", "たちばな"],
    ["石橋", "いしばし"],
    ["佐々木", "ささき"],
    ["服部", "はっとり"],
    ["長谷川", "はせがわ"],
    ["龍ヶ崎", "りゅうがさき"],
    ["一ノ瀬", "いちのせ"],
  ])("%s อ่าน %s ได้", (jp, kana) => expect(reads(jp, kana)).toBe(true));
  it.each([
    ["小野六花", "おのりっき"],
    // กักได้เฉพาะตัวถัดไปขึ้นต้นด้วยแถวที่ทำให้กัก
    ["六花", "りっぱな"],
    // ぱ อยู่หลัง っ กับ ん เท่านั้น
    ["立花", "たちぱな"],
  ])("%s อ่าน %s ไม่ได้", (jp, kana) => expect(reads(jp, kana)).toBe(false));
  it("ตัวแรกของชื่อต้นไม่ขุ่น ตัวกลางนามสกุลขุ่นได้", () => {
    expect(readsAs("小川花", "Ogawa Hana")).toBe(true);
    expect(readsAs("小川花", "Ogawa Bana")).toBe(false);
  });
});

describe("คำที่อ่านรวมทั้งคำ", () => {
  it("五十嵐 มาจากตาราง ไม่ใช่ต่อเสียงได้โดยบังเอิญ", () =>
    expect(nameParts("五十嵐", "Igarashi").every((x) => x.word === "五十嵐")).toBe(true));
  it("คำรวมอยู่กลางชื่อได้", () =>
    expect(story("小日向郁美", "こひなたいくみ")).toBe("fits 小=ko 日(日向)=hinata 向(日向)=hinata 郁=iku 美=mi"));
  it("นามสกุลที่มี の แทรกโดยไม่เขียน", () => expect(reads("木下ひまり", "きのしたひまり")).toBe(true));
});

describe("อธิบายชื่อ", () => {
  it("อ่านพิเศษ บอกตัวที่สะดุดตัวเดียว ตัวอื่นยังบอกเสียงให้", () => {
    expect(story("水谷心音", "みずたにここね")).toBe("odd 水=mizu 谷=tani 心*=koko 音=ne");
    expect(story("小野六花", "おのりっき")).toBe("odd 小=o 野=no 六=ri 花*=kki");
  });
  it("แบ่งไม่ถูกว่าใครอ่านเสียงไหน บอกรวมเป็นช่วง", () =>
    expect(story("穂花あいり", "ほのかあいり", "Airi Honoka")).toBe(
      "odd 穂(穂花)*=honoka 花(穂花)*=honoka あいり=airi",
    ));
  it("คานะชี้ขาด โรมันของเว็บผิดก็ใช้เสียงจากคานะ", () => {
    expect(story("花狩まい", "かがりまい", "Mai Hanakari")).toBe("fits 花=ka 狩=gari まい=mai");
    expect(nameExplain("花狩まい", "かがりまい", "Mai Hanakari").wrongRoman).toBe(true);
    expect(nameExplain("花狩まい", "かがりまい", "Kagari Mai").wrongRoman).toBe(false);
    // ชื่อเก่าในวงเล็บไม่นับว่าโรมันผิด
    const old = ["木下ひまり", "きのしたひまり（はなざわひまり）", "Himari Kinoshita (Himari Hanazawa)"] as const;
    expect(nameExplain(...old)).toMatchObject({ kind: "fits", wrongRoman: false });
  });
  it("ไม่มีคานะและโรมันไม่ตรง ไม่เดาว่าอ่านพิเศษ", () => expect(story("碧しの", "", "Shino Megumi")).toBe("unsure 碧= しの="));
});

it("ตัวสะกด dz กับ mm ได้เสียงเดียวกับแบบปกติ", () => {
  expect(nameSound("Shidzuki")).toBe(nameSound("Shizuki"));
  expect(nameSound("Homma")).toBe(nameSound("Honma"));
});
