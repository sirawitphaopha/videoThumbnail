/* หน้าฉาก เมนูย่อยใต้ดูหนัง (แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 2.2 · มอคอัป docs/mockups/scene-page.html) · ยังไม่ขึ้นเมนู */
import "../../styles/scene.css";

/** เปิดหนังเรื่องไหน ฉากไหน จากหน้าอื่น */
export type SceneReq = { path: string; id?: string; scene?: string };

export default function ScenePage({ req }: { req: SceneReq | null; onConsumed: () => void }) {
  return <div className="scenepage" data-scenepage data-scene={req?.scene ?? ""} />;
}
