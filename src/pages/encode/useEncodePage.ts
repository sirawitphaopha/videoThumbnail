/* ค่าทั้งหมดของหน้า encode รวมไว้ก้อนเดียวส่งให้ส่วนของหน้า (BUGS ข้อ 1069)
   คิวกับสภาพของเรื่องมาจาก Rust (lib/encode/queue.ts) หน้านี้จำแค่ของที่เลือกอยู่กับหน้าต่างที่เปิด */
import { useEffect, useMemo, useRef, useState } from "react";
import { ENCODE_SET_DEFAULT, type EncodeItem, type EncodeSet, type EncodeSpec, type MyPreset } from "../../lib/api";
import { useChecks } from "../../lib/encode/checks";
import { useDynamics } from "../../lib/encode/dynamic";
import { useFreshExes } from "../../lib/encode/exes";
import { hideResume, setEditFail, useEncodeQueue } from "../../lib/encode/queue";
import { useSegmentPlans } from "../../lib/encode/segments";
import { driveOf, encodeDrives, encodeTable, myPresets } from "../../lib/encode/shared";
import type { EncodeReq } from "../../lib/encodeBus";
import { usePageActive } from "../../lib/pageActive";
import { useSettings } from "../../lib/settings";
import { startBlock } from "./startBlock";
import { discApi } from "../../lib/api/disc";
import { useEncodeActs } from "./useEncodeActs";
import { useFileDrop } from "./useFileDrop";
import { useRowSelect } from "./useRowSelect";
import { useTarget } from "./useTarget";

/** แปลงเสียงแทร็กไหน stream ว่างคือกฎของทุกแทร็ก */
export type SoundAsk = { stream: number | null; convert: EncodeSpec | null; pair: boolean };
export type Dlg =
  /** start ค้างคำสั่งเริ่มไว้ เลือกโฟลเดอร์เสร็จแล้วเริ่มต่อ */
  | { kind: "dir"; start?: { ids?: string[] } }
  | { kind: "trash"; item: EncodeItem }
  /** ลบท่อนที่เก็บไว้ทำต่อ */
  | { kind: "segdrop"; item: EncodeItem }
  | { kind: "save" }
  | { kind: "del"; preset: MyPreset }
  | { kind: "shutdown" }
  | { kind: "sound"; ask: SoundAsk }
  | { kind: "picture" }
  /** ตั้งค่าละเอียด · preset คือแก้ชุดของฉัน ไม่ใช่ค่าของคิว */
  | { kind: "adv"; preset?: MyPreset }
  /** ห้องลองค่าจากหัวข้อคุณภาพ bind คือช่องที่ลอง */
  | { kind: "lab"; bind: string }
  /** เปิดหนังจากแผ่น path คือแผ่นที่ลากมาหรือเลือกโฟลเดอร์แล้วเจอว่าเป็นแผ่น */
  | { kind: "disc"; path?: string }
  /** หาเรื่องที่แปลงแล้วคุ้มในคลัง */
  | { kind: "worth" }
  /** คิวอัตโนมัติ เฝ้าโฟลเดอร์ คำสั่งเมื่อเสร็จ ชื่อไฟล์ บรรทัดคำสั่ง */
  | { kind: "auto" };

const NO_ITEMS: EncodeItem[] = [];
const NO_MINE: MyPreset[] = [];

export function useEncodePage({ req, onConsumed }: { req: EncodeReq | null; onConsumed: () => void }) {
  const { queue, failed, resume } = useEncodeQueue();
  const { settings, update } = useSettings();
  const set: EncodeSet = settings?.encode ?? ENCODE_SET_DEFAULT;
  const saveSet = (patch: Partial<EncodeSet>) => update({ encode: { ...set, ...patch } });
  useFreshExes(usePageActive());

  const items = queue?.items ?? NO_ITEMS;
  const table = encodeTable.use().data;
  const mine = myPresets.use().data ?? NO_MINE;
  const drives = encodeDrives.use();
  const select = useRowSelect(items);
  const tools = useTarget(items, select.picked, mine);
  const acts = useEncodeActs({ dir: set.dir, forNew: tools.forNew });
  const [dlg, setDlg] = useState<Dlg | null>(null);

  const waiting = useMemo(() => items.filter((x) => x.state === "wait" && !x.bad), [items]);
  const asked = [...new Set([...tools.target.items, ...waiting])],
    checks = useChecks(asked),
    segments = useSegmentPlans(asked, set.jobs),
    dynamic = useDynamics(asked);
  const broken = queue?.broken ?? null;
  const block = startBlock({ items, waiting, checks, broken, loaded: !!queue });

  // แก้ค่าไม่สำเร็จ แถบแดงขึ้นที่หน้านี้
  const bad = useRef(acts.bad);
  useEffect(() => {
    bad.current = acts.bad;
  });
  useEffect(() => setEditFail((e) => bad.current(e, "แก้ค่าไม่สำเร็จ ค่าเดิมยังอยู่")), []);

  // ค่าที่ตั้งหรือคิวเปลี่ยนแล้ว เหตุที่ Rust ไม่ให้เริ่มรอบก่อนอาจไม่จริงแล้ว
  const { clearRefused } = acts;
  useEffect(() => clearRefused(), [items, set.dir]); // eslint-disable-line react-hooks/exhaustive-deps
  // เรื่องหนึ่งเสร็จหรือเปลี่ยนโฟลเดอร์ ที่ว่างเปลี่ยน
  const doneCount = items.filter((x) => x.state === "done").length;
  useEffect(() => void encodeDrives.refresh(), [doneCount, set.dir]);

  // ไฟล์ที่หน้าอื่นส่งมา รอให้คิวกับชุดของฉันมาก่อน ไม่งั้นได้ค่าผิดชุด
  const taken = useRef<EncodeReq | null>(null);
  const ready = !!queue;
  useEffect(() => {
    if (!req || !ready || taken.current === req) return;
    taken.current = req;
    void acts.add(req.files);
    onConsumed();
  }, [req, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async (ids?: string[]) => {
    if (!set.dir) setDlg({ kind: "dir", start: { ids } });
    else await acts.start(ids);
  };
  /** ไฟล์กับโฟลเดอร์จากผู้ใช้ · เป็นแผ่นต้องเลือกเรื่องก่อน เอาทุกไฟล์ในแผ่นเข้าคิวแล้วได้เมนูกับโลโก้เป็นร้อย */
  const bring = async (paths: string[]) => {
    const discs = paths.length ? await discApi.find(paths).catch(() => []) : [],
      films = paths.filter((p) => !discs.includes(p));
    if (films.length) await acts.add(films.map((path) => ({ path })));
    if (discs[0]) setDlg({ kind: "disc", path: discs[0] });
  };
  const over = useFileDrop((paths) => {
    if (!broken) void bring(paths);
  });

  return {
    view: failed ? "failed" : !queue ? "loading" : broken ? "broken" : items.length ? "list" : "empty",
    queue,
    items,
    failed,
    broken,
    resume,
    hideResume,
    set,
    saveSet,
    table,
    mine,
    drives,
    drive: driveOf(set.dir, drives.data),
    waiting,
    checks,
    segments,
    dynamic,
    block,
    dlg,
    setDlg,
    start,
    bring,
    over,
    acts,
    select,
    ...tools,
  } as const;
}
export type EncodePg = ReturnType<typeof useEncodePage>;
