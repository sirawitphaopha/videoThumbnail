/* ท่าที่เจอบ่อยของนักแสดงแต่ละคน ใช้ในเมนูท่า แดชบอร์ด และหน้านักแสดง (BUGS ข้อ 1232 · แผนใหญ่ข้อ 1.33) */
import { useMemo } from "react";
import { aliasKey } from "../actressAlias";
import { useJavMeta } from "../javMeta";
import { posesByActress, type PoseStats } from "./poseStats";

const NONE = new Map<string, never>();
export function useActressPoses(stats: PoseStats | null) {
  const { map } = useJavMeta();
  return useMemo(
    () =>
      stats
        ? posesByActress(stats, (f) => (f.movie && map[f.movie]?.actresses.map((a) => a.name)) || [], aliasKey)
        : NONE,
    [stats, map],
  );
}
