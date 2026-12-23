/* เอาค่าของไฟล์ที่แปลงแล้วกลับมาใช้ (BUGS ข้อ 1105) · เลือกค่านี้ให้ทั้งคิวแบบเดียวกับเลือกชุดในหน้า encode หรือแปลงเรื่องเดิมใหม่ */
import { vencQueueApi, type EncodedItem, type EncodedMore } from "../../../lib/api";
import type { Chosen } from "../../../lib/encode/presets";
import { flushEdits } from "../../../lib/encode/queue";
import { baseNow, setBase } from "../../../lib/encode/shared";
import { targetOf } from "../useTarget";

const chosenOf = ({ spec, item }: EncodedMore): Chosen => ({
  spec,
  preset: item.preset,
  presetName: item.presetName,
});

/** ตั้งเป็นค่าของทั้งคิว คืนจำนวนเรื่องที่รออยู่แล้วเปลี่ยนตาม · เรื่องที่ตั้งเองไว้ต่างหากไม่โดนทับ */
export async function takeForQueue(more: EncodedMore): Promise<number> {
  await flushEdits();
  const chosen = chosenOf(more),
    queue = await vencQueueApi.get(),
    { items, chosen: was } = targetOf(queue?.items ?? [], [], baseNow()),
    // ชุดจำกัดขนาดเก็บเสียงแทร็กเดียว ย้ายมาค่าอื่นต้องคืนทุกแทร็ก (เหตุผลเดียวกับ write ใน useTarget.ts)
    allTracks = was.spec.video?.rate.mode === "size" && chosen.spec.video.rate.mode !== "size";
  if (items.length)
    await vencQueueApi.set({ ids: items.map((x) => x.id), ...chosen, ...(allTracks ? { tracks: [] } : {}) });
  setBase(chosen);
  return items.length;
}

/** ใส่ต้นฉบับกลับเข้าคิวด้วยค่าเดิม รวมช่วงที่ตัด แทร็ก กรอบภาพ ซับที่ฝัง และช่วงคุณภาพของเรื่องนั้น · คืน false เมื่อเรื่องนี้รออยู่ในคิวแล้ว */
export async function encodeAgain(it: EncodedItem, more: EncodedMore): Promise<boolean> {
  await flushEdits();
  const { tracks, crop, burn, zones, cut } = more,
    file = { path: it.src, movie: it.movie ?? undefined, title: it.title, adult: it.adult, cut: cut ?? undefined },
    ids = await vencQueueApi.add({ files: [file], ...chosenOf(more) });
  if (!ids?.length) return false;
  await vencQueueApi.set({ ids, tracks, crop, burn, zones });
  return true;
}
