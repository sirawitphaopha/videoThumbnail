/* คำสั่งของภาพหนัง ตัวเล่น mpv และเสียงของหน้าแก้ซับ (vidApi audApi) กับชนิดข้อมูล (แยกจาก subs.ts BUGS ข้อ 729.2) */
import { call } from "./core";
import type { SubDoc } from "./subdoc";

/** ตารางเฟรมของหนัง (vidframes.rs) · times เวลาเริ่มของทุกเฟรม ms เฟรม 0 อยู่ที่ 0 · keys เลขเฟรม keyframe
    base เวลาเฟรมแรกในไฟล์ ms · start start_time ของไฟล์ วินาที · fps อัตราเฉลี่ยแบบ Aegisub · rate อัตราที่ไฟล์บอก เช่น 24000/1001 */
export type VidTable = {
  key: string;
  times: number[];
  keys: number[];
  base: number;
  start: number;
  w: number;
  h: number;
  sar: string;
  dar: string;
  codec: string;
  rate: string;
  fps: number;
  duration: number;
  partial: boolean;
};
export type MpvRect = {
  x: number;
  y: number;
  w: number;
  h: number;
  show: boolean;
  zoom: number;
  panX: number;
  panY: number;
};
/** แทร็กของหนังที่หน้าดูหนังเปิด · id เลขของ mpv · image ซับภาพ (PGS VobSub) */
/** หนังที่เปิดแล้ว · lost ชื่อไฟล์ซับที่จับคู่ไว้แต่ใส่ไม่ได้ (BUGS ข้อ 1534) */
export type WatchOpened = { tracks: WatchTrack[]; lost: string[] };
export type WatchTrack = {
  id: number;
  kind: "audio" | "sub";
  title: string;
  lang: string;
  codec: string;
  external: boolean;
  /** นามสกุลไฟล์ข้างนอก (BUGS ข้อ 274) */ ext?: string;
  selected: boolean;
  image: boolean;
  channels?: number;
  samplerate?: number;
  bitrate?: number;
  default?: boolean;
  forced?: boolean;
};
export type WatchOpenReq = {
  movie: string;
  t0: number;
  subs: string[];
  aid: number | null;
  sid: number | null;
  x: number;
  y: number;
  w: number;
  h: number;
  volume: number;
  play: boolean;
  /** ค่าตั้งการเล่นวิดีโอ (BUGS ข้อ 256.1 lib/watchPrefs.ts) */
  prefs?: {
    alang: string;
    slang: string;
    subOff: boolean;
    hwdec: boolean;
    hdrPass: boolean;
    subScale: number;
    fill: boolean;
  };
};
export type MpvPlayReq = Omit<MpvRect, "show"> & {
  movie: string;
  t0: number;
  audioFf: number | null;
  audioFile: string | null;
  sub: string | null;
  subDelay: number;
  volume: number;
};
/** คำสั่งปิดไฟล์ใน mpv ตัวล่าสุด คำสั่งเปิดหนังรอให้เสร็จก่อน ไม่งั้นคำสั่งปิดที่ส่งไว้ไปถึง mpv หลังคำสั่งเปิดแล้วปิดไฟล์ที่กำลังเปิดทิ้ง
 * (BUGS ข้อ 175.99 โหมดพัฒนาถอดหน้าดูหนังแล้วใส่ใหม่ ขึ้นว่า mpv เปิดไฟล์หนังไม่สำเร็จ) */
let stopping: Promise<unknown> = Promise.resolve();

