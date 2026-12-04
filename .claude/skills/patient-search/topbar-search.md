> 📎 ไฟล์ลูกของสกิล `patient-search` (ส่วนที่ 3 ช่องค้นบนแถบบน ข้อ 12 ถึง 21 · ส่วนที่ 4 ส่งคำค้นไปหน้าทะเบียน ข้อ 22 23) · ย้ายมาจาก SKILL.md คำต่อคำ 4 ธ.ค. 2569 · สารบัญกับลำดับไฟล์อยู่ท้าย SKILL.md

# 🔍 ส่วนที่ 3 · ช่องค้นบนแถบบน รายชื่อกางลงมา

## 12. หน้าตาช่อง

```tsx
<div ref={wrapRef} onKeyDown={onKeyDown} onFocus={reopen} onClick={reopen} style={{ width: 320, position: "relative" }}>
  <SearchBox
    value={q}
    onChange={change}
    placeholder="คีย์ HN หรือพิมพ์ชื่อผู้ป่วย"
    ariaLabel="ค้นหาผู้ป่วยจากทุกหน้า"
    h={40}
    swapLabel={raw && found?.swapped ? found.used : undefined}
    join={showing ? (place.up ? "top" : "bottom") : undefined}
  />
  {showing && /* กรอบรายการ ข้อ 15 */}
</div>
```

| ค่า | เท่าไหร่ |
|---|---|
| กว้าง | 320 |
| สูง | 40 (ช่องในหน้าทะเบียนกับหน้ารวมสูง 42) |
| ข้อความใบ้ | `คีย์ HN หรือพิมพ์ชื่อผู้ป่วย` ใช้คำเดียวกันทุกช่องค้นผู้ป่วย |

## 13. ค้นเมื่อหยุดพิมพ์ กันคำตอบเก่าแซง

```ts
/** รอให้หยุดพิมพ์ก่อนค่อยถาม ไม่ยิงทุกตัวอักษร · เดิม 220 ลดลงตอนเจ้าของงานทักเรื่องช้า */
const WAIT_MS = 120;

useEffect(() => {
  if (!raw) return;
  const mine = ++seq.current;
  const t = setTimeout(() => {
    void ค้นผู้ป่วย(raw).then((r) => {
      if (mine !== seq.current) return;   // มีคำค้นใหม่กว่าแล้ว ทิ้งคำตอบนี้
      if (!r.ok) { setWhy(r.why); setState("fail"); return; }
      setFound(r.found);
      setState("ok");
    });
  }, WAIT_MS);
  return () => clearTimeout(t);
}, [raw]);

const change = (v: string) => {
  setQ(v); setHi(-1); setOpen(true);
  if (v.trim()) setState("loading");
  else { setState("idle"); setFound(null); seq.current++; }   // ลบหมด = ทิ้งคำตอบที่ยังวิ่งอยู่ด้วย
};
```

🔴 ไม่มีตัวนับ `seq` พิมพ์ `99` แล้ว `999` ต่อทันที ถ้าคำตอบของ `99` มาทีหลัง รายชื่อจะเป็นของ `99` ทั้งที่ช่องเขียน `999`

## 14. ข้อความในกรอบ

| สถานะ | ขึ้นว่า |
|---|---|
| กำลังค้น และยังไม่มีรายชื่อชุดเดิม | `กำลังค้น` |
| ค้นไม่สำเร็จ | `ค้นไม่สำเร็จ` ตามด้วยเหตุผล สีแดง `var(--hi)` |
| เจอ 0 คน | `ไม่เจอผู้ป่วยที่ตรงกับ <คำที่พิมพ์>` |

```ts
const ค้นไม่ได้เพราะ: Record<Fail, string> = {
  timeout: "เซิร์ฟเวอร์ตอบช้าเกินเวลาที่รอ ลองพิมพ์ใหม่อีกครั้ง",
  offline: "ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจว่าเครื่องยังต่อเน็ตอยู่",
  nodb: "ยังไม่ได้ตั้งค่าเชื่อมฐานข้อมูลในเครื่องนี้",
  server: "เซิร์ฟเวอร์ตอบกลับว่าค้นไม่สำเร็จ",
};
```

🔑 ระหว่างค้นคำใหม่ รายชื่อชุดเดิมยังอยู่ ไม่กระพริบเป็นว่าง (`กำลังค้น` ขึ้นเฉพาะตอนยังไม่มีรายชื่อเลย)

## 15. กรอบรายการติดกับช่องค้นหา

ชิดขอบช่องค้นหาพอดี ไม่เว้นระยะ ใช้เส้นขอบของช่องค้นหาเป็นเส้นคั่นเส้นเดียว ฝั่งที่ต่อกันเป็นมุมเหลี่ยม กว้างเท่าช่องพอดี
ที่ว่างข้างล่างไม่พอ กางขึ้นข้างบน แล้วต่อกันแบบเดียวกันกลับด้าน (`search-system` ข้อ 14.5)

