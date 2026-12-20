import { describe, expect, it } from "vitest";
import { playerNames } from "./playerNames";

const p = (path: string, name: string) => ({ path, name });
const labels = (l: { path: string; name: string }[]) => playerNames(l).map((x) => x.label);

describe("ชื่อโปรแกรมเล่นในเมนู", () => {
  it("ชื่อไม่ซ้ำ ไม่เติมอะไร", () => {
    expect(labels([p("C:\\a\\mpc-hc64.exe", "MPC-HC"), p("C:\\b\\vlc.exe", "VLC")])).toEqual(["MPC-HC", "VLC"]);
  });
  it("64 บิตกับ 32 บิต แยกกันออก", () => {
    expect(labels([p("C:\\a\\mpc-hc64.exe", "MPC-HC"), p("C:\\b\\mpc-hc.exe", "MPC-HC")])).toEqual([
      "MPC-HC 64 บิต",
      "MPC-HC 32 บิต",
    ]);
  });
  it("ไฟล์ชื่อเดียวกันคนละโฟลเดอร์ เติมชื่อโฟลเดอร์", () => {
    expect(labels([p("C:\\ใหม่\\mpc-hc64.exe", "MPC-HC"), p("D:\\เก่า\\mpc-hc64.exe", "MPC-HC")])).toEqual([
      "MPC-HC 64 บิต ใหม่",
      "MPC-HC 64 บิต เก่า",
    ]);
  });
  it("รหัสของแถวมาจากที่อยู่โปรแกรม ไม่ซ้ำ", () => {
    const ids = playerNames([p("C:\\a\\x.exe", "X"), p("D:\\a\\x.exe", "X")]).map((x) => x.id);
    expect(new Set(ids).size).toBe(2);
  });
});
