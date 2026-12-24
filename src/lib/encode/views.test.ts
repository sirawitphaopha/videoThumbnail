import { expect, test } from "vitest";
import { VIEWS, viewName, viewOff } from "./views";

test("ทุกป้ายมีชื่อไม่ซ้ำกัน", () => {
  expect(new Set(VIEWS.map(viewName)).size).toBe(VIEWS.length);
  expect(viewName("")).toBe(viewName("none"));
});
test("กล่องไหนจดอะไรไม่ได้", () => {
  expect(VIEWS.filter((v) => viewOff(v, "mkv"))).toEqual([]);
  expect(VIEWS.filter((v) => viewOff(v, "mp4"))).toEqual(["sbsr", "tabr"]);
  expect(VIEWS.filter((v) => !viewOff(v, "ts"))).toEqual(["none"]);
  expect(viewOff("", "ts")).toBeNull();
});
