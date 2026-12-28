/* ตัวแสดงไฟล์รวมสัญญาในหน้าต่างของหน้าขอบคุณ
   รายชื่อห้องสมุดเป็นบูลเล็ต บรรทัดดาวกับคำอธิบายเยื้องใต้ชื่อ (BUGS ข้อ 236.6 236.8)
   ส่วนข้อความสัญญาแบ่งครึ่ง ซ้ายต้นฉบับ ขวาคำแปลไทยตามชนิดสัญญา (BUGS ข้อ 236.9) · ลิงก์ https กดเปิดได้ (BUGS ข้อ 236.2.2) */
import { useRef, useState, type ReactNode } from "react";
import JumpBtns from "../../components/JumpBtns";
import { Seg } from "../../components/ui";
import { LICENSE_TH, copyrightLines, licenseKind } from "./licenseTh";

/** แยกลิงก์ https ในข้อความเป็นปุ่มกดเปิด · ตัดจุด จุลภาค วงเล็บปิดท้ายลิงก์ออก */
function linkify(text: string, open: (u: string) => void, key = 0) {
  const out: ReactNode[] = [];
  const re = /https:\/\/[^\s<>"'`]+/g;
  let last = 0,
    m: RegExpExecArray | null,
    i = 0;
  while ((m = re.exec(text))) {
    let u = m[0];
    while (/[.,;:)\]}>]$/.test(u)) u = u.slice(0, -1);
    out.push(text.slice(last, m.index));
    out.push(
      <button key={`${key}-${i++}`} type="button" className="liclink" data-lic-link={u} onClick={() => open(u)}>
        {u}
      </button>,
    );
    last = m.index + u.length;
  }
  out.push(text.slice(last));
  return out;
}

const SEP = /\n-{20,}\nใช้กับ: ([^\n]*)\n-{20,}\n/;

