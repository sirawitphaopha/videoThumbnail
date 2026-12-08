/* การ์ดขอบคุณ
   แยกจาก SettingsPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 8) เนื้อโค้ดยกมาทั้งก้อน */
import { api, encodeApi } from "../../lib/api";
import Dialog from "../../components/Dialog";
import { IbTrash, IcClose, IcFile, IcFolder, IcSettings } from "../../components/icons";
import InfoTip from "../../components/InfoTip";
import LicenseView from "./LicenseView";
import { Phr } from "../../components/ui";
import { useState } from "react";
import { LICENSE_TIP, TECH_STACK, THANKS, WHITE_ICON, thankImg, thankImg2 } from "./data";
import type { SetOpen } from "./setCtx";

export default function SetThanks({ pg }: { pg: SetOpen }) {
  const { icarosHelp, removeFolder, removing, sec, setIcarosHelp, setRemoving, toast } = pg;
  const [tech, setTech] = useState(false);
  // ไฟล์รวมสัญญาที่เปิดอ่านอยู่ text เป็น null ระหว่างอ่าน (BUGS ข้อ 236.2.1)
  const [lic, setLic] = useState<{ name: string; text: string | null } | null>(null);
  const openFile = (f: string) => {
    if (!f) { encodeApi.licensesOpen(f).catch((e: unknown) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) })); return; }
    setLic({ name: f, text: null });
    encodeApi.licensesRead(f).then((text) => setLic((p) => (p?.name === f ? { name: f, text } : p))).catch((e: unknown) => { setLic(null); toast({ kind: "bad", title: "อ่านไฟล์สัญญาไม่ได้", detail: String(e) }); });
  };
  return (
    <>
      {/* ---------- ขอบคุณ ---------- */}
      <div className="setcard" data-setcard="thanks" hidden={sec !== "thanks"}><h3>ขอบคุณ</h3>
        <div className="small thanksintro">Medikammer พัฒนาขึ้นได้ด้วยผลงานของโครงการและผู้พัฒนาต่อไปนี้ ขอขอบคุณทุกท่าน<button type="button" className="btn btn-ghost btn-sm" data-tech-open onClick={() => setTech(true)}><IcSettings />ชุดเทคโนโลยีที่ใช้ทำโปรแกรม</button><span className="thanksnote" data-license-note>สัญญาอนุญาตแต่ละแบบหมายถึงอะไร <InfoTip title="สัญญาอนุญาตแต่ละแบบ" tip={LICENSE_TIP} noAbbr wide /></span></div>
        {THANKS.map((g) => <div key={g.title} data-thanks-group>
          <h4 className="imghead">{g.title}</h4>
          <div className="small" style={{ marginBottom: 4 }}>{g.note}</div>
          {/* ปุ่มเปิดไฟล์สัญญาเต็ม (BUGS ข้อ 236.2) "" คือเปิดทั้งโฟลเดอร์ licenses */}
          {g.files && <div className="thanksfiles">{g.files.map((f) => <button key={f} type="button" className="btn btn-ghost btn-sm" data-license-open={f} onClick={() => openFile(f)}>{f ? <><IcFile />{f}</> : <><IcFolder />เปิดโฟลเดอร์ licenses</>}</button>)}</div>}
          <div className="thanksgrid">
            {g.rows.map((r) => <div key={r.name} className="thankcard" data-thanks-row>
              <div className="thankhead"><span className={"thankicon" + (WHITE_ICON.has(r.name) ? " white" : "") + (thankImg2(r.name) ? " two" : "")}>{thankImg(r.name) ? <img src={thankImg(r.name)} alt="" draggable={false} /> : r.icon}{thankImg2(r.name) && <img src={thankImg2(r.name)} alt="" draggable={false} />}</span><span className="thankname"><b>{r.name}</b>{r.ver && <span className="thankver" data-thankver>v{r.ver}</span>}{r.sub && <span className="thankver" data-thanksub>{r.sub}</span>}</span>{/* ป้ายยาวแยกบรรทัดตรง · ป้ายสั้นอยู่บรรทัดเดียว ทุกป้ายอยู่มุมขวาบนแถวเดียวกับชื่อ (BUGS ข้อ 3) */}<span className={"thanktag" + (r.tag.length > 18 ? " lines" : "")} title={r.tag} data-thanks-tag>{(() => { const a = r.tag.split(", "), per = Math.ceil(a.length / 2), rows = r.tag.length > 18 ? [a.slice(0, per), a.slice(per)].filter((x) => x.length) : [a]; return rows.map((row, ri) => <span key={ri}>{row.join(", ")}{ri < rows.length - 1 ? "," : ""}{ri < rows.length - 1 ? " " : ""}</span>); })() /* ป้ายยาวแบ่งได้ไม่เกินสองบรรทัด (BUGS ข้อ 236.13.1) */}</span></div>
              {/* ตัดบรรทัดตรงเว้นวรรคเท่านั้น ขยายเต็มจอแล้วไม่ตัดกลางคำ อ่า|น (BUGS ข้อ 4) */}
              <div className="thankwhat"><Phr>{r.what}</Phr></div>
              <div className="thankfoot"><span className="thankurl">{r.url.split(", ").map((u) => <button key={u} type="button" className="thanklink" title={"เปิด " + u} data-thanks-link={u} onClick={() => { encodeApi.thanksOpen(u).catch((e: unknown) => toast({ kind: "bad", title: "เปิดหน้าเว็บไม่ได้", detail: String(e) })); }}>{u}</button>)}</span>{/* ปุ่มเล็กเปิดไฟล์รวมสัญญาจากการ์ด (BUGS ข้อ 236.13) */}{r.file && <button type="button" className="thankfile" data-thanks-file={r.file} title={"ดูรายชื่อใน " + r.file} onClick={() => openFile(r.file ?? "")}><IcFile size={13} />ดูรายชื่อ</button>}</div>
            </div>)}
          </div>
        </div>)}
      </div>

      {/* ชุดเทคโนโลยี กดแล้วเด้งหน้าต่าง แถวละไอคอนกับคำอธิบาย (BUGS ข้อ 236.3.1) */}
      <Dialog open={tech} onClose={() => setTech(false)} kind="menu" title="ชุดเทคโนโลยีที่ใช้ทำโปรแกรม" width={720}
        actions={<button type="button" className="btn btn-ghost btn-sm" onClick={() => setTech(false)}><IcClose />ปิด</button>}>
        <div className="techlist" data-tech-list>{TECH_STACK.map(([k, icons, v]) => <div key={k} className="techrow" data-tech-row>
          <span className="techicons">{icons.length ? icons.map((n) => <span key={n} className={"thankicon" + (WHITE_ICON.has(n) ? " white" : "")} title={n}>{thankImg(n) ? <img src={thankImg(n)} alt="" draggable={false} /> : <b>{n[0]}</b>}</span>) : <span className="thankicon"><b>ก</b></span>}</span>
          <span className="techtext"><b>{k}</b><span className="small"><Phr>{v}</Phr></span></span></div>)}</div>
      </Dialog>
      {/* อ่านไฟล์รวมสัญญาในหน้าต่างของโปรแกรม ปุ่มเปิดใน Notepad ไว้ค้นคำ (BUGS ข้อ 236.2.1) */}
      <Dialog open={lic != null} onClose={() => setLic(null)} kind="menu" title={lic?.name ?? ""} width={1400} height="calc(100vh - 80px)"
        actions={<><button type="button" className="btn btn-ghost btn-sm" data-lic-notepad onClick={() => lic && encodeApi.licensesOpen(lic.name).catch((e: unknown) => toast({ kind: "bad", title: "เปิดไฟล์ไม่ได้", detail: String(e) }))}><IcFile />เปิดใน Notepad</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLic(null)}><IcClose />ปิด</button></>}>
        {lic?.text == null ? <div className="licskel" data-lic-loading>{[90, 70, 84, 60, 78, 66].map((w, i) => <div key={i} className="skel" style={{ width: w + "%", height: 12 }} />)}</div>
          : <div data-lic-text><LicenseView text={lic.text} open={(u) => { encodeApi.licensesLink(u).catch((e: unknown) => toast({ kind: "bad", title: "เปิดหน้าเว็บไม่ได้", detail: String(e) })); }} /></div>}
      </Dialog>
      <Dialog open={removing != null} onClose={() => setRemoving(null)} kind="work" confirm title={<>เอา <span style={{ wordBreak: "break-all" }}>{removing}</span> <span className="nw">ออกจากชั้น</span></>}
        actions={<><button type="button" className="btn btn-ghost btn-sm" onClick={() => setRemoving(null)}>ยกเลิก</button>
          <button type="button" className="btn btn-bad btn-sm" onClick={() => removing && removeFolder(removing)} data-confirmremove><IbTrash size={15} />เอาออกจากชั้น</button></>}>
        <div style={{ fontSize: 14, lineHeight: 1.6 }}><Phr>หนังในโฟลเดอร์นี้จะหายจากชั้นวาง แต่ไฟล์ในเครื่องยังอยู่ครบ ไม่ถูกลบ</Phr><br />เพิ่มโฟลเดอร์กลับมาเมื่อไหร่ก็ได้</div>
      </Dialog>
      <Dialog open={icarosHelp} onClose={() => setIcarosHelp(false)} kind="menu" title="วิธีลง Icaros"
        actions={<><button type="button" className="btn btn-ghost btn-sm" onClick={() => setIcarosHelp(false)}>ปิด</button>
          <button type="button" className="btn btn-main btn-sm" onClick={() => api.openIcarosPage().catch((e) => toast({ kind: "bad", title: "เปิดหน้าเว็บไม่ได้", detail: String(e) }))} data-openicaros>เปิดหน้าเว็บ Icaros</button></>}>
        <div className="small"><Phr>ลงครั้งเดียวแล้วไอคอนไฟล์ MKV ในหน้าต่างโฟลเดอร์จะเป็นโปสเตอร์ ถ้าไม่ลงก็ยังใช้โปรแกรม Medikammer ได้ครบ</Phr></div>
        <ol className="steps">
          <li>กดปุ่มข้างล่าง เปิดหน้าเว็บของผู้พัฒนา Icaros แล้วโหลดตัวติดตั้ง</li>
          <li>ติดตั้ง แล้วเปิดโปรแกรม Icaros Config</li>
          <li>กดเปิดการสร้างภาพตัวอย่าง (Thumbnailing) และดูว่ามี mkv อยู่ในรายการ</li>
          <li>กลับมาที่นี่ กดตรวจเครื่องมือใหม่ ป้ายจะเปลี่ยนเป็นลงแล้ว</li>
        </ol>
      </Dialog>
    </>
  );
}
