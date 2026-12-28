// AI ฟังเสียงในโปรแกรมจริง ถอดคำพูดสองโมเดลกับแยกชนิดเสียง ตั้งแต่ใส่คิวจนผลลงไฟล์ (BUGS ข้อ 1231)
// ใช้: node scripts/check-tagging-sound-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · ต้องโหลดโมเดลฟังเสียงในโปรแกรมแล้ว
// หนังห้องสีหนึ่งนาทีกว่ากับเสียงอ่านของ Windows สร้างใหม่ทุกครั้ง ไม่เปิดหนังของพี่กัน · ความแม่นวัดแยก (hint/real_tests.rs)
import { FILM } from "./lib/real-film.mjs";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DATA } from "./check-encode-live/guard.mjs";
import { openLive, rescan } from "./check-scene/live.mjs";

const NOTES = join(DATA, "scene-tags", "ai"),
  SET = { look: null, hear: "two", sounds: true },
  SAY = "The quick brown fox jumps over the lazy dog. We are talking to each other in this room today. ";

const run = (tool, args) => {
  const r = spawnSync(tool, args, { encoding: "utf8", windowsHide: true });
  if (r.status !== 0) throw new Error(`${tool} ${r.stderr.trim()}`);
};
/** หนังที่มีคนพูดตลอดเรื่อง */
function talking(file, temp) {
  const wav = join(temp, "พูด.wav");
  const speak = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveFile('${wav}'); $s.Speak('${SAY.repeat(12)}'); $s.Dispose()`;
  run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", speak]);
  // prettier-ignore
  run(join("src-tauri", "tools", "ffmpeg.exe"), ["-v", "error", "-nostdin", "-y", "-i", FILM, "-i", wav, "-map", "0:v:0", "-map", "1:a:0", "-vf", "scale=320:180", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "flac", "-shortest", file]);
}

const L = await openLive("tagging-sound", "test-media/ผลเทส/แท็กฉาก/ภาพ-จริง"),
  { invoke, until, check, TEMP } = L,
  dir = join(TEMP, "หนังผู้ใหญ่"),
  file = join(dir, "TAGT-003 พูดหนึ่งนาที.mkv"),
  notes = () =>
    existsSync(NOTES)
      ? readdirSync(NOTES).filter((f) => readFileSync(join(NOTES, f), "utf8").includes("TAGT-003"))
      : [],
  job = async () => (await invoke("filmhint_queue")).jobs.find((j) => j.path === file);

try {
  const { models } = await invoke("filmhint_models"),
    lacks = ["whisper", "anime", "kotoba", "sounds"].filter((id) => models.find((m) => m.id === id)?.state !== "have"),
    ready = check("มีโมเดลฟังเสียงครบ", !lacks.length, lacks),
    free = check("คิว AI ของพี่กันว่าง", !(await invoke("filmhint_queue")).jobs.length);
  if (ready && free) {
    mkdirSync(dir, { recursive: true });
    talking(file, TEMP);
    const { settings } = await invoke("get_settings");
    await invoke("set_settings", {
      patch: { folders: [...settings.folders, dir], adultFolders: [...(settings.adultFolders ?? []), dir] },
    });
    await rescan(invoke);
    const movie = (await L.movieAt(file))?.id ?? null;
    await invoke("filmhint_add", { films: [{ path: file, movie }], set: SET });
    await invoke("filmhint_run", { on: true });
    const steps = new Set();
    const ended = await until(
      async () => {
        const j = await job();
        if (j?.step) steps.add(j.step);
        return !j || j.state === "done" || j.state === "failed";
      },
      300_000,
      200,
    );
    check("ฟังจนจบเรื่อง ไม่ล้ม", ended && (await job())?.state === "done", await job());
    check("ผ่านทั้งขั้นถอดคำพูดและแยกชนิดเสียง", steps.has("hear") && steps.has("sounds"), [...steps]);
    const { hints } = await invoke("filmhint_open", { path: file, movie });
    check("จำว่าฟังสองโมเดลแล้ว ไม่ได้ดูภาพ", hints?.set.hear === "two" && hints.bare === null, hints?.set);
    check("รู้ว่าเป็นเสียงคนคุยกัน", !!hints?.sounds.some((s) => s.name === "คุยกัน"), hints?.sounds);
    const [note] = notes(),
      raw = note ? JSON.parse(readFileSync(join(NOTES, note), "utf8")).raw : null;
    check(
      "บทพูดลงไฟล์ครบทุกท่อนทั้งสองโมเดล",
      raw?.hear.length === 2 && raw.hear[0].texts.length === raw.hear[1].texts.length,
      raw?.hear,
    );
    check("ถอดได้เป็นคำ ไม่ว่าง", !!raw?.hear.every((h) => h.texts.some((x) => x.length > 3)), raw?.hear);
  }
} catch (e) {
  check("ทำจนจบ", false, e.message);
} finally {
  const left = await job();
  if (left) await invoke("filmhint_drop", { ids: [left.id] });
  for (const f of notes()) rmSync(join(NOTES, f), { force: true });
  check("ไม่เหลือผลของหนังเทส", !notes().length);
  await L.finish();
}