```tsx
// ช่องค้นหา — components/ui/SearchBox.tsx รับ join
borderRadius: join === "bottom" ? "12px 12px 0 0" : join === "top" ? "0 0 12px 12px" : 12,

// กรอบรายการ
<div ref={panelRef} role="listbox" aria-label="ผู้ป่วยที่ค้นเจอ"
  style={{
    position: "absolute", left: 0, width: "100%",
    zIndex: Z.menu, background: "#fff", border: "1px solid var(--line)",
    boxShadow: "0 8px 30px rgba(122,45,80,.14)", overflow: "hidden",
    ...(place.up
      ? { bottom: "100%", borderBottom: "none", borderRadius: "12px 12px 0 0" }
      : { top: "100%", borderTop: "none", borderRadius: "0 0 12px 12px" }),
    maxHeight: place.max,
  }}>
  <div ref={listRef} onMouseLeave={() => setHi(-1)}
    style={{ maxHeight: Math.max(120, place.max - 8), overflowY: "auto", overscrollBehavior: "contain" }}>
    {/* แถวผู้ป่วย · ข้อความสถานะ · วิธีใช้ท้ายรายการ */}
  </div>
</div>
```

```ts
const place = useDropPlacement(showing, wrapRef, panelRef);   // วัดที่ว่างจริงทุกครั้งที่กาง → place.up · place.max
useClickOutside(showing, wrapRef, close);                       // คลิกข้างนอกปิด
useEscClose(showing, close);                                    // Esc ปิด
useLockPageScroll(showing, listRef);                            // หน้าเพจห้ามเลื่อนตอนกาง แต่ในรายการเลื่อนได้
```

## 16. แถวผู้ป่วย

```tsx
<button key={p.patient_id} ref={(el) => { itemRefs.current[i] = el; }}
  type="button" role="option" aria-selected={hi === i}
  onMouseEnter={() => setHi(i)} onClick={() => openFile(p)}
  style={{
    position: "relative",
    display: "flex", alignItems: "baseline", gap: 14, width: "100%", textAlign: "start",
    border: "none", borderTop: i > 0 ? "1px solid var(--line)" : "none",
    cursor: "pointer", padding: "8px 12px 8px 28px",
    background: hi === i ? "var(--rose50)" : "transparent",
  }}>
  {/* ลูกศร ข้อ 17 */}
  <span className="th" style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>
    <ไฮไลต์ ข้อความ={ชื่อเว้นวรรค(p)} คำ={used} กติกาผู้ป่วย />
    {p.indication && (
      <span style={{ display: "block", fontSize: 12, fontWeight: 400, color: "var(--soft)" }}>{p.indication}</span>
    )}
  </span>
  <span className="num" style={{ fontSize: 12.5, color: "var(--soft)", whiteSpace: "nowrap" }}>
    HN <ไฮไลต์ ข้อความ={p.hn} คำ={used} กติกาผู้ป่วย />
  </span>
</button>
```

| ส่วน | ค่า |
|---|---|
| ชื่อ | 13.5px หนา 600 เว้นวรรคคำนำหน้า (ข้อ 27) ไฮไลต์ |
| ข้อบ่งใช้ | บรรทัดใต้ชื่อ 12px สีจาง (ข้อ 30) |
| HN | ชิดขวา 12.5px สีจาง ไม่ตัดบรรทัด มีคำว่า `HN` นำหน้า ไฮไลต์ด้วย |
| แถวที่ชี้ | พื้น `var(--rose50)` |
| เส้นแบ่งแถว | จาง `1px solid var(--line)` คนแรกไม่มีเส้นข้างบน |
| ที่เว้นซ้าย | 28 จองไว้ให้ลูกศรทุกแถว |

🔴 **สั่ง `border: "none"` ก่อน แล้วค่อยวาดเส้นแบ่งแถว** กลับลำดับแล้วเส้นหายทั้งรายการ (`search-system` กับดักที่ ②)
**สีแถวที่ชี้ต้องหายเมื่อเมาส์ออกนอกกรอบ** `onMouseLeave={() => setHi(-1)}` อยู่ที่กล่องรายการ ไม่ใช่ที่แถว

## 17. ลูกศรชี้แถวที่เลือก ชื่อไม่ขยับ

ลูกศรใช้ทรงบั้งคู่

```tsx
<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--rose600)"
  strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"
  style={{ position: "absolute", insetInlineStart: 9, top: 13, visibility: hi === i ? "visible" : "hidden" }}>
  <path d="M5 5l7 7-7 7M12 5l7 7-7 7" />
</svg>
```

