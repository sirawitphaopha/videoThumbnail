> 📎 ไฟล์ลูกของสกิล `patient-search` (ส่วนที่ 1 ฝั่งเซิร์ฟเวอร์ ข้อ 1 ถึง 5 · ส่วนที่ 2 ลืมสลับแป้นสองทาง ข้อ 6 ถึง 11) · ย้ายมาจาก SKILL.md คำต่อคำ 4 ธ.ค. 2569 · สารบัญกับลำดับไฟล์อยู่ท้าย SKILL.md

# 🧠 ส่วนที่ 1 · ฝั่งเซิร์ฟเวอร์

## 1. กติกาค้น — ตัวเลขล้วน = HN ที่ขึ้นต้นตรงกัน · มีตัวอักษร = แยกคำ ทุกคำอยู่ในชื่อ ลำดับไหนก็ได้

กติกาเดียวกันทั้งทางค้นแบบเร็ว (ข้อ 2) กับฟังก์ชันของตาราง (ข้อ 5)

```ts
// app/api/patients/search/route.ts
import { normalizeHn } from "@/lib/hn";

const digits = /^[0-9]+$/.test(q);
const hn = digits ? normalizeHn(q) : "";
if (digits && !hn) return NextResponse.json({ rows: [], total: 0 });   // พิมพ์ 0 ล้วน = ไม่ค้น
const คำ = digits ? [] : q.split(/\s+/).filter(Boolean);

let base = supabaseAdmin().from("wf_patient")
  .select("id, hn, full_name, prefix, first_name, last_name, indication", { count: "exact" })
  .eq("is_demo", demoOf(req, body))
  .is("deleted_at", null);
if (digits) base = base.like("hn", `${hn}%`);
for (const w of คำ) base = base.ilike("full_name", `%${w}%`);   // ต่อทีละคำ = ทุกคำต้องอยู่ในชื่อ
const { data, error, count } = await base.order(digits ? "hn" : "full_name").limit(LIMIT);
```

```sql
-- scripts/030_patient_search_words.sql ในฟังก์ชัน wf_patient_page (เดิม 007)
where btrim(coalesce(p_q, '')) = ''
   -- คีย์เป็นตัวเลขล้วน = ค้น HN แบบขึ้นต้นตรงกัน ตัดศูนย์นำหน้าก่อน · ตัดแล้วว่าง (0 ล้วน) ไม่เจอใคร
   or (btrim(p_q) ~ '^[0-9]+$' and ltrim(btrim(p_q), '0') <> '' and pn.hn like ltrim(btrim(p_q), '0') || '%')
   -- พิมพ์ตัวอักษร = แยกคำตามช่องว่าง ทุกคำต้องอยู่ในชื่อ ลำดับไหนก็ได้
   or (btrim(p_q) !~ '^[0-9]+$' and not exists (
         select 1 from regexp_split_to_table(btrim(p_q), '\s+') as t(w)
         where pn.full_name not ilike '%' || t.w || '%'))
```

🔑 คีย์ HN ทีละตัว รายชื่อแคบลงทุกครั้งที่คีย์เพิ่ม · ทะเบียนเก็บ HN แบบตัดศูนย์นำหน้า (`lib/hn.ts`) คำค้นจึงต้องตัดแบบเดียวกัน
🔑 ชื่อค้นจาก `full_name` ช่องเดียว ซึ่งในฐานเขียนคำนำหน้าติดชื่อ (`นายทดสอบ ชุดตรวจ`)
   แยกคำแล้ว `นาย ทดสอบ` ก็เจอ เพราะ `นาย` กับ `ทดสอบ` อยู่ในชื่อทั้งคู่ · `ชุดตรวจ ทดสอบ` สลับลำดับก็เจอ
🔴 สองทางนี้ต้องใช้กติกาเดียวกันเสมอ แก้ทางหนึ่งต้องแก้อีกทางด้วย ไม่งั้นช่องบนแถบบนเจอ แต่กด Enter ไปหน้าทะเบียนแล้วไม่เจอ

## 2. ทางค้นแบบเร็ว แยกจากทางของตาราง

