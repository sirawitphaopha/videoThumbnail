/* บันทึกประวัตินักแสดง ทีละคนกับหลายคนต้องใช้กฎเดียวกัน (BUGS ข้อ 1288.1)
   ช่องที่ไม่ได้ติ๊กคงของเดิมแม้ชื่อโดนเรียงใหม่ (BUGS ข้อ 1289) · รูปดึงไม่ได้ ประวัติยังบันทึก (BUGS ข้อ 841.2) */
import { beforeEach, describe, expect, test, vi } from "vitest";

const api = vi.hoisted(() => ({
  actressProfiles: vi.fn(),
  actressSetOrder: vi.fn(async () => 2),
  actressSetMain: vi.fn(async () => []),
  actressProfileSave: vi.fn(),
  actressPhotoFetch: vi.fn(),
}));
vi.mock("../../lib/api", async (real) => ({ ...(await real<object>()), javApi: api }));

import type { ActressProfile, Settings } from "../../lib/api";
import type { Row } from "./profileBulkRows";
import type { Key } from "./profileFields";
import { saveBulk, saveProfile } from "./profileSave";

const NAME = "Yui Hatano",
  SORTED = "Hatano Yui";
const person = (more: Partial<ActressProfile>) =>
  ({ kanji: "", kana: "", roman: "", nicknames: [], ...more }) as ActressProfile;
const read = person({ birth: "", height: 163, photo: "https://example.test/a.jpg" });
const old = person({ birth: "1988-05-24", height: 160 });
const none = {} as Settings;

/** บันทึกคนเดียวกันผ่านทั้งสองหน้าต่าง */
const ways = {
  ทีละคน: async (on: Key[], sorted: boolean, photoOn: boolean, settings = none) =>
    (await saveProfile({ who: NAME, got: read, on: new Set(on), flipOn: sorted, photoOn }, settings)).cur,
  หลายคน: async (on: Key[], sorted: boolean, photoOn: boolean, settings = none) => {
    const row = { name: NAME, order: sorted ? SORTED : undefined, keys: on, photo: photoOn, profile: read };
    return (await saveBulk([row as Row], settings)).cur;
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  api.actressProfiles.mockResolvedValue({ [NAME]: old });
  api.actressPhotoFetch.mockResolvedValue({ all: ["เก่า.jpg", "ใหม่.jpg"] });
});

describe.each(Object.entries(ways))("%s", (_, save) => {
  test.each([
    ["ชื่อเดิม", false, NAME, NAME],
    ["เรียงชื่อใหม่", true, NAME, SORTED],
    ["เรียงชื่อใหม่ แต่เคยบันทึกใต้ชื่อที่เรียงแล้ว", true, SORTED, SORTED],
  ])("ช่องที่ไม่ได้ติ๊กคงของเดิม %s", async (_name, sorted, savedAs, key) => {
    api.actressProfiles.mockResolvedValue({ [savedAs]: old });
    await save(["height"], sorted, false);
    expect(api.actressProfileSave).toHaveBeenCalledTimes(1);
    expect(api.actressProfileSave).toHaveBeenCalledWith(
      key,
      expect.objectContaining({ birth: "1988-05-24", height: 163 }),
    );
    expect(api.actressPhotoFetch).not.toHaveBeenCalled();
  });

  test("ไม่ติ๊กช่องไหนเลย เก็บรูปอย่างเดียว ไม่เขียนประวัติ", async () => {
    const cur = await save([], false, true);
    expect(api.actressProfileSave).not.toHaveBeenCalled();
    expect(cur.photos).toEqual({ [NAME]: "ใหม่.jpg" });
  });

  test("มีรูปหลักอยู่แล้ว ไม่เปลี่ยน", async () => {
    const mine = { javActressPhotos: { [NAME]: "ที่เลือกเอง.jpg" } } as unknown as Settings;
    expect((await save(["height"], false, true, mine)).photos).toEqual({ [NAME]: "ที่เลือกเอง.jpg" });
  });

  test("รูปดึงไม่ได้ ประวัติยังบันทึก และคนที่ชอบย้ายตามชื่อใหม่", async () => {
    api.actressPhotoFetch.mockRejectedValue(new Error("เน็ตหลุด"));
    const cur = await save(["height"], true, true, { javFavActresses: [NAME] } as unknown as Settings);
    expect(api.actressProfileSave).toHaveBeenCalledTimes(1);
    expect(cur).toEqual({ photos: {}, favs: [SORTED] });
  });
});

test("หลายคน ค่าตั้งของคนก่อนไม่หาย และนับจำนวนตรง", async () => {
  const row = (name: string, more: Partial<Row>) => ({ name, profile: read, ...more }) as Row;
  const got = await saveBulk(
    [row(NAME, { order: SORTED }), row("Aoi", {}), row("Rin", { photo: false }), row("ไม่มีผล", { profile: undefined })],
    { javActressPhotos: { Aoi: "เดิม.jpg" }, javFavActresses: [NAME] } as unknown as Settings,
  );
  expect(got).toEqual({
    cur: { photos: { Aoi: "เดิม.jpg", [SORTED]: "ใหม่.jpg" }, favs: [SORTED] },
    fixed: 1,
    films: 2,
    got: 2,
    setMain: 1,
  });
  // ไม่ได้เลือกช่อง เก็บทุกช่องที่อ่านได้ และไม่ต้องอ่านของเดิม
  expect(api.actressProfiles).not.toHaveBeenCalled();
  expect(api.actressProfileSave.mock.calls).toEqual([
    [SORTED, read],
    ["Aoi", read],
    ["Rin", read],
  ]);
});