export const vidApi = {
  /** อ่านครั้งเดียวต่อไฟล์ เก็บไว้ในเครื่อง · ระหว่างอ่านส่ง vid-table-progress · หยุดแล้วตอบ "stopped" */
  table: (movie: string) => call<VidTable>("vid_table", { movie }),
  tableStop: () => call<void>("vid_table_stop"),
  /** ภาพต่อกัน count เฟรมตั้งแต่เวลา ss (คิดจาก seekOf ใน vidFrames.ts) สูง h จุด */
  frames: (movie: string, ss: number, count: number, h: number) =>
    call<string[]>("vid_frames", { movie, ss, count, h }),
  /** หาจุดเปลี่ยนฉาก ถอดภาพทั้งเรื่อง · ระหว่างหาส่ง vid-scenes-progress · คืนเลขเฟรมแรกของแต่ละฉาก */
  scenes: (movie: string, threshold?: number) => call<number[]>("vid_scenes", { movie, threshold: threshold ?? null }),
  scenesStop: () => call<void>("vid_scenes_stop"),
  /** เล่นภาพต่อเนื่องจากเวลา ss (คิดแบบ seekOf) สูง h จุด · onFrame ได้ไบต์ JPEG ทีละเฟรมตามลำดับ · จบเรื่องหรือหยุดแล้ว promise จบ (vidplay.rs) */
  play: async (movie: string, ss: number, h: number, onFrame: (b: ArrayBuffer) => void) => {
    const { Channel } = await import("@tauri-apps/api/core");
    const ch = new Channel<ArrayBuffer>();
    ch.onmessage = onFrame;
    return call<void>("vid_play", { movie, ss, h, out: ch });
  },
  playStop: () => call<void>("vid_play_stop"),
  /** ตัวเล่น mpv (mpvplay.rs) เวลาเป็นวินาทีแบบ ffmpeg -ss · ตำแหน่งกรอบเป็นจุดจริงของจอ */
  mpvPlay: (a: MpvPlayReq) => call<void>("mpv_play", { req: a }),
  /** เจาะช่องในหน้าต่างภาพของ mpv ตรงของที่ทับ [x, y, กว้าง, สูง] จุดจริงของจอ เทียบมุมซ้ายบนของภาพ (BUGS ข้อ 175.67) */
  mpvHoles: (holes: [number, number, number, number, number][]) => call<void>("mpv_holes", { holes }),
  /** ภาพตัวอย่างบนแถบเวลา ลอยเหนือภาพหนัง · x y กว้าง สูง เป็น i32 แล้วตามด้วย RGBA (mpvplay/peekwin.rs) */
  mpvPeek: (pic: Uint8Array) => call<void>("mpv_peek", pic),
  mpvPeekHide: () => call<void>("mpv_peek_hide"),
  /** seeking คือยังวางภาพของเวลาที่สั่งล่าสุดไม่เสร็จ */
  mpvState: () =>
    call<{ t: number | null; eof: boolean; paused: boolean; drop?: number; seeking?: boolean }>("mpv_state"),
  mpvRect: (r: MpvRect) => call<void>("mpv_rect", { req: r }),
  mpvSub: (sub: string | null, subDelay: number) => call<void>("mpv_sub", { sub, subDelay }),
  mpvVolume: (volume: number) => call<void>("mpv_volume", { volume }),
  mpvStop: (unload: boolean) => {
    const p = call<number | null>("mpv_stop", { unload });
    stopping = p.catch(() => null);
    return p;
  },
  mpvAvailable: () => call<boolean>("mpv_available"),
  /** ภาพนิ่งของเฟรมที่ mpv แสดงอยู่ (ที่อยู่ไฟล์ในแคชของหน้าเฟรม) ขึ้นแทนตอนมีของทับกรอบ (BUGS ข้อ 134 ข้อ ②) */
  mpvStill: () => call<string>("mpv_still"),
  /** หน้าดูหนัง (BUGS ข้อ 170 ขั้น 2 · mpvwatch.rs) */
  watchOpen: async (a: WatchOpenReq) => {
    await stopping;
    return call<WatchOpened>("mpv_watch_open", { req: a });
  },
  watchTracks: () => call<WatchTrack[]>("mpv_watch_tracks"),
  watchTrack: (kind: "audio" | "sub", id: number) => call<void>("mpv_watch_track", { kind, id }),
  /** เปิดไฟล์ซับจากเครื่องใส่หนังที่เล่นอยู่ เลือกแทร็กนั้นเลย ได้รายการแทร็กใหม่ (BUGS ข้อ 269) */
  watchSubAdd: (path: string) => call<WatchTrack[]>("mpv_watch_sub_add", { path }),
  watchPause: (paused: boolean) => call<void>("mpv_watch_pause", { paused }),
  watchSeek: (t: number, exact: boolean) => call<void>("mpv_watch_seek", { t, exact }),
  watchStep: (dir: 1 | -1) => call<void>("mpv_watch_step", { dir }),
  /** ความเร็วการเล่น (BUGS ข้อ 177.8) */
  watchSpeed: (speed: number) => call<void>("mpv_watch_speed", { speed }),
  keysLoad: (path: string) => call<number[]>("vid_keys_load", { path }),
  keysSave: (path: string, keys: number[]) => call<string>("vid_keys_save", { path, keys }),
  /** ค่า YCbCr Matrix จากชนิดสีของหนัง แบบ Aegisub (TV.709 TV.601 PC.709 PC.601 หรือ None) · หน้าต่างคุณสมบัติสคริปต์ */
  colorspace: (movie: string) => call<string>("vid_colorspace", { movie }),
  /** ภาพเฉพาะซับพื้นโปร่งใสที่วางทับภาพนิ่ง วาดด้วย libass (subshot.rs) · t เวลาของซับ ms · w h ขนาดที่วาด · ow oh ขนาดจริงของภาพหนัง */
  subOverlay: (doc: SubDoc, t: number, w: number, h: number, ow: number, oh: number, movie: string | null) =>
    call<string>("sub_overlay", { req: { doc, t, w, h, ow, oh, movie } }),
  /** บันทึกภาพ PNG ข้างหนัง หรือคัดลอกภาพ แบบมีซับ ไม่มีซับ เฉพาะซับ (เมนูคลิกขวาบนภาพ แบบ Aegisub) · bg ภาพวิดีโอจำลองขนาดเต็ม */
  snapshot: (req: SnapReq, doc: SubDoc | null, bg: string | null) =>
    call<{ path: string | null; w: number; h: number; bytes: number }>("vid_snapshot", { req, doc, bg }),
};
export type SnapReq = {
  movie: string | null;
  ss: number;
  t: number;
  w: number;
  h: number;
  ow: number;
  oh: number;
  mode: "subs" | "raw" | "only";
  frame: number;
  dest: "save" | "copy";
  dir: string | null;
  dry?: boolean;
};

