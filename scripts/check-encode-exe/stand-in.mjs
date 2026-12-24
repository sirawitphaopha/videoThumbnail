// หน้าตัวแทนอย่างง่าย ไว้พิสูจน์ว่า check-encode-exe.mjs เขียวกับของถูก ก่อนหน้าจอจริงเสร็จ (แผน encode ชั้น 3.2)
// มีเฉพาะของที่ตัวตรวจกด คุยกับ Rust จำลองตัวเดียวกับหน้าจริง · 🔴 ผ่านกับตัวแทนแปลว่าตัวตรวจถูก ไม่ได้แปลว่าหน้าจอของโปรแกรมถูก
import { createServer } from "node:http";
import { FIELDS, TABLE } from "../check-encode/adv-data.mjs";
import { KINDS } from "./names.mjs";
import { standInAdv } from "./stand-in-adv.mjs";
import { standInEncode } from "./stand-in-encode.mjs";
import { standIn } from "./stand-in-page.mjs";
import { standInSettings } from "./stand-in-settings.mjs";

const SHOWN = ["bframes", "temporal-layers"];
/** ค่าที่หน้าตัวแทนมีให้ปรับ ช่องที่รอตัวต้นฉบับทุกช่อง กับช่องธรรมดาไว้เทียบ */
const fields = Object.fromEntries(
  TABLE.codecs.map(({ id }) => [
    id,
    (FIELDS[id]?.fields ?? [])
      .filter((f) => f.later || SHOWN.includes(f.name))
      .map(({ name, use, why, later }) => ({ name, use, why, later })),
  ]),
);
const codecs = TABLE.codecs.map(({ id, label }) => ({ id, label }));

const STYLE = `
* { box-sizing: border-box; } body { margin: 0; font: 14px/1.6 "Leelawadee UI", sans-serif; color: #222; background: #fff; }
body.night { color: #eee; background: #1c1c22; } .night .dlg, .night .menu { background: #26262e; }
[data-navlist] { display: flex; gap: 8px; padding: 8px; } main { padding: 0 16px 16px; }
button, input { font: inherit; color: inherit; background: transparent; border: 1px solid #999; border-radius: 6px; padding: 2px 8px; }
button { display: inline-flex; gap: 6px; align-items: center; white-space: nowrap; } button[aria-disabled=true] { opacity: .5; }
svg { flex: none; } .line { display: flex; gap: 8px; align-items: center; margin: 4px 0; min-width: 0; }
[data-ex] { display: grid; grid-template-columns: 210px 200px 1fr auto; gap: 2px 10px; padding: 6px 0; border-top: 1px solid #8884; }
[data-ex-path] { grid-column: 1 / 4; display: flex; min-width: 0; } [data-ex-path] span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
[data-ex-path] b { flex: none; font-weight: 400; } [data-ex-why], [data-ex-adds] { grid-column: 1 / -1; }
.dlg { position: fixed; inset: 24px; overflow: auto; padding: 12px; background: #fff; border: 1px solid #888; border-radius: 8px; }
.adv-row[data-off] [data-adv-name] { opacity: .5; } [data-adv-cmd] { font: 12px/1.5 Consolas, monospace; overflow-wrap: anywhere; }
.menu { position: fixed; z-index: 9; max-height: 300px; overflow: auto; background: #fff; border: 1px solid #888; border-radius: 6px; } .menu [role=option] { padding: 4px 10px; }`;

const BRIDGE = `
const heard = new Set();
let settings = { folders: [], tone: "pink" };
window.__hear = (f) => heard.add(f);
window.__emit = (name, payload) => heard.forEach((f) => f(name, payload));
window.__TAURI_INTERNALS__ = {
  invoke: async (cmd, a) => {
    if (cmd === "get_settings") return { settings: structuredClone(settings) };
    if (cmd === "set_settings") return structuredClone(Object.assign(settings, a.patch));
    if (cmd === "plugin:dialog|open") { const p = window.__pickNext ?? null; window.__pickNext = null; return p; }
    return null;
  },
};`;

/** หน้าเดียวกับ openMirror คืนที่อยู่กับตัวปิด */
export async function openStandIn() {
  const parts = [standInSettings, standInEncode, standInAdv].map(String).join(",\n"),
    data = JSON.stringify({ fields, codecs, KINDS }),
    page = `<!doctype html><html lang="th"><meta charset="utf-8"><title>หน้าตัวแทน</title><style>${STYLE}</style><body><script>${BRIDGE}</script><script type="module">(${standIn})(${data}, [${parts}]);</script></body></html>`;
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
