/* เลือกชุดค่าสำหรับเข้ารหัสฉาก กับปุ่มเปิดหน้าต่างตั้งค่าละเอียด (BUGS ข้อ 1112) · รายการเดียวกับหน้า encode รวมชุดของฉัน */
import { lazy, Suspense, useState } from "react";
import Dropdown from "../../../components/Dropdown";
import { IbTools } from "../../../components/icons";
import { useToast } from "../../../components/Toasts";
import type { EncodeJob, EncodeSource } from "../../../lib/api";
import { originOf, presetOptions } from "../../../lib/encode/presets";
import { groupMark } from "../../encode/marks";
import { advHost } from "./advHost";
import type { SpecPick } from "./useSpecPick";

const AdvDialog = lazy(() => import("../../encode/adv/AdvDialog"));

type Props = {
  pick: SpecPick;
  job: EncodeJob;
  source: EncodeSource | null | undefined;
  title: string;
  /** ฉากเดียว ไม่ใช่รวมหลายฉาก */
  one?: boolean;
  /** ตอนนี้แก้ไม่ได้เพราะอะไร */
  off?: string;
};
export default function SpecField({ pick, job, source, title, one = false, off }: Props) {
  const { chosen, mine, table } = pick,
    [open, setOpen] = useState(false),
    toast = useToast(),
    from = originOf(chosen, mine),
    why = off ?? (table ? undefined : "กำลังเปิดรายการตัวเข้ารหัส");
  return (
    <div className="sm-spec" data-sc-spec={chosen.preset}>
      <Dropdown
        stretch
        search
        portal
        label="ชุดค่า"
        hint="พิมพ์ค้น เช่น anime av1"
        value={chosen.preset}
        options={presetOptions(mine).map((o) => ({ ...o, icon: groupMark(o.group) }))}
        icon={groupMark(from?.group)}
        display={() => (from && chosen.preset ? `${from.group} ${from.name}` : chosen.presetName)}
        disabled={off}
        onChange={pick.choose}
      />
      <button
        type="button"
        className={"btn btn-ghost btn-sm" + (why ? " an-off" : "")}
        aria-disabled={!!why || undefined}
        title={why ?? "ปรับได้ทุกค่าของตัวเข้ารหัส ใช้กับไฟล์นี้ ไม่เปลี่ยนค่าของหน้า encode"}
        onClick={() => !why && setOpen(true)}
        data-sc-adv
      >
        <IbTools size={14} />
        ตั้งค่าละเอียด
      </button>
      {open && (
        <Suspense fallback={null}>
          <AdvDialog
            pg={advHost({ pick, job, source: source ?? null, title, one }, toast, () => setOpen(false))}
            mine={null}
          />
        </Suspense>
      )}
    </div>
  );
}