🔑 วางลอยในที่เว้นซ้าย 28 ที่จองไว้ทุกแถว และซ่อนด้วย `visibility` ไม่ใช่ถอดออก ลูกศรโผล่หรือหาย ชื่อจึงอยู่ที่เดิมเสมอ

## 18. แป้นพิมพ์ ลูกศร Enter Esc

```ts
const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    setOpen(true);
    setHi((h) => moveHi(h, e.key === "ArrowDown" ? 1 : -1, rows.length));
    return;
  }
  if (e.key === "Enter") {
    e.preventDefault();
    if (hi >= 0 && rows[hi]) openFile(rows[hi]);   // ชี้ใครอยู่ = เปิดแฟ้มคนนั้น
    else goRegistry();                            // ยังไม่ชี้ใคร = ไปหน้าทะเบียนแล้วกรองด้วยคำนี้ (ข้อ 22)
  }
};

/* ลูกศรเลื่อนเกินขอบกรอบ กรอบต้องเลื่อนตาม (search-system ข้อ 15) */
useEffect(() => {
  if (hi >= 0) itemRefs.current[hi]?.scrollIntoView({ block: "nearest" });
}, [hi]);
```

```js
// lib/drugSearch.js — ลูกศรวนรอบ ยังไม่ชี้ใคร กดขึ้น = ไปตัวสุดท้าย
export function moveHi(current, delta, total) {
  if (!total || total < 1) return -1;
  if (current < 0) return delta > 0 ? 0 : total - 1;
  let next = current + delta;
  if (next < 0) next = total - 1;
  if (next >= total) next = 0;
  return next;
}
```

| ปุ่ม | ทำอะไร |
|---|---|
| ลูกศรลง ขึ้น | เลื่อนแถวที่ชี้ วนรอบ กรอบเลื่อนตาม |
| Enter ตอนชี้ใครอยู่ | เปิดแฟ้มคนนั้น |
| Enter ตอนยังไม่ชี้ใคร | ไปหน้าทะเบียนแล้วกรองด้วยคำนี้ |
| Esc · คลิกข้างนอก | ปิดรายการ คำค้นยังอยู่ในช่อง |

## 19. คลิกกลับเข้าช่อง รายการกลับมา

ค้นแล้วคลิกที่อื่นของเว็บ รายการปิด · คลิกกลับเข้าช่องค้นหา รายการต้องกลับมา

```ts
const close = () => { setOpen(false); setHi(-1); };
const reopen = () => { if (q.trim()) setOpen(true); };   // ผูกกับ onFocus และ onClick ของกล่องนอก
const reset = () => { close(); setQ(""); setFound(null); setState("idle"); seq.current++; };
```

🔑 กลับมาด้วยผลค้นเดิม ไม่ค้นใหม่ · กด Tab กลับเข้าช่องก็กลับมาเหมือนคลิก
🔑 ปิดแค่ซ่อนรายการ คำค้นยังค้างในช่อง · ล้างทั้งหมด (`reset`) เฉพาะตอนเปิดแฟ้มหรือไปหน้าทะเบียนแล้ว

## 20. วิธีใช้ท้ายรายการ 2 บรรทัด

ต้องสอนเรื่องลูกศรด้วย ใช้ข้อความสองบรรทัดตามโค้ดข้างล่าง

```tsx
{state === "ok" && rows.length > 0 && (
  <div className="hint" style={{ padding: "7px 12px", borderTop: "1px solid var(--line)", lineHeight: 1.7, fontSize: 12 }}>
    <div><ปุ่มแป้น>↑</ปุ่มแป้น> <ปุ่มแป้น>↓</ปุ่มแป้น> เลือกผู้ป่วย แล้วกด <ปุ่มแป้น>Enter</ปุ่มแป้น> เพื่อเปิดแฟ้ม</div>
    <div>สามารถกด <ปุ่มแป้น>Enter</ปุ่มแป้น> เพื่อดูรายชื่อทั้งหมดในหน้าทะเบียน</div>
  </div>
)}

/** ปุ่มบนแป้นพิมพ์ในคำอธิบาย วาดเป็นกรอบเล็กให้ตาแยกออกจากตัวหนังสือ */
function ปุ่มแป้น({ children }: { children: string }) {
  return (
    <kbd style={{ fontFamily: "inherit", fontSize: 11.5, lineHeight: 1.4, color: "var(--ink)",
      border: "1px solid var(--line)", borderRadius: 5, padding: "0 5px", background: "var(--paper)" }}>
      {children}
    </kbd>
  );
}
```

🔴 ไม่เกิน 2 บรรทัด และแต่ละบรรทัดต้องไม่ตกบรรทัดในกรอบกว้าง 320 · แก้คำเมื่อไหร่ต้องเปิดดูด้วยตาว่ายังอยู่บรรทัดเดียว

