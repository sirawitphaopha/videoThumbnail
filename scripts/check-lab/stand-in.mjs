// หน้าตัวแทนอย่างง่ายของห้องลองค่า หน้าเทียบ และชั้นไฟล์ที่แปลง ไว้พิสูจน์ว่า check-lab.mjs เขียวกับของถูก ก่อนหน้าจอจริงเสร็จ (แผน encode ชั้น 4.2)
// มีเฉพาะของที่ตัวตรวจกด คุยกับ Rust จำลองตัวเดียวกับหน้าจริง · 🔴 ผ่านกับตัวแทนแปลว่าตัวตรวจถูก ไม่ได้แปลว่าหน้าจอของโปรแกรมถูก
import { createServer } from "node:http";
import { FIELDS } from "../check-encode/adv-data.mjs";
import { KIND } from "./names.mjs";
import { standInCompare } from "./stand-in-compare.mjs";
import { standInEncode } from "./stand-in-encode.mjs";
import { standInLab } from "./stand-in-lab.mjs";
import { standIn } from "./stand-in-page.mjs";
import { standInRoom } from "./stand-in-room.mjs";

/** ค่าของ x265 ที่ฉากใช้ ตัวเลข ตัวเลือก ค่ากลาง และค่าที่ใช้ไม่ได้ */
const SHOWN = ["crf", "aq-mode", "bframes", "me", "qpfile"];
const fields = FIELDS.x265.fields.filter((f) => SHOWN.includes(f.name));

const STYLE = `
* { box-sizing: border-box; } body { margin: 0; font: 14px/1.6 "Leelawadee UI", sans-serif; color: #222; background: #fff; }
body.night { color: #eee; background: #1c1c22; } .night .dlg { background: #26262e; }
[data-navlist] { display: flex; gap: 8px; padding: 8px; } main { padding: 0 16px 16px; }
button, input { font: inherit; color: inherit; background: transparent; border: 1px solid #999; border-radius: 6px; padding: 2px 8px; }
button { display: inline-flex; gap: 6px; align-items: center; white-space: nowrap; } button[aria-disabled=true] { opacity: .5; } button[aria-pressed=true] { outline: 2px solid #b0357a; }
input { width: 90px; } svg { flex: none; } .line { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; margin: 4px 0; min-width: 0; }
.dlg { position: fixed; inset: 24px; overflow: auto; padding: 12px; background: #fff; border: 1px solid #888; border-radius: 8px; }
[data-lab-row] { display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: center; padding: 6px 0; border-top: 1px solid #8884; }
[data-lab-row] > b { width: 270px; } [data-lab-size] { width: 110px; } [data-lab-time] { width: 130px; }
[data-lab-row] img { width: 128px; height: 72px; display: block; } [data-lab-shot] { padding: 0; } .wait { opacity: .5; }
[data-adv-cmd] { font: 12px/1.5 Consolas, monospace; overflow-wrap: anywhere; } [data-cmp-img] { width: 480px; height: 270px; display: block; } [data-es-card] { min-height: 48px; }`;

const BRIDGE = `
const heard = new Set();
let settings = { folders: [], tone: "pink" };
window.__hear = (f) => heard.add(f);
window.__emit = (name, payload) => heard.forEach((f) => f(name, payload));
window.__TAURI_INTERNALS__ = {
  invoke: async (cmd, a) => {
    if (cmd === "get_settings") return { settings: structuredClone(settings) };
    if (cmd === "set_settings") return structuredClone(Object.assign(settings, a.patch));
    if (cmd === "get_library") return { movies: [] };
    return null;
  },
};`;

/** หน้าเดียวกับ openMirror คืนที่อยู่กับตัวปิด */
export async function openStandIn() {
  const parts = [standInEncode, standInLab, standInRoom, standInCompare].map(String).join(",\n"),
    page = `<!doctype html><html lang="th"><meta charset="utf-8"><title>หน้าตัวแทน</title><style>${STYLE}</style><body><script>${BRIDGE}</script><script type="module">(${standIn})(${JSON.stringify({ fields, KIND })}, [${parts}]);</script></body></html>`;
  const server = createServer((_req, res) =>
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page),
  );
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return {
    url: `http://localhost:${server.address().port}/`,
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}
