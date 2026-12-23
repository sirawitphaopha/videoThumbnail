// วาดภาพก่อนกับหลังของ Rust จำลองเป็น SVG จากค่าที่หน้าจอส่งมา (BUGS ข้อ 1074) · รันในหน้าเว็บก่อน simPreview ห้ามอ้างของข้างนอก
// ขอบนอกสุดของเนื้อภาพเป็นเส้นชมพูหนาหนึ่งจุดภาพ ตัดพอดีจะเห็นเส้นครบสี่ด้าน ตัดเกินเส้นหาย ตัดขาดเห็นดำ
export function simDraw(S) {
  const EDGE = "#ff2d95";

  /** ภาพเต็มของต้นฉบับ รวมขอบดำ */
  function source({ frame, full: { w, h }, border, combed }) {
    const b = border ?? { top: 0, bottom: 0, left: 0, right: 0 },
      cw = w - b.left - b.right,
      ch = h - b.top - b.bottom,
      hue = (frame * 3) % 360,
      r = Math.min(cw, ch) * 0.16,
      x = b.left + cw * (0.25 + 0.5 * ((frame % 96) / 96)),
      y = b.top + ch * 0.42,
      size = Math.round(Math.min(cw, ch) * 0.07);
    const ball = (dx, fill) => `<circle cx="${x + dx}" cy="${y}" r="${r}" fill="${fill}"/>`;
    return `<rect width="${w}" height="${h}" fill="#000"/>
  <rect x="${b.left}" y="${b.top}" width="${cw}" height="${ch}" fill="url(#sky)"/>
  <rect x="${b.left}" y="${b.top + ch * 0.7}" width="${cw}" height="${ch * 0.3}" fill="hsl(${hue},35%,26%)"/>
  ${ball(0, `hsl(${(hue + 180) % 360},70%,62%)`)}${combed ? ball(size, "url(#comb)") : ""}
  <text x="${b.left + cw * 0.05}" y="${b.top + ch * 0.9}" font-family="Tahoma,sans-serif" font-size="${size}" fill="#fff">เฟรม ${frame}</text>
  <rect x="${b.left + 0.5}" y="${b.top + 0.5}" width="${cw - 1}" height="${ch - 1}" fill="none" stroke="${EDGE}" shape-rendering="crispEdges"/>`;
  }
  const defs = ({ frame }) => `<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${(frame * 3) % 360},55%,38%)"/><stop offset="1" stop-color="hsl(${(frame * 3 + 70) % 360},60%,66%)"/></linearGradient>
  <pattern id="comb" width="8" height="4" patternUnits="userSpaceOnUse"><rect width="8" height="2" fill="hsl(${(frame * 3 + 180) % 360},70%,62%)"/></pattern>
  </defs>`;
  const svg = (w, h, body) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
  const escape = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

  function after(d) {
    const { shape, rotate, flip, fit } = d,
      { full, cut, side, view, inner, size, pad, out } = shape,
      // ขนาดหลังหมุน
      w = side ? cut.h : cut.w,
      h = side ? cut.w : cut.h,
      turn = {
        0: "",
        90: `translate(${w} 0) rotate(90)`,
        180: `translate(${w} ${h}) rotate(180)`,
        270: `translate(0 ${h}) rotate(270)`,
      }[rotate],
      mirror = { "": "", h: `translate(${w} 0) scale(-1 1)`, v: `translate(0 ${h}) scale(1 -1)` }[flip],
      picture = `<g transform="${mirror} ${turn}"><svg width="${cut.w}" height="${cut.h}" viewBox="${cut.x} ${cut.y} ${cut.w} ${cut.h}">${source({ ...d, full })}</svg></g>`,
      place = (x, y, pw, ph, v, how = "none") =>
        `<svg x="${x}" y="${y}" width="${pw}" height="${ph}" viewBox="${v.x} ${v.y} ${v.w} ${v.h}" preserveAspectRatio="${how}">${picture}</svg>`,
      body = inner
        ? `${fit === "blur" ? `<g opacity="0.45">${place(pad.left, pad.top, size.w, size.h, view, "xMidYMid slice")}</g>` : ""}${place(pad.left + (size.w - inner.w) / 2, pad.top + (size.h - inner.h) / 2, inner.w, inner.h, view)}`
        : place(pad.left, pad.top, size.w, size.h, view),
      text = Math.max(14, Math.round(Math.min(out.w, out.h) * 0.032)),
      list = d.applied.map(
        (t, i) =>
          `<text x="${text}" y="${text * (2 + i * 1.4)}" font-family="Tahoma,sans-serif" font-size="${text}" fill="#ffe08a" stroke="#000" stroke-width="3" paint-order="stroke">${escape(t)}</text>`,
      ),
      burned = d.burn
        ? `<text x="${out.w / 2}" y="${out.h * 0.93}" text-anchor="middle" font-family="Tahoma,sans-serif" font-size="${text * 1.8}" fill="#fff" stroke="#000" stroke-width="6" paint-order="stroke">${escape(d.burn)}</text>`
        : "";
    const tone =
      d.gray || d.bright
        ? `<filter id="tone"><feColorMatrix type="saturate" values="${d.gray ? 0 : 1}"/><feComponentTransfer>${["R", "G", "B"].map((c) => `<feFunc${c} type="linear" slope="1" intercept="${Math.max(-0.4, Math.min(0.4, d.bright))}"/>`).join("")}</feComponentTransfer></filter>`
        : "";
    return svg(
      out.w,
      out.h,
      `${defs(d)}${tone}<rect width="${out.w}" height="${out.h}" fill="#000"/><g${tone ? ' filter="url(#tone)"' : ""}>${body}</g>${burned}${list.join("")}`,
    );
  }

  /** ที่อยู่ของภาพ kind คือ before หรือ after · ใช้ blob ไม่ใช่ที่อยู่เว็บที่ดักไว้ ดักแล้วเบราว์เซอร์ไม่จำภาพ ภาพกะพริบว่างทั้งที่โปรแกรมจริงไม่กะพริบ */
  S.drawPicture = (kind, d) => {
    const body = kind === "after" ? after(d) : svg(d.full.w, d.full.h, defs(d) + source(d));
    return URL.createObjectURL(new Blob([body], { type: "image/svg+xml" }));
  };
}
