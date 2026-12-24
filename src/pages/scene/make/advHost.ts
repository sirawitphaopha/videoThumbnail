/* ต่อหน้าต่างตั้งค่าละเอียดของหน้า encode เข้ากับการตัดและรวมฉาก (BUGS ข้อ 1112 1075) · ใช้หน้าต่างเดิมทั้งบาน ไม่เขียนใหม่
   หน้าต่างนั้นคุยกับคิว encode ที่นี่จึงทำเรื่องเดียวในคิวให้มันแก้ แล้วรับค่าที่ได้กลับ */
import type { useToast } from "../../../components/Toasts";
import type { EncodeItem, EncodeJob, EncodeSource } from "../../../lib/api";
import type { AdvHost } from "../../encode/dialogHosts";
import { hostActs } from "./hostActs";
import type { SpecPick } from "./useSpecPick";

type Has = {
  pick: SpecPick;
  job: EncodeJob;
  source: EncodeSource | null;
  title: string;
  /** ฉากเดียวแยกคุณภาพตามช่วงเวลาได้ รวมหลายฉากเวลาไม่ตรงกับไฟล์หนัง */
  one: boolean;
};

export function advHost(
  { pick, job, source, title, one }: Has,
  toast: ReturnType<typeof useToast>,
  close: () => void,
): AdvHost {
  const { chosen, mine, table } = pick;
  const item: EncodeItem = {
    id: "scene",
    job,
    preset: chosen.preset,
    presetName: chosen.presetName,
    title,
    movie: null,
    adult: false,
    state: "wait",
    source,
    bad: null,
    problem: null,
    result: null,
    estimate: null,
    trashed: false,
    added: 0,
    finished: null,
  };
  return {
    target: { kind: one ? "one" : "new", items: [item], chosen, mixed: false, own: [], locked: null },
    items: [item],
    mine,
    table,
    choose: (p) => pick.put({ preset: p.id, presetName: p.name }, p.spec),
    setChosen: pick.put,
    setOwn: (_, { zones }) => {
      if (zones) pick.setZones(zones);
    },
    setDlg: close,
    acts: hostActs(toast),
  };
}