ห้ามให้ช่องบนแถบบนยิงทาง `/api/patients` ของตาราง เพราะทางนั้นคิดของหนักทั้งหน้า (ค่า INR ล่าสุด กลุ่มความเร่งด่วน นับทุกกลุ่ม)
ใช้ทางแยก `POST /api/patients/search` ที่อ่านแค่ที่รายชื่อต้องใช้ วัดได้ราว 0.3 วินาที

| ค่า | เท่าไหร่ | ทำไม |
|---|---|---|
| `LIMIT` | **8 คน** | ช่องบนแถบบนโชว์แค่นี้ ที่เหลือกด Enter ไปดูในหน้าทะเบียน |
| ช่องที่อ่าน | `id, hn, full_name, prefix, first_name, last_name, indication` | สามช่องของชื่อไว้เว้นวรรค · ข้อบ่งใช้ไว้ขึ้นใต้ชื่อ |
| นับ | `{ count: "exact" }` | ได้จำนวนคนทั้งหมดกลับมาด้วย |
| คำค้น | `trim()` แล้วตัดที่ 100 ตัวอักษร · ว่างตอบ `{ rows: [], total: 0 }` ทันที | ไม่ถามฐานด้วยคำว่าง |
| ส่งกลับ | `{ rows: [{ patient_id, hn, full_name, prefix, first_name, last_name, indication }], total }` | ใช้ชื่อช่อง `patient_id` เหมือนแถวของตาราง หน้าจอใช้ของชุดเดียวกันได้ |

```ts
const LIMIT = 8;

export async function POST(req: NextRequest) {
  if (!dbConfigured()) return NextResponse.json({ error: "ยังไม่ได้ตั้งค่าเชื่อมฐานข้อมูลในเครื่องนี้", notConfigured: true }, { status: 503 });
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; }
  catch { return NextResponse.json({ error: "ข้อมูลที่ส่งมาไม่ใช่ JSON" }, { status: 400 }); }

  const q = typeof body.q === "string" ? body.q.trim().slice(0, 100) : "";
  if (!q) return NextResponse.json({ rows: [], total: 0 });

  /* กติกาเดียวกับฟังก์ชันของตาราง (ข้อ 1) */
  const digits = /^[0-9]+$/.test(q);
  const hn = digits ? normalizeHn(q) : "";
  if (digits && !hn) return NextResponse.json({ rows: [], total: 0 });
  const คำ = digits ? [] : q.split(/\s+/).filter(Boolean);

  let base = supabaseAdmin()
    .from("wf_patient")
    .select("id, hn, full_name, prefix, first_name, last_name, indication", { count: "exact" })
    .eq("is_demo", demoOf(req, body))
    .is("deleted_at", null);
  if (digits) base = base.like("hn", `${hn}%`);
  for (const w of คำ) base = base.ilike("full_name", `%${w}%`);
  const { data, error, count } = await base
    .order(digits ? "hn" : "full_name")
    .limit(LIMIT);

  if (error) {
    // เขียนเฉพาะข้อความผิดพลาด ไม่เขียนคำค้นลงบันทึก เพราะอาจเป็น HN
    console.error("[wf] ค้นผู้ป่วยแบบเร็วไม่สำเร็จ:", error.message);
    return NextResponse.json({ error: "อ่านข้อมูลจากฐานไม่สำเร็จ" }, { status: 500 });
  }
  type Found = {
    id: string; hn: string; full_name: string; indication: string | null;
    prefix: string | null; first_name: string | null; last_name: string | null;
  };
  /* สามช่องของชื่อส่งไปด้วย หน้าจอจะได้เว้นวรรคระหว่างคำนำหน้ากับชื่อ (full_name ในฐานเขียนติดกัน) */
  const rows = ((data ?? []) as Found[]).map((p) => ({
    patient_id: p.id, hn: p.hn, full_name: p.full_name, indication: p.indication,
    prefix: p.prefix, first_name: p.first_name, last_name: p.last_name,
  }));
  return NextResponse.json({ rows, total: count ?? rows.length });
}
```

## 3. 🔴 คำค้นส่งทางตัวข้อความ ห้ามเขียนลงบันทึก

