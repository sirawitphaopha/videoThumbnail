/* เทสเก็บรูปนักแสดงตอนดึงหนัง (BUGS ข้อ 1417.5) ชื่อคนกับลิงก์แต่งขึ้น */
import { beforeEach, expect, test, vi } from "vitest";
import type { Actress, JavMeta, SiteBook } from "./api";

const api = vi.hoisted(() => ({ actressPhotoFetch: vi.fn(), actressPhotoList: vi.fn() }));
vi.mock("./api", async (load) => ({ ...(await load<typeof import("./api")>()), javApi: api }));
import { keepCastPhotos, photoUrlsInBook, pickCastPhotos } from "./actressPhotos";

const act = (o: Partial<Actress>): Actress => ({ name: "", romaji: "", kanji: "", aliases: [], ...o });
const FANZA = "https://awsimgsrc.dmm.co.jp/pics_dig/mono/actjpgs/yama_hana.jpg";
const DMM = "https://pics.dmm.co.jp/mono/actjpgs/yama_hana.jpg";
const OTHER = "https://pics.dmm.co.jp/mono/actjpgs/kawa_yuki.jpg";
const book = (sites: Record<string, Actress[]>) =>
  ({
    code: "ABC-001",
    errs: {},
    sites: Object.fromEntries(Object.entries(sites).map(([k, actresses]) => [k, { meta: { actresses } }])),
  }) as unknown as SiteBook;
const hana = act({ name: "Yama Hana", kanji: "山花", dmmId: 7, thumb: FANZA });

beforeEach(() => {
  api.actressPhotoFetch.mockReset().mockResolvedValue({ all: [], failed: [] });
  api.actressPhotoList.mockReset().mockResolvedValue([]);
});

test("ได้ลิงก์ของคนนี้จากทุกเว็บ ไม่ซ้ำ ไม่ปนคนอื่น", () => {
  const b = book({
    FANZA: [act({ kanji: "山花", thumb: FANZA })],
    libredmm: [act({ kanji: "別名", dmmId: 7, thumb: DMM }), act({ kanji: "川雪", dmmId: 8, thumb: OTHER })],
  });
  expect(photoUrlsInBook(hana, b)).toEqual([FANZA, DMM]);
});

test("ไม่มีเลขกับคันจิ จับคู่ด้วยชื่อไฟล์รูป และไม่มีข้อมูลแยกเว็บใช้ลิงก์ของตัวเอง", () => {
  const roman = act({ name: "Yama Hana", thumb: FANZA });
  expect(photoUrlsInBook(roman, book({ "r18.dev": [act({ romaji: "Hana Yama", thumb: DMM })] }))).toEqual([FANZA, DMM]);
  expect(photoUrlsInBook(roman, null)).toEqual([FANZA]);
});

test("คนไม่มีรูปทั้งคู่ไม่ถูกจับเป็นคนเดียวกัน และไม่มีลิงก์ไม่เรียกโหลด", async () => {
  const none = act({ name: "Kawa Yuki" });
  expect(photoUrlsInBook(none, book({ FANZA: [act({ kanji: "山花" }), hana] }))).toEqual([]);
  await keepCastPhotos({ actresses: [none] } as JavMeta, null);
  expect(api.actressPhotoFetch).not.toHaveBeenCalled();
});

test("โหลดพังคนเดียว คนอื่นยังโหลดต่อ และนับลิงก์ที่พัง", async () => {
  api.actressPhotoFetch.mockRejectedValueOnce(new Error("เน็ตหลุด")).mockResolvedValueOnce({ all: [], failed: ["x"] });
  const m = { actresses: [hana, act({ name: "Kawa Yuki", thumb: OTHER })] } as JavMeta;
  expect(await keepCastPhotos(m, null)).toBe(2);
  expect(api.actressPhotoFetch).toHaveBeenCalledTimes(2);
});

test("เลือกรูปให้เฉพาะคนที่ยังไม่มี รูปที่ผู้ใช้เลือกไม่เปลี่ยน", async () => {
  api.actressPhotoList.mockResolvedValue(["ใหม่.jpg"]);
  const mine = { "Yama Hana": "ของฉัน.jpg" };
  expect(await pickCastPhotos([hana], mine)).toBeNull();
  expect(await pickCastPhotos([hana, act({ name: "Kawa Yuki" })], mine)).toEqual({
    "Yama Hana": "ของฉัน.jpg",
    "Kawa Yuki": "ใหม่.jpg",
  });
});
