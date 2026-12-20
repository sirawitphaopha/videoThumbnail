/* ชื่อโปรแกรมเล่นในเมนู ชื่อซ้ำกันต้องแยกออก (BUGS ข้อ 856 · รายงานตรวจทานข้อ 27)
   เครื่องที่มี MPC-HC ทั้ง 64 บิตกับ 32 บิต เดิมเมนูขึ้นชื่อเดียวกันสองแถว รหัสของแถวก็ซ้ำ */
import type { PlayerInfo } from "./api";

const parts = (path: string) => path.split(/[\\/]/);
const bits = (path: string) => (/64(\.\w+)?$/.test(parts(path).at(-1) ?? "") ? "64 บิต" : "32 บิต");
const twice = (all: string[], x: string) => all.filter((y) => y === x).length > 1;

/** ชื่อไม่ซ้ำคงเดิม · ซ้ำเติมจำนวนบิต · ยังซ้ำอีกเติมชื่อโฟลเดอร์ */
export function playerNames<T extends Pick<PlayerInfo, "path" | "name">>(
  list: T[],
): { player: T; id: string; label: string }[] {
  const names = list.map((p) => p.name);
  const withBits = list.map((p) => (twice(names, p.name) ? `${p.name} ${bits(p.path)}` : p.name));
  return list.map((player, i) => {
    const label = withBits[i] ?? player.name;
    return {
      player,
      id: `with:${player.path}`,
      label: twice(withBits, label) ? `${label} ${parts(player.path).at(-2) ?? ""}`.trim() : label,
    };
  });
}
