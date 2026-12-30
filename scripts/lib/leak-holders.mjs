// ใครถือชิ้นส่วนหน้าจอที่หลุดจากจอแล้วไว้ในแรม ใช้ตอนตัวตรวจรั่วตก (BUGS ข้อ 1425)
// ถ่ายภาพแรมทั้งหน้าจอ ไล่จากรากลงมาหาชิ้นที่หลุดแล้ว รวมทางเดินที่เหมือนกัน เรียงจากที่ถือไว้มากสุด
import { sleep } from "./cdp-client/socket.mjs";

/** คืนข้อความทางเดินจากโค้ดถึงชิ้นที่ค้าง ไม่เกิน top ทาง */
export async function holders(c, top = 6) {
  const parts = [];
  c.on("HeapProfiler.addHeapSnapshotChunk", (p) => parts.push(p.chunk ?? p.params?.chunk));
  await c.send("HeapProfiler.collectGarbage");
  await c.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false });
  await sleep(1500);
  const { snapshot, nodes, edges, strings } = JSON.parse(parts.join("")),
    { node_fields: nf, edge_fields: ef, edge_types } = snapshot.meta,
    N = nf.length,
    E = ef.length,
    [iName, iCount, iGone] = ["name", "edge_count", "detachedness"].map((x) => nf.indexOf(x)),
    total = nodes.length / N,
    first = new Uint32Array(total + 1);
  for (let i = 0; i < total; i++) first[i + 1] = first[i] + nodes[i * N + iCount];
  const name = (i) => strings[nodes[i * N + iName]].slice(0, 60),
    kind = (e) => edge_types[0][edges[e * E]],
    label = (e) => (/element|hidden/.test(kind(e)) ? "[]" : strings[edges[e * E + 1]]);
  const from = new Int32Array(total).fill(-1),
    via = new Int32Array(total),
    queue = [0];
  from[0] = 0;
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h];
    for (let e = first[i]; e < first[i + 1]; e++) {
      const to = edges[e * E + 2] / N;
      if (kind(e) === "weak" || from[to] >= 0) continue;
      from[to] = i;
      via[to] = e;
      queue.push(to);
    }
  }
  const gone = (i) => nodes[i * N + iGone] === 2;
  /** นับทุกชิ้นที่หลุดเข้ากับทางเดินของชิ้นแรกที่หลุดในทางนั้น */
  const roads = new Map();
  for (const i of queue) {
    if (!gone(i)) continue;
    let door = i;
    for (let x = i; x; x = from[x]) if (gone(x)) door = x;
    const road = [name(door)];
    for (let x = door; x && road.length < 9; x = from[x]) road.unshift(`${name(from[x])}.${label(via[x])}`);
    // เลขลำดับในรายการต่างกันทุกชิ้น ตัดออก ทางเดียวกันจะได้รวมเป็นบรรทัดเดียว
    const key = road.join(" → ").replace(/\.\d+(?= →)/g, ".[]");
    roads.set(key, (roads.get(key) ?? 0) + 1);
  }
  return [...roads]
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map(([road, n]) => `${n} ชิ้น ${road}`);
}
