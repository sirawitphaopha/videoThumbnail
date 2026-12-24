/* ชุดตั้งต้นกับชุดของฉัน เลือก บันทึก ส่งออก นำเข้า ลบ (BUGS ข้อ 1069 · รายงานข้อ 18.6.4) */
import Dropdown from "../../components/Dropdown";
import { IbSave, IbTick, IbTools, IbTrash, IbUndo, IcInfo, IcLayers, IcPlus } from "../../components/icons";
import { Phr } from "../../components/ui";
import { myPresetApi } from "../../lib/api";
import { allPresets, originOf, presetOptions } from "../../lib/encode/presets";
import { myPresets } from "../../lib/encode/shared";
import { tip } from "../../lib/tips";
import { pickPresetFile, pickPresetSave } from "./pick";
import ExePick from "./exe/ExePick";
import Sec from "./Sec";
import type { EncodePg } from "./useEncodePage";
import { IcUpload } from "../../components/icons/encode";
import { groupMark } from "./marks";

export default function PresetSec({ pg }: { pg: EncodePg }) {
  const { target, mine, choose, setSpec, dlg, setDlg, acts, pullOwn } = pg,
    { chosen, mixed, own } = target,
    { video } = chosen.spec,
    from = mixed ? null : originOf(chosen, mine),
    edited = !mixed && !chosen.preset,
    my = mine.find((p) => p.id === chosen.preset);
  const pick = (id: string) => {
    const p = allPresets(mine).find((x) => x.id === id);
    if (p) choose(p);
  };
  const exportMine = async () => {
    if (!my) return;
    const path = await pickPresetSave(my.name);
    if (!path) return;
    try {
      await myPresetApi.export(my.id, path);
      acts.toast({ kind: "ok", title: "ส่งออกชุดแล้ว", detail: path });
    } catch (e) {
      acts.bad(e, "ส่งออกชุดไม่ได้");
    }
  };
  const importMine = async () => {
    const path = await pickPresetFile();
    if (!path) return;
    try {
      const p = await myPresetApi.import(path);
      await myPresets.refresh();
      if (p) choose(p);
      acts.toast({ kind: "ok", title: `นำเข้าชุด ${p?.name ?? ""} แล้ว` });
    } catch (e) {
      acts.bad(e, "นำเข้าชุดไม่ได้");
    }
  };
  const options = presetOptions(mine).map((o) => ({ ...o, icon: groupMark(o.group) }));
  const notMine = my ? undefined : "ใช้ได้กับชุดของฉันที่เลือกอยู่";
  return (
    <Sec icon={<IcLayers size={15} />} title="ชุดตั้งต้น" tip={tip("encode.preset")}>
      <div data-enc-preset>
        <Dropdown
          stretch
          search
          portal
          label="ชุดตั้งต้น"
          hint="พิมพ์ค้น เช่น anime av1"
          value={mixed ? "" : chosen.preset}
          options={options}
          icon={groupMark(mixed ? undefined : from?.group)}
          display={() =>
            mixed ? "เรื่องที่เลือกตั้งไว้ไม่เหมือนกัน" : from && !edited ? `${from.group} ${from.name}` : chosen.presetName
          }
          onChange={pick}
        />
      </div>
      {mixed ? (
        <p className="enc-note">
          <Phr>เลือกชุดใหม่เพื่อให้ทุกเรื่องใช้ค่าเดียวกัน แล้วจึงปรับคุณภาพพร้อมกันได้</Phr>
        </p>
      ) : (
        from?.note && (
          <p className="enc-note" data-enc-note>
            <Phr>{from.note}</Phr>
          </p>
        )
      )}
      {!mixed && (
        <ExePick
          codec={video.encoder}
          id={video.exe ?? ""}
          onChange={(exe) => setSpec((s) => ({ ...s, video: { ...s.video, exe } }))}
          // หน้าต่างตั้งค่าละเอียดมีช่องเดียวกัน เปิดอยู่แล้วชื่อนี้หมายถึงช่องในหน้าต่าง
          data-adv-exe={dlg?.kind === "adv" ? undefined : ""}
        />
      )}
      <div className="enc-links">
        {edited && from && (
          <button
            type="button"
            className="enc-link"
            onClick={() => choose(from)}
            title={`กลับไปใช้ค่าของ ${from.name}`}
            data-enc-reset
          >
            <IbUndo size={13} />
            คืนค่าของชุด
          </button>
        )}
        {!mixed && !my && (
          <button
            type="button"
            className="enc-link"
            onClick={() => setDlg({ kind: "save" })}
            title="บันทึกค่าที่ตั้งอยู่เป็นชุดของฉัน"
            data-enc-save
          >
            <IcPlus size={13} />
            บันทึกชุด
          </button>
        )}
        {my && (
          <button
            type="button"
            className="enc-link"
            onClick={() => setDlg({ kind: "adv", preset: my })}
            title="แก้ค่าในชุดนี้ แล้วบันทึกทับชุดเดิม"
            data-enc-adv-preset
          >
            <IbTools size={13} />
            แก้ชุด
          </button>
        )}
        <button
          type="button"
          className="enc-link"
          onClick={() => void importMine()}
          title="เปิดไฟล์ชุดค่าที่ส่งออกไว้"
          data-enc-import
        >
          <IbSave size={13} />
          นำเข้า
        </button>
        <button
          type="button"
          className={"enc-link" + (my ? "" : " off")}
          aria-disabled={!my || undefined}
          title={notMine ?? "บันทึกชุดนี้เป็นไฟล์ไว้ใช้เครื่องอื่น"}
          onClick={() => void exportMine()}
          data-enc-export
        >
          <IcUpload size={13} />
          ส่งออก
        </button>
        <button
          type="button"
          className={"enc-link bad" + (my ? "" : " off")}
          aria-disabled={!my || undefined}
          title={notMine ?? "ลบชุดนี้ออกจากชุดของฉัน"}
          onClick={() => {
            if (my) setDlg({ kind: "del", preset: my });
          }}
          data-enc-del
        >
          <IbTrash size={13} />
          ลบ
        </button>
      </div>
      {own.length > 0 && (
        <div className="enc-own" data-enc-own={own.length}>
          <IcInfo size={14} />
          <span>อีก {own.length} เรื่องตั้งค่าของตัวเองไว้ ไม่เปลี่ยนตาม</span>
          <button type="button" className="enc-link" onClick={pullOwn} data-enc-pullown>
            <IbTick size={13} />
            ใช้ค่านี้กับทุกเรื่อง
          </button>
        </div>
      )}
    </Sec>
  );
}