- **ใช้ POST ทั้งที่เป็นการอ่าน** คำค้นอาจเป็น HN ของผู้ป่วยจริง ถ้าต่อท้ายที่อยู่เว็บ (`?q=`) จะค้างในแถบที่อยู่ ประวัติเบราว์เซอร์ และบันทึกของเซิร์ฟเวอร์
- **ล้มแล้วเขียนแค่ข้อความผิดพลาด** ห้ามเขียนคำค้นหรือตัวคำขอทั้งก้อนลงบันทึก
- **หน้าจอเรียกผ่าน `askServer` ตัวเดียว** ห้าม `fetch` เอง เพราะตัวนี้ต่อ `?demo=1` ให้เองตอนเปิดโหมดเคสตัวอย่าง และมีตัวจับเวลาตัด

## 4. 🔴 กรองเคสตัวอย่างกับแถวที่ลบ ทุกเส้นทาง

```ts
.eq("is_demo", demoOf(req, body))
.is("deleted_at", null)
```

ลืมเมื่อไหร่ เคสตัวอย่างโผล่ในรายชื่อของจริงเงียบ ๆ
ตัวเติมชื่อแยกช่อง (ข้อ 28) ก็กรองสองอย่างนี้ด้วย ทุกเส้นทางที่อ่าน `wf_patient` ต้องมีครบสองบรรทัด

🔑 เคสทดสอบ HN 999998 · 999999 อยู่ในข้อมูลจริง ไม่ได้ติดธงเคสตัวอย่าง ค้น `999` ในโหมดปกติจึงเจอสองคนนี้

## 5. ตาราง ค้น กรอง เรียง แบ่งหน้า ที่ฐานทั้งหมด

ทาง `POST /api/patients` ส่ง `{ q, band, sort, dir, limit, offset }` ให้ฟังก์ชัน `wf_patient_page` ฐานคืน `{ rows, total, counts }`

🔴 **ห้ามดึงผู้ป่วยทั้งหมดมากรองในเบราว์เซอร์** ฐานส่งให้แค่ 1,000 แถวแล้วหยุดเงียบ ๆ ไม่มีคำเตือน
   วันที่ผู้ป่วยเกินพัน ตารางจะขาดคนไปโดยไม่มีใครรู้
แก้ `wf_patient_page` ต้องสำรองฐานก่อน และยิงทุกกลุ่มกรองที่มี ไม่ใช่เฉพาะกลุ่มที่แก้ (`db-safety` · `testing-proof`)
🔑 `counts.all` = จำนวนคนที่ตรงกับคำค้นทุกกลุ่มรวมกัน ใช้ตัดสินว่าคำค้นนี้ไม่เจอใครเลยจริงไหม (ข้อ 9)

---

# ⌨️ ส่วนที่ 2 · ลืมสลับแป้นพิมพ์ สองทาง

## 6. ทำไมต้องสองทาง

ค้นยาแปลงทางเดียว เพราะชื่อยาเป็นอังกฤษ พลาดได้แบบเดียวคือแป้นค้างไทย
ค้นผู้ป่วยพิมพ์ได้สองอย่าง จึงพลาดได้สองแบบ

| ตั้งใจพิมพ์ | แป้นค้างที่ | ได้ออกมา | ระบบแปลงเป็น |
|---|---|---|---|
| ชื่อไทย `ทดสอบ` | อังกฤษ | `mflv[` | `ทดสอบ` |
| HN `999` ด้วยแถวเลขบน | ไทย | `ตตต` | `999` |

🔑 ชื่อผู้ป่วยเป็นภาษาไทย **ทางหลักคือแปลงอังกฤษเป็นไทย**
🔑 แป้นตัวเลขด้านขวา (numpad) ให้ตัวเลขเหมือนกันทุกภาษา แถวเลขบนเท่านั้นที่เพี้ยนตอนแป้นค้างไทย

## 7. ตัวตัดสินกลาง `คำแทนลืมสลับแป้น` (`lib/keySwap.ts`)

```ts
import { englishToThai, thaiToEnglish } from "@/lib/drugSearch";

export function คำแทนลืมสลับแป้น(raw: string): string {
  const q = raw.trim();
  let alt = "";
  if (/[a-z]/i.test(q)) alt = englishToThai(q).trim();
  else if (/[฀-๿]/.test(q)) {
    const เลข = thaiToEnglish(q).trim();
    if (/^\d+$/.test(เลข)) alt = เลข;
  }
  return alt && alt !== q ? alt : "";
}
```

