/* หน้าต่างผลตรวจของหนึ่งเรื่อง ช่วงที่เสีย ปุ่มเปิดเล่นที่นาทีที่เสีย ดูกราฟเสียง ตรวจละเอียด (แบ่งไฟล์ BUGS ข้อ 1294) */
import { checkApi, type Movie } from "../../lib/api/index";
import { useToast } from "../../components/Toasts";
import { fmtDuration } from "../../lib/format";
import type { Page } from "../../components/Sidebar";
import Dialog from "../../components/Dialog";
import { FixedTime, StatIcon } from "../../components/ui";
import type { GraphReq } from "../graph/GraphPage";
import { IcGraph, IcCheck } from "../../components/icons";
import { dateParts, fmtT, spanTime } from "./checkParts";

export default function ResultDialog(p: {
  m: Movie;
  onClose: () => void;
  onDeep: () => void;
  onGraph: (r: GraphReq) => void;
  onPage: (pg: Page) => void;
  running: boolean;
}) {
  const { m } = p;
  const c = m.check!;
  const toast = useToast();
  const spans = c.spans ?? [];
  const first = spans[0];
  /** จุดเสียที่เป็นเสียง มีปุ่มดูกราฟเสียงช่วงนี้ พาไปหน้ากราฟเสียงซูมที่เวลานั้น (มอคอัปกราฟเสียง) */
  // ช่วงขาดท้ายเขียนว่าภาพเสียงจบที่… มีคำว่าเสียงแต่เสียงไม่ได้เสีย ฝั่ง Rust ส่ง tail มาบอกอยู่แล้ว (AUDIT ข้อ 126)
  const sound = spans.find((sp) => !sp.tail && sp.what.includes("เสียง"));
  const [d, t] = dateParts(c.at);
  const play = async () => {
    try {
      const r = await checkApi.playAt(m.path, first.from);
      if (r.seeked) toast({ kind: "ok", title: `เปิดด้วย ${r.player} ที่ ${fmtT(first.from)}` });
      else if (r.player)
        toast({
          kind: "warn",
          title: `เปิดด้วย ${r.player} แล้ว แต่เปิดตรงนาทีไม่ได้`,
          detail: `เลื่อนไปที่ ${fmtT(first.from)} เอง โปรแกรมที่เปิดตรงนาทีได้คือ VLC MPC-HC PotPlayer และ mpv`,
        });
      else
        toast({
          kind: "warn",
          title: "เปิดด้วยโปรแกรมหลักของ Windows แล้ว แต่เปิดตรงนาทีไม่ได้",
          detail: `เลื่อนไปที่ ${fmtT(first.from)} เอง หรือลง VLC MPC-HC PotPlayer หรือ mpv แล้วกดอีกครั้ง หรือเลือกโปรแกรมเล่นในหน้าตั้งค่า`,
        });
    } catch (e) {
      toast({ kind: "bad", title: "เปิดเล่นไม่ได้", detail: String(e) });
      // โปรแกรมเล่นที่เลือกเองหาไม่เจอ พากลับไปตั้งที่หน้าตั้งค่า (สเปกข้อ 9) · เดิมขึ้นแถบอย่างเดียว ผู้ช่วยตรวจสเปกเจอ
      if (String(e).includes("หาโปรแกรมเล่นหนัง")) {
        p.onClose();
        p.onPage("settings");
      }
    }
  };
  return (
    <Dialog
      open
      onClose={p.onClose}
      kind="menu"
      width={520}
      title={
        <>
          ผลตรวจ {m.name}.{m.ext}
        </>
      }
      actions={
        <>
          {sound && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => p.onGraph({ path: m.path, t: sound.from })}
              data-ckgraph
            >
              <IcGraph size={15} />
              ดูกราฟเสียงช่วงนี้
            </button>
          )}
          {first && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={play} data-ckplay>
              <span>
                เปิดเล่นที่ <FixedTime t={fmtT(first.from)} />
              </span>
            </button>
          )}
          {(c.result === "changed" || c.result === "partial") && (
            <button
              type="button"
              className={"btn btn-sm " + (p.running ? "btn-wait" : "btn-ghost")}
              onClick={() => {
                if (!p.running) p.onDeep();
              }}
              aria-disabled={p.running || undefined}
              title={p.running ? "รอให้ชุดที่กำลังตรวจเสร็จก่อน" : undefined}
            >
              <IcCheck size={15} />
              ตรวจละเอียดเรื่องนี้
            </button>
          )}
          <button type="button" className="btn btn-main btn-sm" onClick={p.onClose}>
            ปิด
          </button>
        </>
      }
    >
      <div className="small">
        {c.mode === "full" ? "ตรวจละเอียด" : "ตรวจแบบเร็ว"} เมื่อ <span className="nw">{d}</span> {t} ความยาว{" "}
        <span className="nw">{fmtDuration(m.duration)}</span>
      </div>
      {spans.length > 0 ? (
        <table className="fmt" data-ckspans>
          <thead>
            <tr>
              <th>ช่วงเวลา</th>
              <th>เสียอะไร</th>
            </tr>
          </thead>
          <tbody>
            {spans.map((sp, i) => (
              <tr key={i}>
                <td>
                  <span className="nw">{spanTime(sp)}</span>
                </td>
                <td>{sp.what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="ckres">
          <StatIcon kind={c.result === "ok" ? "ok" : c.result === "bad" ? "bad" : "warn"} />
          <span>{c.summary}</span>
        </div>
      )}
      {c.result === "bad" && <div className="small">ต้นเหตุที่พบบ่อยคือไฟล์โหลดมาไม่ครบหรือไดรฟ์มีจุดเสีย แนะนำให้โหลดใหม่</div>}
    </Dialog>
  );
}