## 21. เปิดแฟ้มด้วยรหัสภายใน

```ts
const openFile = (p: Row) => {
  reset();
  router.push(`/patients/${encodeURIComponent(p.patient_id)}`);
};
```

🔴 **ห้ามใช้ HN ในที่อยู่เว็บ** ใช้ `patient_id` ซึ่งเป็นรหัสภายในของแถว

---

# ➡️ ส่วนที่ 4 · ส่งคำค้นต่อไปหน้าทะเบียน

```ts
const goRegistry = () => {
  const key = (found?.swapped ? found.used : raw).trim();
  if (!key) return;
  reset();
  if (pathname === "/patients") {                                   // ข้อ 23
    window.dispatchEvent(new CustomEvent(PATIENT_SEARCH_EVENT, { detail: key }));
    return;
  }
  try {
    sessionStorage.setItem("wf_search", key);                       // ข้อ 22
  } catch {
    // ที่เก็บของแท็บใช้ไม่ได้ (โหมดส่วนตัวบางตัว) ยังพาไปหน้าทะเบียนได้ แค่ไม่ได้เติมคำค้นให้
  }
  router.push("/patients");
};
```

## 22. อยู่หน้าอื่น — ฝากในที่เก็บของแท็บ หยิบแล้วล้างทันที

หน้าทะเบียนหยิบของฝากในตัวจับที่ทำงานก่อนจอวาด แล้วล้างทิ้งทันที กลับเข้าหน้านี้รอบหน้าจะได้ไม่เจอคำค้นเก่าค้าง

```ts
// app/patients/page.tsx
} = usePatientPage(PER_PAGE, { handoff: true });

useLayoutEffect(() => {
  let next: { q: string; band: CountKey } | undefined;
  try {
    const fromChart = sessionStorage.getItem("wf_band");
    const fromTop = sessionStorage.getItem("wf_search");
    sessionStorage.removeItem("wf_band");
    sessionStorage.removeItem("wf_search");
    /* ...กลุ่มจากกราฟมาก่อน ตรวจชื่อกลุ่มแล้ว... */
    else if (fromTop) next = { q: fromTop, band: "all" };
  } catch {
    // ที่เก็บของแท็บใช้ไม่ได้ ก็แค่ไม่มีคำค้นตั้งต้น
  }
  startWith(next);   // 🔴 ต้องเรียกทุกทาง แม้ไม่มีของฝาก ตารางรอสัญญาณนี้ก่อนยิงรอบแรก
}, [startWith]);
```

🔴 **หน้าที่รับของฝากห้ามยิงรอบแรกจนกว่าจะหยิบของฝากเสร็จ** (`handoff: true` ใน `usePatientPage`)
   ไม่งั้นตารางขึ้นผู้ป่วยทั้งหมดแวบหนึ่งก่อนเหลือคนที่ค้น
🔑 ใช้ที่เก็บของแท็บ (sessionStorage) ไม่ใช่ที่อยู่เว็บ เพราะคำค้นอาจเป็น HN และหยิบแล้วล้างทันที
🔑 คำค้นจากแถบบนตั้งกลุ่มเป็น `ทั้งหมด` เสมอ

## 23. อยู่หน้าทะเบียนอยู่แล้ว — ส่งเป็นข่าว

เปิดหน้าทะเบียนอยู่แล้ว ต้องส่งคำค้นเป็นข่าว ไม่ใช่ฝากในที่เก็บของแท็บ
เพราะหน้าไม่ได้เปิดใหม่ ของฝากในที่เก็บของแท็บจึงไม่ถูกหยิบ พิมพ์ค้นบนแถบบนแล้วจะไม่เกิดอะไร

```ts
// components/shell/PatientSearch.tsx
export const PATIENT_SEARCH_EVENT = "wf-patient-search";

// app/patients/page.tsx — ตัวตั้งคำค้นเก็บในตัวอ้างอิง ได้ตัวล่าสุดเสมอโดยไม่ต้องผูกตัวฟังใหม่
const ตั้งคำค้น = useRef<(term: string) => void>(() => {});
useEffect(() => {
  ตั้งคำค้น.current = (term) => { changeBand("all"); changeQ(term); };
});
useEffect(() => {
  const ฟัง = (e: Event) => {
    const term = (e as CustomEvent<unknown>).detail;
    if (typeof term === "string" && term.trim()) ตั้งคำค้น.current(term.trim());
  };
  window.addEventListener(PATIENT_SEARCH_EVENT, ฟัง);
  return () => window.removeEventListener(PATIENT_SEARCH_EVENT, ฟัง);
}, []);
```

🔴 ตรวจชนิดของข่าวก่อนใช้ (`typeof term === "string"`) ของที่ไม่ใช่ข้อความทิ้งไป

---