| พิมพ์มา | มีอะไร | ทำอะไร | คืนค่า |
|---|---|---|---|
| `mflv[` | ตัวอังกฤษ | แปลงอังกฤษเป็นไทยทั้งคำ | `ทดสอบ` |
| `ตตต` | ตัวไทย | แปลงไทยเป็นอังกฤษ ได้เลขล้วน | `999` |
| `ฟฟฟฟฟ` | ตัวไทย | แปลงได้ `aaaaa` ไม่ใช่เลขล้วน | ว่าง ไม่ลองคำแทน |
| `999` | เลขล้วน | ไม่มีอะไรต้องแปลง | ว่าง |

🔴 **ไทยเป็นอังกฤษใช้ได้เฉพาะเมื่อได้ตัวเลขล้วน** ชื่อไทยที่ค้นไม่เจอ ห้ามแปลงเป็นอย่างอื่นแล้วไปเจอคนอื่นแทน
คืนค่าว่าง = ไม่มีคำแทนที่ควรลอง · คำแทนที่ออกมาเหมือนคำเดิมก็คืนค่าว่าง

## 8. ตารางแป้น — `lib/drugSearch.js` ไฟล์เดียวกับสมองค้นยา

**แถวเลขบน** ต้องอยู่ท้าย `TH_TO_EN` ด้วย ไม่งั้นแปลงกลับเป็นเลขไม่ได้ คีย์ HN ตอนแป้นค้างไทยจะค้นไม่เจอ

```js
// ต่อท้าย TH_TO_EN — แถวตัวเลขด้านบน (ไม่กด Shift)
'ๅ': '1', '/': '2', '-': '3', 'ภ': '4', 'ถ': '5', 'ุ': '6', 'ึ': '7', 'ค': '8', 'ต': '9', 'จ': '0', 'ข': '-', 'ช': '=', 'ฃ': '\\'
```

ผลพลอยได้ ช่องค้นยาแปลงความแรงที่คีย์ตอนแป้นค้างไทยได้ด้วย เช่น `ถจจ` เป็น `500`

**ตัวแปลงกลับทาง อังกฤษเป็นไทย** สร้างจากตารางเดิม ไม่ได้เขียนตารางใหม่ สองตารางจึงไม่มีทางขัดกัน

```js
// ตารางกลับทาง สร้างจาก TH_TO_EN ตัวที่ซ้ำเอาตัวแรก ('M' เป็น ์)
const EN_TO_TH = {};
for (const [th, en] of Object.entries(TH_TO_EN)) {
  if (EN_TO_TH[en] == null) EN_TO_TH[en] = th;
}

// "l;ylfu" → "สวัสดี" · ตัวที่แปลงไม่ได้คงไว้ตามเดิม (ช่องว่าง)
export function englishToThai(text) {
  let out = '';
  for (const ch of String(text || '')) {
    out += EN_TO_TH[ch] != null ? EN_TO_TH[ch] : ch;
  }
  return out;
}
```

⚠️ แปลงอังกฤษเป็นไทยทั้งคำ รวมตัวเลขที่ปนมาด้วย (`8` เป็น `ค`) ถูกต้องสำหรับชื่อ เพราะตัวไทยบางตัวอยู่บนแถวเลขบน
   แต่เลขล้วนไม่ถูกแปลงเลย เพราะตัวตัดสินแปลงอังกฤษเป็นไทยเฉพาะเมื่อมีตัวอักษรอังกฤษ (ข้อ 7)

## 9. ลองคำที่พิมพ์ก่อนเสมอ คำแทนลองเมื่อไม่เจอใครเลย

**ช่องบนแถบบน** — รอบแรกได้ 0 คน ค่อยลองคำแทน

```ts
async function ค้นผู้ป่วย(raw: string) {
  const ask = (q: string) => askServer<{ rows?: Row[]; total?: number }>("/api/patients/search", { q });

  const first = await ask(raw);
  if (!first.ok) return { ok: false, why: first.why };
  const rows = first.data.rows ?? [];
  if (rows.length) return { ok: true, found: { rows, total: Number(first.data.total) || rows.length, used: raw, swapped: false } };

  const alt = คำแทนลืมสลับแป้น(raw);
  if (alt) {
    const second = await ask(alt);
    const rows2 = second.ok ? second.data.rows ?? [] : [];
    if (second.ok && rows2.length) {
      return { ok: true, found: { rows: rows2, total: Number(second.data.total) || rows2.length, used: alt, swapped: true } };
    }
  }
  return { ok: true, found: { rows: [], total: 0, used: raw, swapped: false } };
}
```

