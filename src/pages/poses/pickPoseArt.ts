/* กล่องเลือกภาพวาดของท่า (BUGS ข้อ 1232) · ชนิดตรงกับที่ filmtag/poses.rs รับ · ตัวตรวจส่งภาพผ่าน window.__pickImage */
import { inApp } from "../../lib/api";

export async function pickPoseArt(): Promise<string | null> {
  const test = (window as unknown as { __pickImage?: string | null }).__pickImage;
  if (import.meta.env.DEV && test !== undefined) return test;
  if (!inApp) return null;
  const { open } = await import("@tauri-apps/plugin-dialog"),
    got = await open({
      multiple: false,
      directory: false,
      title: "เลือกภาพวาดของท่า",
      filters: [{ name: "ภาพ", extensions: ["jpg", "jpeg", "png", "webp", "gif"] }],
    });
  return typeof got === "string" ? got : null;
}