/** เสียงของหน้าแก้ซับ (subaudio.rs) · pcm ได้ไบต์ s16le สองช่อง 48 kHz ตรง ๆ ไม่ผ่านข้อความ */
/** map ตัวเลือกแทร็กแบบ ffmpeg · 0:2 คือแทร็กที่ 2 ของทั้งไฟล์ (เสียงในหนัง) · 0:a:0 คือแทร็กเสียงแรก (ไฟล์เสียงแยก) */
export const audApi = {
  /** zero เวลาเฟรมแรกของภาพในไฟล์ วินาที · เสียงในหนังเลื่อนให้เวลา 0 ตรงเฟรมแรกของภาพ (BUGS ข้อ 115) · null นับจากต้นไฟล์ */
  pcm: (path: string, map: string, t0: number, dur: number, zero: number | null = null) =>
    call<ArrayBuffer>("sub_pcm", { path, map, t0, dur, zero }),
  /** คลื่นเสียงช่วง t0 ถึง t1 วินาที ได้ cols คอลัมน์พอดี ค่า 0 ถึง 1 */
  peaks: (path: string, map: string, t0: number, t1: number, cols: number, zero: number | null = null) =>
    call<number[]>("sub_peaks", { path, map, t0, t1, cols, zero }),
  /** บันทึกเสียงช่วงเป็น WAV · ไฟล์ปลายทางที่มีอยู่แล้วลงถังขยะ */
  save: (path: string, map: string, t0: number, t1: number, target: string, zero: number | null = null) =>
    call<string>("sub_audio_save", { path, map, t0, t1, target, zero }),
};