export default function LicenseView({ text, open }: { text: string; open: (u: string) => void }) {
  const t = text.replace(/\r\n/g, "\n");
  const cut = t.indexOf("\nข้อความสัญญา\n");
  const head = cut >= 0 ? t.slice(0, cut) : t;
  const body = cut >= 0 ? t.slice(cut + "\nข้อความสัญญา\n".length).replace(/^=+\n/, "") : "";
  const parts = body ? body.split(SEP) : [];
  const blocks: { used: string; text: string }[] = [];
  for (let i = 1; i + 1 < parts.length; i += 2) blocks.push({ used: parts[i], text: parts[i + 1].replace(/\n+$/, "") });
  // แท็บ รายชื่อห้องสมุด กับ ข้อความสัญญา แถบแท็บตรึงบนสุดของหน้าต่าง สลับแท็บแล้วกลับไปบนสุด (BUGS ข้อ 236.10)
  const [tab, setTab] = useState<"list" | "text">("list");
  const root = useRef<HTMLDivElement>(null);
  // แยกหัวไฟล์เป็นบรรทัดนำ กับรายการห้องสมุด (ชื่อ ดาว คำอธิบาย) ให้กรองและเรียงได้ (BUGS ข้อ 236.12)
  const lines = head.split("\n");
  const first = lines.findIndex((l) => l.startsWith("• "));
  const intro = first >= 0 ? lines.slice(0, first) : lines;
  const libs: { line: string; note: string; stars: number }[] = [];
  for (const l of first >= 0 ? lines.slice(first) : []) {
    if (l.startsWith("• ")) libs.push({ line: l.slice(2), note: "", stars: 0 });
    else if (/^\s+[★☆]/.test(l) && libs.length) {
      const x = libs[libs.length - 1];
      x.note = l.trim();
      x.stars = (l.match(/★/g) ?? []).length;
    }
  }
  const items = libs.length;
  const [starF, setStarF] = useState<"all" | "5" | "4" | "3" | "2" | "1">("all");
  const [sort, setSort] = useState<"name" | "hi" | "lo">("name");
  const shown = libs
    .filter((x) => starF === "all" || x.stars === Number(starF))
    .sort((a, b) => (sort === "name" ? 0 : sort === "hi" ? b.stars - a.stars : a.stars - b.stars));
  const pick = (t: "list" | "text") => {
    setTab(t);
    const d = root.current?.closest(".dlg");
    if (d) d.scrollTop = 0;
  };

  return (
    <div className="licview" ref={root}>
      {blocks.length > 0 && (
        <div className="lictabs" role="tablist" data-lic-tabs>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "list"}
            className={"lictab" + (tab === "list" ? " on" : "")}
            data-lic-tab="list"
            onClick={() => pick("list")}
          >
            {text.startsWith("crate") ? "รายชื่อ crate (ห้องสมุด Rust)" : "รายชื่อห้องสมุด"}{" "}
            <span className="lictabn">{items}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "text"}
            className={"lictab" + (tab === "text" ? " on" : "")}
            data-lic-tab="text"
            onClick={() => pick("text")}
          >
            ข้อความสัญญาและคำแปล <span className="lictabn">{blocks.length}</span>
          </button>
          {tab === "list" && items > 0 && (
            <div className="licfilt" data-lic-filter>
              <span className="small">กรองดาว</span>
              <Seg
                label="กรองตามดาว"
                small
                value={starF}
                onChange={setStarF}
                options={[
                  { value: "all", label: "ทั้งหมด" },
                  ...(["5", "4", "3", "2", "1"] as const).map((n) => ({
                    value: n,
                    label: <span className="licsegstar">{n}★</span>,
                    aria: `${n} ดาว`,
                  })),
                ]}
              />
              <span className="small">เรียง</span>
              <Seg
                label="เรียงห้องสมุด"
                small
                value={sort}
                onChange={setSort}
                options={[
                  { value: "name", label: "ชื่อ" },
                  { value: "hi", label: "ดาวมากก่อน" },
                  { value: "lo", label: "ดาวน้อยก่อน" },
                ]}
              />
              <span className="small licfiltn" data-lic-shown>
                แสดง {shown.length} จาก {items}
              </span>
            </div>
          )}
        </div>
      )}
      {(tab === "list" || blocks.length === 0) && (
        <div className="lichead">
          {intro.map((l, i) =>
            /^=+$/.test(l) ? (
              <hr key={i} className="licrule" />
            ) : l ? (
              <div key={i} className="licp">
                {linkify(l, open, i)}
              </div>
            ) : (
              <div key={i} className="licgap" />
            ),
          )}
          {shown.map((x, i) => (
            <div key={x.line} data-lic-lib data-stars={x.stars}>
              <div className="licli" data-lic-item>
                {/* ชื่อ สัญญา ลิงก์ เป็นคอลัมน์ ลิงก์ตรงแนวกันทุกแถว (BUGS ข้อ 236.17) */}
                {(() => {
                  const [name = "", lic = "", ...rest] = x.line.split(" · ");
                  const url = rest.find((r) => r.startsWith("http")) ?? "",
                    extra = rest.filter((r) => r !== url).join(" · ");
                  return (
                    <>
                      <span className="licdot" aria-hidden="true" />
                      <span className="licname">{name}</span>
                      <span className="liclic">{lic}</span>
                      <span className="licurl" data-lic-url>
                        {url ? linkify(url, open, 10000 + i) : null}
                      </span>
                      {extra && <span className="licextra">{extra}</span>}
                    </>
                  );
                })()}
              </div>
              {x.note && (
                <div className="licnote" data-lic-note>
                  <span className="licstars">{x.note.slice(0, 5)}</span>
                  {x.note.slice(5).split(" · ใช้ตั้งแต่ ")[0]}
                  {x.note.includes(" · ใช้ตั้งแต่ ") && (
                    <span className="licsince" data-lic-since>
                      ใช้ตั้งแต่ {x.note.split(" · ใช้ตั้งแต่ ")[1]}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
          {items > 0 && shown.length === 0 && (
            <div className="licp" data-lic-empty>
              ไม่มีห้องสมุดที่ได้ {starF} ดาว
            </div>
          )}
        </div>
      )}
      {tab === "text" && blocks.length > 0 && (
        <>
          <div className="small" style={{ marginBottom: 8 }}>
            ฝั่งขวาเป็นคำแปลไทยที่แคลร์แปลเพื่อให้อ่านเข้าใจ ไม่ใช่คำแปลทางการ ข้อความภาษาอังกฤษฝั่งซ้ายเป็นฉบับที่มีผล
          </div>
          {blocks.map((b, i) => {
            const k = licenseKind(b.text),
              th = k ? LICENSE_TH[k] : null,
              cr = copyrightLines(b.text);
            return (
              <section key={i} className="licblock" data-lic-block={k ?? ""}>
                <div className="licused" data-lic-used>
                  <b>ใช้กับ {b.used.split(", ").length} ตัว</b>
                  <div className="licusedgrid">
                    {b.used.split(", ").map((u) => (
                      <span key={u} data-lic-user>
                        {u}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="licpair">
                  <pre className="lictext">{linkify(b.text, open, i)}</pre>
                  <div className="licth" data-lic-th>
                    <b>{th ? th.title : "ข้อความเฉพาะของห้องสมุดนี้"}</b>
                    {cr.length > 0 && <div className="liccr">{cr.join("\n")}</div>}
                    <div className="licthtext">
                      {th ? th.th : "ข้อความนี้เป็นประกาศเฉพาะของห้องสมุด ไม่ใช่สัญญาแบบมาตรฐาน อ่านต้นฉบับฝั่งซ้าย"}
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </>
      )}
      <JumpBtns />
    </div>
  );
}