**ช่องในตาราง** — ดูยอดรวมทุกกลุ่ม ไม่ใช่แค่กลุ่มที่กรองอยู่

```ts
/** คำค้นนี้ไม่เจอใครเลยไหม — ดูยอดรวมทุกกลุ่ม ไม่ใช่แค่กลุ่มที่กรองอยู่ */
const ไม่เจอใคร = (d: PanelPage) => (d.counts ? Number(d.counts.all) : Number(d.total)) === 0;

const raw = q.trim();
const res = await remember(key, async () => {
  const first = await askServer<PanelPage>("/api/patients", body);
  if (!first.ok || !raw || !ไม่เจอใคร(first.data)) return first;
  const alt = คำแทนลืมสลับแป้น(raw);
  if (!alt) return first;
  const second = await askServer<PanelPage>("/api/patients", { ...body, q: alt });
  return second.ok && !ไม่เจอใคร(second.data) ? { ok: true as const, data: { ...second.data, swapped: alt } } : first;
}, { force });
```

🔴 **กรองกลุ่มที่ไม่มีคนนี้ ไม่ได้แปลว่าพิมพ์ผิดแป้น** ห้ามไปลองคำแทน ไม่งั้นได้ผลของคำอื่นมาโดยคนพิมพ์ไม่รู้ตัว
🔑 จำผลไว้ใต้คำที่พิมพ์ พร้อมคำแทนที่ติดไว้ในผล (`swapped`) กลับมาหน้านี้จึงไม่ต้องยิงสองรอบ
   ตอนหยิบของที่จำไว้ขึ้นจอ ต้องตั้งป้ายด้วย `setSwapped(seen.swapped ?? "")` ทุกที่ที่หยิบ ไม่งั้นป้ายหายตอนกลับเข้าหน้า

## 10. ป้าย ค้นว่า กับไฮไลต์ด้วยคำแทน

| ช่อง | ป้าย | ไฮไลต์ |
|---|---|---|
| แถบบน | `swapLabel={raw && found?.swapped ? found.used : undefined}` | `<ไฮไลต์ ข้อความ={...} คำ={used} กติกาผู้ป่วย />` |
| ตาราง | `swapLabel={keyed && swapped ? swapped : undefined}` | `hl={keyed ? swapped \|\| keyed : ""}` |

ป้ายอยู่ในช่องค้นหาเอง ชิดขวา ตัวเขียน `ค้นว่า <คำแทน>` พื้น `var(--ok-bg)` ตัว `var(--ok)` 11px หนา 600 ไม่รับเมาส์ (ตัวกลาง `SearchBox`)
ที่เว้นขวาของตัวหนังสือขยายตามป้าย ไม่งั้นตัวหนังสือลอดไปใต้ป้าย

```ts
const ป้ายกว้าง = swapLabel ? Math.max(58, swapLabel.length * 8 + 26) : 0;
const padRight = (hasText ? h - 8 : 13) + ป้ายกว้าง;
```

**ไฮไลต์ด้วยคำแทน ไม่ใช่คำที่พิมพ์** พิมพ์ `mflv[` แล้วไฮไลต์ด้วย `mflv[` จะไม่มีอะไรสว่างเลย
🔴 **Enter ไปหน้าทะเบียนต้องส่งคำแทน** `const key = (found?.swapped ? found.used : raw).trim();`

## 11. ทุกช่องค้นผู้ป่วยต้องแปลงเหมือนกัน

ตัวตัดสินอยู่ที่ `lib/keySwap.ts` ที่เดียว ช่องบนแถบบนกับตัวคุมตารางเรียกตัวเดียวกัน
🔴 ห้ามเขียนตัวแปลงแยกในหน้าไหน ช่องค้นผู้ป่วยช่องใหม่ต้องเรียกตัวนี้ ไม่งั้นสองช่องค้นได้ผลไม่เท่ากัน

---

