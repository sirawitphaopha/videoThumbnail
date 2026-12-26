/* ส่งหนังจากชั้นเข้าคิว AI ในหน้าติดแท็ก (BUGS ข้อ 1231 · แผนใหญ่ข้อ 1.82) · ใส่คิวอย่างเดียว ผู้ใช้กดเริ่มเองในแท็บคิว */
import type { useToast } from "../../components/Toasts";
import type { Movie } from "../../lib/api";
import { hintSetNow } from "../../lib/tagging/hintPrefs";
import { hintQueue } from "../../lib/tagging/hintStore";
import { setText } from "../../lib/tagging/hintText";

type Say = { toast: ReturnType<typeof useToast>; fail: (title: string) => (e: unknown) => void };
export async function sendHints(movies: readonly Movie[], { toast, fail }: Say) {
  const films = movies.filter((m) => !m.missing).map(({ path, id }) => ({ path, movie: id })),
    set = hintSetNow();
  if (!films.length)
    return toast({ kind: "warn", title: "หาไฟล์หนังไม่เจอ ให้ AI ดูไม่ได้", detail: "ต่อไดรฟ์ที่เก็บหนังแล้วลองใหม่" });
  try {
    const { running } = await hintQueue.add(films, set);
    toast({
      kind: "ok",
      title: films.length > 1 ? `ใส่คิว AI แล้ว ${films.length} เรื่อง` : "ใส่คิว AI แล้ว",
      detail: `${setText(set)} ${running ? "คิวกำลังเดินอยู่" : "กดเริ่มได้ในหน้าติดแท็ก แท็บคิว AI"}`,
    });
  } catch (e) {
    fail("ใส่คิว AI ไม่ได้")(e);
  }
}
