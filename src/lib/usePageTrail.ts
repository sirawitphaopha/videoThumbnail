/* จำทางที่กดมา ตรวจไฟล์ กราฟเสียง เสียงและซับ บิตเรต MediaInfo ซับไตเติล กดกลับได้ทีละหน้า (BUGS ข้อ 903)
   หน้าใส่โปสเตอร์ เฟรม ดูหนัง จำหน้าที่มาของตัวเองอยู่แล้ว ไม่ใช้ตัวนี้ */
import { useState } from "react";
import type { Page } from "../components/Sidebar";
import { BACK } from "./backLabel";

const USES: ReadonlySet<Page> = new Set<Page>([
  "check",
  "graph",
  "av",
  "bitrate",
  "mediainfo",
  "miguide",
  "subtitle",
  "encode",
  "encguide",
  "scene",
  "compare",
]);

/** ต่อทางเดิม · ไปหน้าที่เคยผ่านแล้วตัดทางกลับถึงหน้านั้น สลับกราฟกับบิตเรตไปมาแล้วยังกลับคลังได้ */
export function trailTo(trail: Page[], now: Page, to: Page): Page[] {
  const seen = trail.indexOf(to);
  if (seen >= 0) return trail.slice(0, seen);
  return now === to ? trail : [...trail, now];
}

export function usePageTrail(page: Page, setPage: (p: Page) => void) {
  const [trail, setTrail] = useState<Page[]>([]);
  const from = trail.at(-1);
  const label = from && BACK[from];
  return {
    /** ปุ่มในหน้าหนึ่งพาไปอีกหน้า */
    send: (to: Page) => {
      setTrail(trailTo(trail, page, to));
      setPage(to);
    },
    /** เข้าจากเมนูเอง ไม่มีหน้าให้กลับ */
    forget: () => setTrail([]),
    back:
      USES.has(page) && from && label
        ? {
            label,
            run: () => {
              setTrail(trail.slice(0, -1));
              setPage(from);
            },
          }
        : null,
  };
}
