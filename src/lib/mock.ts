/* ข้อมูลจำลอง ใช้เฉพาะตอนเปิดหน้าจอในเบราว์เซอร์เพื่อตรวจหน้าตา ไม่ใช่ตอนเปิดในโปรแกรมจริง
   ข้อมูลทั้งหมดเป็นของสมมติแบบเดียวกับในหน้าตาต้นแบบ */
import type { Settings } from "./api";

const defaults: Settings = {
  folders: ["D:\\หนัง"],
  rescanOnStart: true,
  watchFolders: true,
  checkSourceBefore: true,
  checkOutputAfter: true,
  outputFormat: "mkv",
  originalAfter: "keep",
  originalsFolder: "",
  posterFormat: "jpg",
  jpgQuality: 90,
  shrinkLargePosters: true,
  defaultCheck: "quick",
  quickCheckOnStart: false,
  recheckReminderDays: 30,
  coverSize: "m",
  showNames: true,
  showDots: true,
  showFrames: false,
  graphZoomAll: false,
  graphImg: {
    width: 2560,
    format: "png",
    bits: 8,
    gray: false,
    dpi: 300,
    quality: 92,
    subsampling: "444",
    compress: "default",
    title: true,
    nameGraph: true,
    dirMode: "beside",
    dir: "",
    ask: true,
    transparent: false,
  },
  playerPath: "",
  players: [],
  sidebarCollapsed: false,
  viewMode: "grid",
  sort: "name-asc",
  coverOrient: "tall",
  tone: "quartz",
  linkStore: "beside",
  linkStores: ["beside"],
  linkBoardImages: "list",
  linkBoardMovies: "list",
  hashSaveAsk: true,
  subPlayer: "mpv",
  frameImg: { format: "png", quality: 92, dirMode: "beside", dir: "", cacheDir: "" },
  encode: { dir: "", jobs: 1, priority: "idle" },
  anim: { dir: "" },
  filmTag: { cell: 20, size: "m", art: "video" },
};

let settings: Settings = { ...defaults };

export async function mock<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  switch (cmd) {
    case "get_settings":
      return { settings, loadedFrom: "file", recovered: { folders: 0, adult: null }, resetFields: [] } as T;
    case "set_settings":
      settings = { ...settings, ...(args?.patch as Partial<Settings>) };
      return settings as T;
    case "check_tools":
      return [
        { name: "mkvmerge", ok: true, version: "mkvmerge v103.0 (จำลอง)" },
        { name: "mkvextract", ok: true, version: "mkvextract v103.0 (จำลอง)" },
        { name: "mkvpropedit", ok: true, version: "mkvpropedit v103.0 (จำลอง)" },
        { name: "ffmpeg", ok: true, version: "ffmpeg 9.1 (จำลอง)" },
        { name: "ffprobe", ok: true, version: "ffprobe 9.1 (จำลอง)" },
        { name: "MediaInfo", ok: true, version: "MediaInfo 26.12 (จำลอง)" },
      ] as T;
    case "running_jobs":
      return 0 as T;
    case "force_close":
      return undefined as T;
    case "link_state":
      return { rows: [], imageFolders: [], loose: [], scope: "nocover", waiting: 0 } as T;
    case "link_images":
      return [] as T;
    case "set_rating":
      return undefined as T;
    case "list_players":
      return {
        players: [
          {
            path: "C:\\Program Files (x86)\\K-Lite Codec Pack\\MPC-HC64\\mpc-hc64.exe",
            name: "MPC-HC",
            exists: true,
            added: false,
            isDefault: true,
          },
          {
            path: "C:\\Program Files\\VideoLAN\\VLC\\vlc.exe",
            name: "VLC",
            exists: true,
            added: false,
            isDefault: false,
          },
        ],
        systemDefault: false,
      } as T;
    case "clipboard_text":
      return "" as T;
    case "drive_free":
      return { free: 412e9, drive: "D" } as T;
    case "drive_space":
      return [
        { root: "C:\\", total: 256e9, free: 18e9, folders: [], app: true },
        { root: "D:\\", total: 1e12, free: 412e9, folders: (args?.folders as string[]) ?? [], app: false },
      ] as T;
    case "check_running":
    case "extract_running":
    case "hash_running":
      return false as T;
    default:
      throw new Error(`ข้อมูลจำลองยังไม่มีคำสั่ง ${cmd}`);
  }
}
