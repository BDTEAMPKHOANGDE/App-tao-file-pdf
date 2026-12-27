// Đọc file PDF bảng giá (dạng bảng xuất từ Excel) và tách thành nhóm hàng, sản phẩm, ảnh.
window.QuoteParser = (() => {
  let S = 4; // độ phân giải khi cắt ảnh (4 = 288 dpi); trang khổ lớn (A1…) dùng thấp hơn để điện thoại không hết bộ nhớ
  const nfc = s => (s || '').normalize('NFC');
  const clean = s => nfc(s).replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\s+([,.:;])/g, '$1').trim();
  const mul = (m, n) => [m[0]*n[0]+m[2]*n[1], m[1]*n[0]+m[3]*n[1], m[0]*n[2]+m[2]*n[3], m[1]*n[2]+m[3]*n[3], m[0]*n[4]+m[2]*n[5]+m[4], m[1]*n[4]+m[3]*n[5]+m[5]];
  const ap = (m, x, y) => [m[0]*x+m[2]*y+m[4], m[1]*x+m[3]*y+m[5]];
  const lum = c => {
    if (!c) return 0;
    if (typeof c === 'string') { const h = c.replace('#', ''); return 0.299*parseInt(h.slice(0,2),16)+0.587*parseInt(h.slice(2,4),16)+0.114*parseInt(h.slice(4,6),16); }
    return 0.299*c[0]+0.587*c[1]+0.114*c[2];
  };

  async function scanOps(page, vt) {
    const OPS = pdfjsLib.OPS;
    const ol = await page.getOperatorList();
    const segs = [], imgs = [];
    let ctm = vt.slice(), stack = [], stroke = [0,0,0], fill = [0,0,0], path = [];
    const fillThin = () => {
      if (lum(fill) >= 200 || !path.length) return;
      const xs = path.flatMap(s => [s[0][0], s[1][0]]), ys = path.flatMap(s => [s[0][1], s[1][1]]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      if (y1 - y0 <= 2.5 && x1 - x0 > 5) segs.push([x0, (y0+y1)/2, x1, (y0+y1)/2]);
      else if (x1 - x0 <= 2.5 && y1 - y0 > 5) segs.push([(x0+x1)/2, y0, (x0+x1)/2, y1]);
    };
    for (let i = 0; i < ol.fnArray.length; i++) {
      const fn = ol.fnArray[i], a = ol.argsArray[i];
      switch (fn) {
        case OPS.save: stack.push([ctm, stroke, fill]); break;
        case OPS.restore: if (stack.length) [ctm, stroke, fill] = stack.pop(); break;
        case OPS.transform: ctm = mul(ctm, a); break;
        case OPS.paintFormXObjectBegin: stack.push([ctm, stroke, fill]); if (a && a[0]) ctm = mul(ctm, a[0]); break;
        case OPS.paintFormXObjectEnd: if (stack.length) [ctm, stroke, fill] = stack.pop(); break;
        case OPS.setStrokeRGBColor: stroke = a && a.length === 1 ? a[0] : a; break;
        case OPS.setFillRGBColor: fill = a && a.length === 1 ? a[0] : a; break;
        case OPS.constructPath: {
          path = [];
          const ops = a[0], co = a[1];
          let k = 0, cur = null, start = null;
          for (const op of ops) {
            if (op === OPS.moveTo) { cur = ap(ctm, co[k], co[k+1]); start = cur; k += 2; }
            else if (op === OPS.lineTo) { const p = ap(ctm, co[k], co[k+1]); k += 2; if (cur) path.push([cur, p]); cur = p; }
            else if (op === OPS.rectangle) {
              const x = co[k], y = co[k+1], w = co[k+2], h = co[k+3]; k += 4;
              const p = [[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(q => ap(ctm, q[0], q[1]));
              path.push([p[0],p[1]],[p[1],p[2]],[p[2],p[3]],[p[3],p[0]]); cur = start = p[0];
            }
            else if (op === OPS.curveTo) { k += 6; cur = ap(ctm, co[k-2], co[k-1]); }
            else if (op === OPS.curveTo2 || op === OPS.curveTo3) { k += 4; cur = ap(ctm, co[k-2], co[k-1]); }
            else if (op === OPS.closePath) { if (cur && start) path.push([cur, start]); cur = start; }
          }
          break;
        }
        case OPS.stroke: case OPS.closeStroke: case OPS.fillStroke: case OPS.eoFillStroke:
        case OPS.closeFillStroke: case OPS.closeEOFillStroke:
          if (lum(stroke) < 200) path.forEach(s => segs.push([s[0][0], s[0][1], s[1][0], s[1][1]]));
          if (fn !== OPS.stroke && fn !== OPS.closeStroke) fillThin();
          path = []; break;
        case OPS.fill: case OPS.eoFill: fillThin(); path = []; break;
        case OPS.endPath: path = []; break;
        case OPS.paintImageXObject: case OPS.paintJpegXObject: case OPS.paintInlineImageXObject: case OPS.paintImageXObjectRepeat: {
          const p = [[0,0],[1,0],[1,1],[0,1]].map(q => ap(ctm, q[0], q[1]));
          const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
          const r = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
          r.id = typeof a[0] === 'string' ? a[0] : null; r.inl = typeof a[0] === 'object' ? a[0] : null;
          if (r.x1 - r.x0 > 8 && r.y1 - r.y0 > 8) imgs.push(r);
          break;
        }
      }
    }
    return { segs, imgs };
  }

  function group(L) {
    L.sort((p, q) => p.c - q.c);
    const out = [];
    for (const l of L) {
      let g = out[out.length - 1];
      if (!g || l.c - g.c > 1.2) { g = { c: l.c, iv: [] }; out.push(g); }
      g.iv.push([l.a, l.b]);
    }
    for (const g of out) {
      g.iv.sort((p, q) => p[0] - q[0]);
      const m = [];
      for (const iv of g.iv) { const t = m[m.length - 1]; if (t && iv[0] <= t[1] + 2.5) t[1] = Math.max(t[1], iv[1]); else m.push(iv.slice()); }
      g.iv = m;
    }
    return out;
  }
  const cover = (g, a, b) => g.iv.reduce((s, [p, q]) => s + Math.max(0, Math.min(b, q) - Math.max(a, p)), 0);

  function joinLines(items) {
    const its = items.slice().sort((p, q) => p.yb - q.yb || p.x - q.x);
    const lines = [];
    for (const t of its) {
      const l = lines.find(l => Math.abs(l.yb - t.yb) < 0.45 * Math.max(l.fs, t.fs));
      if (l) l.items.push(t); else lines.push({ yb: t.yb, fs: t.fs, items: [t] });
    }
    return lines.map(l => {
      l.items.sort((p, q) => p.x - q.x);
      let s = '', prev = null;
      for (const t of l.items) { s += prev && t.x - prev.x1 > 0.2 * t.fs && !/\s$/.test(s) ? ' ' + t.s : t.s; prev = t; }
      return s.trim();
    }).filter(Boolean);
  }
  const textOf = items => clean(joinLines(items).join(' '));

  // Làm nét ảnh (unsharp mask nhẹ): ảnh gốc trong file bảng giá thường nhỏ, cắt ra bị mờ
  function sharpen(ctx, w, h, amt = 0.7) {
    if (w < 3 || h < 3) return;
    const id = ctx.getImageData(0, 0, w, h), d = id.data, src = new Uint8ClampedArray(d);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const j = i + c;
        const blur = (src[j - 4] + src[j + 4] + src[j - w * 4] + src[j + w * 4] + src[j]) / 5;
        d[j] = src[j] + amt * (src[j] - blur);
      }
    }
    ctx.putImageData(id, 0, 0);
  }

  // Cắt một vùng ảnh từ trang đã vẽ, bỏ khoảng trắng thừa
  function crop(cv, r, opts = {}) {
    const x0 = Math.max(0, Math.floor(r.x0 * S)), y0 = Math.max(0, Math.floor(r.y0 * S));
    const x1 = Math.min(cv.width, Math.ceil(r.x1 * S)), y1 = Math.min(cv.height, Math.ceil(r.y1 * S));
    let w = x1 - x0, h = y1 - y0;
    if (w < 12 || h < 12) return null;
    const ctx = cv.getContext('2d');
    let bx0 = 0, by0 = 0, bx1 = w, by1 = h;
    if (opts.trim !== false) {
      const d = ctx.getImageData(x0, y0, w, h).data;
      bx0 = w; by0 = h; bx1 = 0; by1 = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i] < 242 || d[i+1] < 242 || d[i+2] < 242) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
      }
      if (bx1 - bx0 < 10 || by1 - by0 < 10) return null;
      bx0 = Math.max(0, bx0 - 3); by0 = Math.max(0, by0 - 3); bx1 = Math.min(w, bx1 + 4); by1 = Math.min(h, by1 + 4);
    }
    const cw = bx1 - bx0, ch = by1 - by0;
    const max = opts.max || 1000, k = Math.min(1, max / Math.max(cw, ch));
    const o = document.createElement('canvas');
    o.width = Math.round(cw * k); o.height = Math.round(ch * k);
    const oc = o.getContext('2d');
    oc.fillStyle = '#fff'; oc.fillRect(0, 0, o.width, o.height);
    oc.imageSmoothingQuality = 'high';
    oc.drawImage(cv, x0 + bx0, y0 + by0, cw, ch, 0, 0, o.width, o.height);
    sharpen(oc, o.width, o.height);
    const url = o.toDataURL('image/jpeg', 0.93);
    o.width = o.height = 0;
    return { url, w: Math.round(cw * k), h: Math.round(ch * k) };
  }

  const isPrice = s => /\d{1,3}([.,]\d{3})+|\d{4,}|\d+\s*K\b/i.test(s);
  const VAT = /\(?\s*(GI[ÁA]\s*(Đ[ÃA]\s*|CH[ƯU]A\s*)?BAO\s*G[ỒO]M|C[ÓO]|KH[ÔO]NG)\s*VAT\s*\)?/iu;
  const PH = /H[ÌI]NH\s*[ẢA]NH\s*\d*/giu; // chữ "HÌNH ẢNH 1" để sẵn trong ô ảnh
  const fixSt = s => s.replace(/^H[ÉÊE]T\b/iu, 'HẾT');
  // ảnh nằm trong ô: tâm ảnh trong ô, hoặc ảnh dài phủ qua nhiều ô (cắt theo từng ô)
  const inBox = (r, a) => {
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    if (cx >= a.x0 && cx < a.x1 && cy > a.y0 && cy < a.y1) return true;
    const ix = Math.min(r.x1, a.x1) - Math.max(r.x0, a.x0), iy = Math.min(r.y1, a.y1) - Math.max(r.y0, a.y0);
    return ix >= 0.6 * Math.min(a.x1 - a.x0, r.x1 - r.x0) && iy >= 0.6 * Math.min(a.y1 - a.y0, r.y1 - r.y0);
  };

  function splitName(raw) {
    const m = raw.match(VAT);
    let vat = null, name = raw;
    if (m) { vat = /CH[ƯU]A|KH[ÔO]NG/i.test(m[0]) ? 'no' : 'yes'; name = raw.replace(VAT, ' '); }
    name = clean(name.replace(/\(\s*\)/g, '')).replace(/[(\s]+$/, '');
    return { name, vat };
  }

  // ---- Trang dạng tờ rơi / catalog (không có bảng): tên sản phẩm, thông số, "GIÁ BÁN : 15.000", ảnh bên cạnh ----
  const PRICE_LINE = /GI[ÁA]\s*(B[ÁA]N|BU[ÔO]N|S[ỈI]|L[ẺE]|Đ[ẠA]I\s*L[ÝY])?\s*[:：]\s*([\d.,]{4,}\s*(đ|vn[đd]|k)?)/iu;
  function lineObjs(items) {
    const its = items.slice().sort((p, q) => p.yb - q.yb || p.x - q.x);
    const lines = [];
    for (const t of its) {
      const l = lines.find(l => Math.abs(l.yb - t.yb) < 0.45 * Math.max(l.fs, t.fs));
      if (l) { l.items.push(t); l.fs = Math.max(l.fs, t.fs); } else lines.push({ yb: t.yb, fs: t.fs, items: [t] });
    }
    return lines.map(l => {
      l.items.sort((p, q) => p.x - q.x);
      let s = '', prev = null;
      for (const t of l.items) { s += prev && t.x - prev.x1 > 0.2 * t.fs && !/\s$/.test(s) ? ' ' + t.s : t.s; prev = t; }
      return { s: clean(s.replace(/^[•●▪◦·\-–*]+\s*/, '')), yb: l.yb, fs: l.fs, top: l.yb - l.fs, x0: l.items[0].x, x1: Math.max(...l.items.map(t => t.x1)) };
    }).filter(l => l.s).sort((p, q) => p.yb - q.yb);
  }
  const isFlyer = texts => {
    const ls = lineObjs(texts);
    return ls.some(l => PRICE_LINE.test(l.s)) && !ls.some(l => /^STT\b/i.test(l.s) || /\bSTT\b.*T[ÊE]N/i.test(l.s));
  };
  function flyer(texts, imgs, cv, vp1, out, section, cur) {
    const ls = lineObjs(texts), H = vp1.height;
    const pi = ls.map((l, i) => PRICE_LINE.test(l.s) ? i : -1).filter(i => i >= 0);
    let head = null, from = 0;
    if (ls.length && ls[0].top < H * 0.1 && pi[0] > 0 && !PRICE_LINE.test(ls[0].s)) { head = ls[0].s.toUpperCase(); from = 1; }
    const foot = ls.slice(pi[pi.length - 1] + 1).map(l => l.s).filter(t => t.length > 8);
    if (foot.length && !out.notes.includes(foot[0]) && out.notes.length < 1) out.notes.push(foot[0]);
    const sec = section(head || (cur ? cur.name : 'SẢN PHẨM'));
    let prevY = from ? ls[0].yb + ls[0].fs * 0.3 : 0;
    const used = new Set();
    for (const k of pi) {
      const pl = ls[k];
      const band = ls.slice(from, k).filter(l => l.yb > prevY - 0.1 && !/^TH[ÔO]NG\s*S[ỐO]/iu.test(l.s));
      from = k + 1;
      const m = pl.s.match(PRICE_LINE);
      const nameL = band[0];
      const y0 = nameL ? nameL.top - pl.fs : prevY, y1 = pl.yb + pl.fs;
      prevY = pl.yb + pl.fs * 0.3;
      if (!nameL) continue;
      const desc = band.slice(1).map(l => l.s.replace(/\s*:\s*$/, '')).filter(Boolean);
      // ảnh: ảnh nằm cùng hàng với khối chữ này nhiều nhất
      const cand = imgs.map((r, i) => ({ r, i, ov: Math.min(r.y1, y1) - Math.max(r.y0, y0) }))
        .filter(c => !used.has(c.i) && c.ov > 0.4 * Math.min(c.r.y1 - c.r.y0, y1 - y0))
        .sort((p, q) => q.ov * (q.r.x1 - q.r.x0) - p.ov * (p.r.x1 - p.r.x0));
      // lấy hết ảnh của sản phẩm: ảnh to nhất trước, các ảnh còn lại theo thứ tự trên xuống, trái sang
      const pics = [];
      const take = cand.filter(c => c.ov > 0.5 * Math.min(c.r.y1 - c.r.y0, y1 - y0));
      const ord = take.slice(0, 1).concat(take.slice(1).sort((p, q) => p.r.y0 - q.r.y0 || p.r.x0 - q.r.x0));
      for (const c of ord) {
        used.add(c.i);
        const r = { x0: Math.max(0, c.r.x0), y0: Math.max(0, c.r.y0), x1: Math.min(vp1.width, c.r.x1), y1: Math.min(H, c.r.y1) };
        const im = crop(cv, r, { max: 900 });
        if (im) pics.push(im);
      }
      const { name, vat } = splitName(nameL.s);
      const no = sec.items.filter(x => x.type === 'product').length + 1;
      sec.items.push({ type: 'product', no: String(no), name, vat, pics, desc: desc.join(' · '),
        variants: [{ label: '', price: clean(m[2]).replace(/,/g, '.'), status: '' }] });
    }
  }

  // ---- Tự chia nhóm theo loại hàng khi file gộp nhiều loại vào một nhóm ----
  const plain = s => nfc(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase();
  const CATS = [
    ['SẠC DỰ PHÒNG', /^(SAC DU PHONG|SDP|PIN DU PHONG)\b/],
    ['BỘ SẠC', /^BO SAC\b/],
    ['CỦ SẠC', /^CU SAC\b/],
    ['CÁP SẠC', /^(CAP SAC|CAP)\b/],
    ['TAI NGHE', /^(TAI NGHE|AIRPODS?)\b/],
    ['LOA', /^LOA\b/],
    ['ĐỒNG HỒ', /^DONG HO\b/],
    ['CƯỜNG LỰC', /^(CUONG LUC|KINH CUONG LUC)\b/],
    ['ỐP LƯNG', /^OP LUNG\b/],
  ];
  const catOf = name => { const p = plain(name).trim(); const c = CATS.find(c => c[1].test(p)); return c ? c[0] : null; };
  function autoGroup(out) {
    const res = [];
    for (const sec of out.sections) {
      const pn = plain(sec.name);
      const own = CATS.filter(c => pn.includes(plain(c[0])));
      const prods = sec.items.filter(i => i.type === 'product');
      const kinds = new Set(prods.map(i => catOf(i.name)).filter(Boolean));
      // chỉ chia khi tên nhóm nói đúng 1 loại mà trong nhóm có hàng loại khác
      if (own.length !== 1 || /[-+&,\/]|KHAC/.test(pn) || kinds.size < 2) { res.push(sec); continue; }
      const ownName = own[0][0], parts = new Map();
      const at = pn.indexOf(plain(ownName));
      const nameFor = k => k === ownName ? sec.name : sec.name.slice(0, at) + k + sec.name.slice(at + ownName.length);
      let last = sec.name;
      for (const it of sec.items) {
        const k = it.type === 'product' ? catOf(it.name) : null;
        const n = k ? nameFor(k) : last;
        last = n;
        if (!parts.has(n)) parts.set(n, []);
        parts.get(n).push(it);
      }
      for (const [name, items] of parts) res.push({ name, items });
    }
    // nhóm trùng tên thì nối lại
    const m = [];
    for (const s of res) { const t = m.find(x => x.name === s.name); if (t) t.items.push(...s.items); else m.push(s); }
    out.sections = m;
  }


  // ---------- File "Bảng gửi nhà phân phối" (do app hoặc em làm sẵn): đọc lại nguyên như cũ ----------
  const sq = s => s.replace(/\s+/g, '');
  async function isNppDoc(pdf) {
    let all = '';
    for (let i = 1; i <= Math.min(2, pdf.numPages); i++) { const tc = await (await pdf.getPage(i)).getTextContent(); all += tc.items.map(t => nfc(t.str)).join('|'); }
    all = sq(all);
    return /BẢNGGIÁNHÀPHÂNPHỐI|Tàiliệudànhriêngcho/.test(all) || (/NHÀPHÂNPHỐI/.test(all) && /Mãtàiliệu/.test(all));
  }
  // ảnh gốc nhúng trong file (không vẽ lại trang, nên không dính số thứ tự, chữ đè lên ảnh)
  async function rawImage(page, r) {
    let o = r.inl;
    if (!o && r.id) o = await new Promise(ok => {
      const st = r.id.startsWith('g_') ? page.commonObjs : page.objs;
      try { st.get(r.id, ok); } catch (e) { ok(null); }
      setTimeout(() => ok(null), 4000);
    });
    if (!o || !o.width) return null;
    const c = document.createElement('canvas'); c.width = o.width; c.height = o.height;
    const x = c.getContext('2d');
    if (o.bitmap) x.drawImage(o.bitmap, 0, 0);
    else if (o.data) {
      const id = x.createImageData(o.width, o.height), d = id.data, s = o.data, n = o.width * o.height;
      if (o.kind === 3) d.set(s.subarray(0, n * 4));
      else if (o.kind === 2) for (let i = 0; i < n; i++) { d[i*4] = s[i*3]; d[i*4+1] = s[i*3+1]; d[i*4+2] = s[i*3+2]; d[i*4+3] = 255; }
      else return null;
      x.putImageData(id, 0, 0);
    } else return null;
    // nền trong suốt thành trắng
    const o2 = document.createElement('canvas'), k = Math.min(1, 1400 / Math.max(c.width, c.height));
    o2.width = Math.round(c.width * k); o2.height = Math.round(c.height * k);
    const g = o2.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, o2.width, o2.height);
    g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o2.width, o2.height);
    const url = o2.toDataURL('image/jpeg', 0.93), w = o2.width, h = o2.height;
    c.width = c.height = o2.width = o2.height = 0;
    return { url, w, h, nowm: true };
  }
  const isUp = s => s === s.toUpperCase() && /[A-ZĐÀ-Ỹ]{2}/.test(s);
  const PRICE_N = /^\d{1,3}(\.\d{3})+$|^\d{4,}$/;
  function nppInfo(texts, info, W) {
    const all = texts.map(t => sq(t.s)).join('|');
    for (const t of texts) {
      let m;
      if ((m = t.s.match(/^Tài liệu dành riêng cho\s+(.+?)\s*·\s*Vui lòng/))) info.partner = m[1].trim();
      if ((m = t.s.match(/^Gọi\s+([\d .]{8,})$/))) info.phone = m[1].replace(/\D/g, '');
      if ((m = t.s.match(/^Zalo\s+([\d .]{8,})$/))) info.zalo = m[1].replace(/\D/g, '');
      if ((m = t.s.match(/^Bản riêng\s*·\s*(\S+)/))) info.code = m[1];
    }
    if (/Mãtàiliệu/.test(all)) { // trang bìa
      const near = (lab) => { const a = texts.find(t => sq(t.s) === lab); if (!a) return '';
        const b = texts.filter(t => Math.abs(t.x - a.x) < 3 && t.yb > a.yb + 2 && t.yb < a.yb + 25).sort((p, q) => p.yb - q.yb)[0]; return b ? b.s.trim() : ''; };
      info.date = near('Ápdụngtừ') || info.date;
      const big = texts.find(t => sq(t.s) === 'NHÀPHÂNPHỐI');
      if (big) { const sub = texts.filter(t => t.yb > big.yb + 5 && t.yb < big.yb + 60 && t.fs >= 8.5 && t.fs < 14).sort((p, q) => p.yb - q.yb)[0]; if (sub) info.sub = sub.s.trim(); }
      return 'cover';
    }
    if (/Chínhsách/.test(all) && /TRIỆU/.test(all)) { // trang chiết khấu
      const lv = texts.filter(t => /^[\d.,]+\s*TRIỆU$/.test(t.s.trim())).sort((p, q) => p.yb - q.yb);
      const pc = texts.filter(t => /^\d+([.,]\d+)?$/.test(t.s.trim()) && t.fs >= 20).sort((p, q) => p.yb - q.yb);
      info.tiers = lv.map((t, i) => [Number(t.s.replace(/TRIỆU/, '').trim().replace(',', '.')), pc[i] ? Number(pc[i].s.trim().replace(',', '.')) : 0]);
      return 'policy';
    }
    return /GIÁSỈ/.test(all) ? 'products' : 'other';
  }
  async function nppPage(page, texts, imgs, W, H, out, info, st) {
    // mỗi sản phẩm: dòng loại nhỏ in hoa, ngay dưới là tên to
    const cards = [];
    for (const c of texts) {
      if (!(c.fs >= 5.8 && c.fs <= 7.2 && isUp(c.s))) continue;
      const code = texts.find(t => t !== c && t.fs >= 10.5 && Math.abs(t.x - c.x) < 2.5 && t.yb > c.yb + 8 && t.yb < c.yb + 22 && !PRICE_N.test(t.s.trim()));
      if (code) cards.push({ cat: c, code });
    }
    cards.sort((p, q) => p.cat.yb - q.cat.yb);
    if (!cards.length) return;
    // tên nhóm ở đầu trang (trang đầu nhóm chữ to hơn, có "NHÓM 1" phía trên)
    const inCard = new Set(cards.flatMap(c => [c.cat, c.code]));
    const heads = texts.filter(t => !inCard.has(t) && t.fs >= 8.7 && t.fs <= 14 && t.yb > 50 && t.yb < H - 40 && isUp(t.s) && t.x < W * 0.2).sort((p, q) => p.yb - q.yb);
    st.maxCards = Math.max(st.maxCards || 0, cards.length);
    const used = new Set();
    const footY = Math.min(...texts.filter(t => /^(Gọi|Zalo)\s+[\d .]{8,}$/.test(t.s.trim())).map(t => t.yb - 12), H - 30);
    // vùng chữ của từng thẻ: từ dòng loại tới trước dòng loại của thẻ sau
    cards.forEach((cd, i) => { cd.y0 = cd.cat.yb - cd.cat.fs; cd.y1 = i + 1 < cards.length ? cards[i+1].cat.yb - cards[i+1].cat.fs : footY; });
    cards.forEach(cd => { cd.t = texts.filter(t => t.yb > cd.y0 && t.yb <= cd.y1 && t.yb < footY && !heads.includes(t)); });
    // ranh giới ảnh: ngay sau dòng chữ cuối của thẻ trước
    cards.forEach((cd, i) => {
      const prev = cards[i-1];
      const last = prev ? prev.t.filter(t => !/^\d{2,3}$/.test(t.s.trim())).map(t => t.yb) : [];
      cd.b0 = prev ? Math.max(prev.code.yb, ...last) + 2 : Math.max(55, ...heads.filter(h => h.yb < cd.cat.yb).map(h => h.yb + 4));
    });
    const block = texts.filter(t => /^GIÁSỈ$/.test(sq(t.s)) || PRICE_N.test(t.s.trim()) || cards.some(c => c.code === t));
    for (let i = 0; i < cards.length; i++) {
      const cd = cards[i], next = cards[i+1];
      const head = heads.filter(h => h.yb < cd.cat.yb).pop();
      const gname = head ? head.s.trim() : (st.cur || 'SẢN PHẨM');
      st.cur = gname;
      let sec = out.sections.find(s => s.name === gname); if (!sec) { sec = { name: gname, items: [] }; out.sections.push(sec); }
      const tx = cd.t.filter(t => t.yb > cd.code.yb + 1);
      const price = tx.filter(t => PRICE_N.test(t.s.trim()) && t.fs >= 14).sort((p, q) => q.fs - p.fs)[0];
      const tag = texts.find(t => /^\d{2,3}$/.test(t.s.trim()) && t.fs >= 6 && t.fs <= 8.5 && t.yb > cd.b0 - 2 && t.yb < (next ? next.b0 : footY) && !used.has(t));
      if (tag) used.add(tag);
      const colL = tx.find(t => sq(t.s) === 'MÀUSẮC');
      const colors = colL ? tx.filter(t => t !== colL && Math.abs(t.yb - colL.yb) < 2 && t.x > colL.x).map(t => t.s.trim()).join(' ') : '';
      const pack = tx.find(t => /đồng hồ\s*\+/i.test(t.s));
      const vat = tx.some(t => /gồm VAT/i.test(t.s));
      const specs = tx.filter(t => t !== price && t !== colL && t !== pack && t !== tag && !(colL && Math.abs(t.yb - colL.yb) < 2)
        && t.fs >= 6.2 && t.fs <= 8 && !/^GIÁSỈ$|^đ$/.test(sq(t.s)) && !/gồm VAT/i.test(t.s) && !/^\d{1,3}$/.test(t.s.trim()))
        .sort((p, q) => Math.round(p.x / 40) - Math.round(q.x / 40) || p.yb - q.yb).map(t => t.s.trim());
      // ảnh của thẻ: tâm nằm trong vùng thẻ, bỏ biểu tượng nhỏ, nền trang, ô giá
      const b1 = next ? next.b0 : footY;
      const mine = imgs.filter(r => {
        const cy = (r.y0 + r.y1) / 2, w = r.x1 - r.x0, h = r.y1 - r.y0;
        if (cy <= cd.b0 || cy > b1 || w < 30 || h < 30) return false;
        if (w > W * 0.92 && h > H * 0.6) return false; // nền trang
        return !block.some(t => { const tx0 = (t.x + t.x1) / 2; return tx0 > r.x0 && tx0 < r.x1 && t.cy > r.y0 && t.cy < r.y1; });
      });
      mine.sort((p, q) => (q.x1 - q.x0) * (q.y1 - q.y0) - (p.x1 - p.x0) * (p.y1 - p.y0));
      const rest = mine.slice(1).sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0);
      const pics = [];
      for (const r of [...mine.slice(0, 1), ...rest]) { const im = await rawImage(page, r); if (im) pics.push(im); }
      sec.items.push({ type: 'product', no: tag ? tag.s.trim() : String(sec.items.length + 1), name: cd.code.s.trim(), cat: cd.cat.s.trim(), vat, pics,
        desc: specs.join(' · '), colors: colors, pack: pack ? pack.s.trim() : '', variants: [{ label: '', price: price ? price.s.trim() : '', status: '' }] });
    }
  }

  // ---------- File "Bảng giá thường" do app tạo: đọc lại tên, mô tả, giá, tình trạng, ảnh ----------
  const ST_W = /^(Còn hàng|Còn|Còn ít|Hết hàng|Hết)$/;
  const PRICE_D = /^\d{1,3}(\.\d{3})+\s*đ$|^\d{4,}\s*đ$/;
  function stdCover(texts, info) {
    const mm = texts.find(t => sq(t.s) === 'Mụclục' && t.fs >= 13);
    const top = texts.filter(t => !mm || t.yb < mm.yb - 10).sort((p, q) => p.yb - q.yb);
    const cnt = top.find(t => /sản phẩm · \d+ nhóm hàng$/.test(t.s));
    info.title = top.filter(t => t.fs >= 16).map(t => t.s.trim()).join(' ');
    info.subtitle = top.filter(t => t.fs >= 10.5 && t.fs < 16 && !/^(Gọi|Zalo)\s/.test(t.s)).map(t => t.s.trim()).join(' ');
    info.note = top.filter(t => t.fs >= 8.5 && t.fs < 10.5 && t !== cnt && (!cnt || t.yb < cnt.yb) && !/^(Gọi|Zalo)\s/.test(t.s)).map(t => t.s.trim()).join(' ');
    for (const t of texts) { let m;
      if ((m = t.s.trim().match(/^Gọi\s+([\d .]{8,})$/))) info.phone = m[1].replace(/\D/g, '');
      if ((m = t.s.trim().match(/^Zalo\s+([\d .]{8,})$/))) info.zalo = m[1].replace(/\D/g, ''); }
  }
  async function stdPage(page, texts, imgs, W, H, out, st) {
    const footY = Math.min(...texts.filter(t => /^(Gọi|Zalo)\s+[\d .]{8,}$/.test(t.s.trim())).map(t => t.yb - 12), H - 20);
    // tên nhóm: dòng in hoa có "18 sản phẩm" ở cuối cùng dòng
    const cnts = texts.filter(t => /^\d+ sản phẩm$/.test(t.s.trim()));
    const nav0 = texts.find(t => sq(t.s) === 'Mụclục' && t.fs < 8);
    const navY = nav0 ? Math.max(...texts.filter(t => Math.abs(t.fs - nav0.fs) < 0.2 && t.yb < nav0.yb + 90).map(t => t.yb)) : 0; // thanh thư mục ở đầu trang
    // nhóm không có sản phẩm (ví dụ cường lực): tên to ở đầu trang, không có số sản phẩm
    const heads = texts.filter(t => isUp(t.s) && t.x < W * 0.2 && t.yb < footY && t.yb > navY
      && (cnts.some(c => Math.abs(c.yb - t.yb) < 3 && c.x > t.x1) || (t.fs >= 12.6 && t.yb < navY + 65))).sort((p, q) => p.yb - q.yb);
    const body = texts.filter(t => t.yb > navY + 8 && t.yb < footY && !heads.includes(t) && !cnts.includes(t));
    // tên sản phẩm (có thể xuống 2 dòng)
    const nm = body.filter(t => t.fs >= 10.9 && t.fs <= 12.3 && !PRICE_D.test(t.s.trim())).sort((p, q) => p.yb - q.yb);
    const cards = [];
    for (const t of nm) {
      const c = cards[cards.length - 1];
      if (c && Math.abs(t.x - c.lines[0].x) < 2 && t.yb - c.lines[c.lines.length - 1].yb < 16) c.lines.push(t); else cards.push({ lines: [t] });
    }
    cards.forEach((cd, i) => { cd.n0 = cd.lines[0].yb; cd.n1 = cd.lines[cd.lines.length - 1].yb; });
    cards.forEach((cd, i) => { const nx = cards[i+1]; cd.t = body.filter(t => t.yb > cd.n1 + 1 && t.yb < (nx ? nx.n0 - 1 : footY) && !(t.fs >= 7.6 && t.fs <= 8.4 && /^\d{1,4}$/.test(t.s.trim()))); });
    cards.forEach((cd, i) => { const pv = cards[i-1];
      cd.b0 = pv ? Math.max(pv.n1, ...pv.t.map(t => t.yb)) + 2 : Math.max(navY + 8, ...heads.filter(h => h.yb < cd.n0).map(h => h.yb + 4)); });
    const textIn = r => body.some(t => (t.fs >= 9 && !/^\d{1,4}$/.test(t.s.trim())) && (t.x + t.x1) / 2 > r.x0 && (t.x + t.x1) / 2 < r.x1 && t.cy > r.y0 && t.cy < r.y1);
    const usedImg = new Set();
    const nameX = Math.min(...cards.map(c => c.lines[0].x), 1e9);
    const picsIn = async (y0, y1, s0, s1) => {
      // ảnh nằm bên trái chữ (khổ A4): theo dòng tên; ảnh nằm trên chữ (khổ điện thoại): theo khoảng giữa hai thẻ
      const inside = r => { if (r.x1 < nameX - 2 && s0 != null) return r.y0 >= s0 && r.y0 < s1; const cy = (r.y0 + r.y1) / 2; return cy > y0 && cy <= y1; };
      const mine = imgs.filter(r => { return !usedImg.has(r) && inside(r) && r.x1 - r.x0 >= 30 && r.y1 - r.y0 >= 30 && !(r.x1 - r.x0 > W * 0.92 && r.y1 - r.y0 > H * 0.6) && !textIn(r); });
      mine.forEach(r => usedImg.add(r));
      mine.sort((p, q) => (q.x1 - q.x0) * (q.y1 - q.y0) - (p.x1 - p.x0) * (p.y1 - p.y0));
      const rest = mine.slice(1).sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0), res = [];
      for (const r of [...mine.slice(0, 1), ...rest]) { const im = await rawImage(page, r); if (im) res.push({ im, r }); }
      return res;
    };
    const secOf = y => {
      const h = heads.filter(h => h.yb < y).pop();
      if (h) st.cur = h.s.trim();
      const name = st.cur || 'SẢN PHẨM';
      let sec = out.sections.find(s => s.name === name); if (!sec) { sec = { name, items: [] }; out.sections.push(sec); }
      return sec;
    };
    if (!cards.length) { // trang chỉ có ảnh (ví dụ bảng cường lực, ảnh anh thêm)
      for (const { im, r } of await picsIn(navY, footY)) secOf(r.y0).items.push({ type: 'pic', img: im, wide: r.x1 - r.x0 > W * 0.6 });
      return;
    }
    for (let i = 0; i < cards.length; i++) {
      const cd = cards[i], nx = cards[i+1], sec = secOf(cd.n0);
      const tx = cd.t, name = cd.lines.map(t => t.s.trim()).join(' ');
      const tag = texts.find(t => t.fs >= 7.6 && t.fs <= 9.5 && /^\d{1,4}$/.test(t.s.trim()) && t.yb > cd.b0 - 2 && t.yb < cd.n0);
      const vatT = tx.find(t => /gồm VAT$/.test(t.s.trim()));
      const vat = vatT ? (/chưa/i.test(vatT.s) ? 'no' : 'yes') : null;
      const one = tx.find(t => sq(t.s) === 'Giábuôn');
      const rowsP = tx.filter(t => PRICE_D.test(t.s.trim()) && t.fs >= 10).sort((p, q) => p.yb - q.yb);
      const firstY = Math.min(one ? one.yb : 1e9, ...rowsP.map(t => t.yb - 4));
      const same = (a, y) => Math.abs(a.yb - y) < 2.5;
      const variants = [];
      for (const pr of rowsP) {
        const row = tx.filter(t => t !== pr && same(t, pr.yb) || (one && t !== pr && Math.abs(t.yb - pr.yb) < 6 && ST_W.test(t.s.trim())));
        const stt = row.find(t => ST_W.test(t.s.trim()));
        const sale = row.find(t => sq(t.s) === 'SALE'), old = row.find(t => PRICE_D.test(t.s.trim()) && t.fs < pr.fs - 1);
        const label = one ? '' : row.filter(t => t !== stt && t !== sale && t !== old && t.x < pr.x && !PRICE_D.test(t.s.trim())).map(t => t.s.trim()).join(' ');
        const n = pr.s.replace(/\s*đ$/, '').trim();
        const status = stt ? stt.s.trim().replace(/^Còn$/, 'Còn hàng').replace(/^Hết$/, 'Hết hàng') : '';
        variants.push({ label, price: sale && old ? old.s.replace(/\s*đ$/, '').trim() + ' SALE ' + n : n, status });
      }
      const desc = tx.filter(t => t.yb < firstY - 1 && t.fs >= 8.5 && t.fs <= 9.6 && t !== vatT && !/^(Hàng mới|Tăng giá|Giảm giá|Mới hết hàng)$/.test(t.s.trim()))
        .sort((p, q) => p.yb - q.yb || p.x - q.x).map(t => t.s.trim()).join(' ').replace(/\s+/g, ' ');
      const b1 = nx ? nx.b0 : footY;
      const got = await picsIn(cd.b0, b1, cd.n0 - 14, nx ? nx.n0 - 14 : footY);
      if (!variants.length && !desc) { // tên nhóm ảnh (ví dụ cường lực) rồi tới ảnh
        sec.items.push({ type: 'title', text: name });
        for (const { im, r } of got) sec.items.push({ type: 'pic', img: im, wide: r.x1 - r.x0 > W * 0.6 });
        continue;
      }
      sec.items.push({ type: 'product', no: tag ? tag.s.trim() : String(sec.items.filter(x => x.type === 'product').length + 1), name, vat, pics: got.map(g => g.im), desc,
        variants: variants.length ? variants : [{ label: '', price: '', status: '' }] });
    }
  }

  async function parse(file, onProgress) {
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise;
    const out = { title: '', notes: [], sections: [], pages: pdf.numPages };
    let cur = null, nst = null;
    const carry = {};
    let sst = null;
    if (await isNppDoc(pdf)) { nst = {}; out.nppInfo = {}; }
    else { try { const md = await pdf.getMetadata(); if (md && md.info && md.info.Creator === 'Sắp xếp bảng giá') { sst = {}; out.stdInfo = {}; } } catch (e) {} }
    const section = name => {
      if (cur && cur.name === name) return cur;
      cur = out.sections.find(s => s.name === name) || null;
      if (!cur) { cur = { name, items: [] }; out.sections.push(cur); }
      return cur;
    };
    for (let pn = 1; pn <= pdf.numPages; pn++) {
      onProgress && onProgress(pn, pdf.numPages);
      const page = await pdf.getPage(pn);
      const vp1 = page.getViewport({ scale: 1 });
      const vt = vp1.transform;
      const { segs, imgs } = await scanOps(page, vt);
      const tc = await page.getTextContent();
      const texts = [];
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;
        const m = mul(vt, it.transform);
        const fs = Math.hypot(m[2], m[3]) || 10;
        texts.push({ s: nfc(it.str), x: m[4], x1: m[4] + it.width * Math.hypot(vt[0], vt[1]), yb: m[5], fs, cy: m[5] - fs * 0.35 });
      }
      if (nst) {
        const kind = nppInfo(texts, out.nppInfo, vp1.width);
        if (kind === 'products') await nppPage(page, texts, imgs, vp1.width, vp1.height, out, out.nppInfo, nst);
        page.cleanup(); continue;
      }
      if (sst) {
        const all = sq(texts.map(t => t.s).join('|'));
        if (pn === 1 && /Bấmvàotênnhómhàng/.test(all)) stdCover(texts, out.stdInfo);
        else if (!/HƯỚNGDẪNSỬDỤNGFILETHÔNGMINH/.test(all) || /Giábuôn/.test(all)) await stdPage(page, texts, imgs, vp1.width, vp1.height, out, sst);
        page.cleanup(); continue;
      }
      // vẽ trang để cắt ảnh
      S = Math.min(4, Math.sqrt(14e6 / (vp1.width * vp1.height)));
      const vp = page.getViewport({ scale: S });
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;

      if (isFlyer(texts)) {
        flyer(texts, imgs, cv, vp1, out, section, cur);
        cv.width = cv.height = 0; page.cleanup(); continue;
      }
      const H = [], V = [];
      for (const [x0, y0, x1, y1] of segs) {
        if (Math.abs(y1 - y0) < 0.6 && Math.abs(x1 - x0) > 1) H.push({ c: (y0+y1)/2, a: Math.min(x0,x1), b: Math.max(x0,x1) });
        else if (Math.abs(x1 - x0) < 0.6 && Math.abs(y1 - y0) > 1) V.push({ c: (x0+x1)/2, a: Math.min(y0,y1), b: Math.max(y0,y1) });
      }
      const HG = group(H), VG = group(V).filter(g => cover(g, -1e9, 1e9) > 15);
      if (!VG.length || !HG.length) {
        // không có bảng: giữ nguyên trang dạng ảnh
        const im = crop(cv, { x0: 0, y0: 0, x1: vp1.width, y1: vp1.height }, { max: 1800 });
        if (im) section(cur ? cur.name : 'Khác').items.push({ type: 'block', img: im });
        cv.width = cv.height = 0; continue;
      }
      const left = Math.min(...VG.map(g => g.c)), right = Math.max(...VG.map(g => g.c));
      const rows = HG.filter(g => cover(g, left, right) >= 0.96 * (right - left)).map(g => g.c);
      let seenContent = false, block = null;
      const flushBlock = () => {
        if (!block) return;
        // bảng phụ (ví dụ cường lực): tách đôi theo đường kẻ giữa để in to gấp đôi, dễ đọc trên điện thoại
        const b = block; block = null;
        const hgt = b.y1 - b.y0 - 2, mid = (left + right) / 2, tw = right - left;
        const full = VG.filter(g => Math.abs(g.c - mid) < tw * 0.15 && cover(g, b.y0 + 1, b.y1 - 1) >= 0.9 * hgt).map(g => g.c)
          .sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid)).slice(0, 1);
        const xe = [left, ...full, right];
        const sec = section(cur ? cur.name : 'Khác');
        // mỗi cột: tên sản phẩm đứng trước ảnh của nó; tên ở cuối cột chuyển sang cùng cột trang sau
        for (let j = 0; j + 1 < xe.length; j++) {
          const hx0 = xe[j], hx1 = xe[j+1], inH = x => x >= hx0 && x < hx1;
          for (const band of b.bands) {
            const ht = textOf(texts.filter(t => inH((t.x + t.x1) / 2) && t.cy > band.y0 && t.cy < band.y1));
            const hi = imgs.filter(r => inH((r.x0 + r.x1) / 2) && (r.y0 + r.y1) / 2 > band.y0 && (r.y0 + r.y1) / 2 < band.y1)
              .sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0);
            const isWide = r => (r.x1 - r.x0) > 0.42 * (hx1 - hx0);
            hi.sort((p, q) => isWide(q) - isWide(p)); // bảng đời máy trước, ảnh sản phẩm xếp cặp phía sau
            if (hi.length) {
              if (carry[j]) { sec.items.push({ type: 'title', text: carry[j] }); carry[j] = ''; }
              for (const r of hi) {
                const im = crop(cv, { x0: Math.max(r.x0, hx0 + 1), x1: Math.min(r.x1, hx1 - 1), y0: Math.max(r.y0, band.y0 + 1), y1: Math.min(r.y1, band.y1 - 1) }, { max: 1400 });
                if (im && im.h >= im.w * 0.12) sec.items.push({ type: 'pic', img: im, wide: (r.x1 - r.x0) > 0.42 * (hx1 - hx0) });
              }
            } else if (ht && !/H[ÌI]NH\s*[ẢA]NH|GI[ÁA]\s*BU[ÔO]N|T[ÌI]NH\s*TR[ẠA]NG|^STT\b/iu.test(ht)) {
              if (carry[j]) sec.items.push({ type: 'title', text: carry[j] });
              carry[j] = ht;
            }
          }
        }
      };
      for (let i = 0; i + 1 < rows.length; i++) {
        const y0 = rows[i], y1 = rows[i+1];
        if (y1 - y0 < 4) continue;
        const bt = texts.filter(t => t.cy > y0 && t.cy < y1 && (t.x + t.x1) / 2 > left && (t.x + t.x1) / 2 < right);
        const bi = imgs.filter(r => inBox(r, { x0: -1e9, x1: 1e9, y0, y1 }));
        const biC = imgs.filter(r => (r.y0 + r.y1) / 2 > y0 && (r.y0 + r.y1) / 2 < y1); // ảnh có tâm trong dòng
        const seps = VG.filter(g => g.c > left + 2 && g.c < right - 2 && cover(g, y0, y1) >= 0.35 * (y1 - y0)).map(g => g.c);
        const edges = [left, ...seps, right];
        const all = textOf(bt);
        if (!seps.length && !biC.length) { // dòng tiêu đề
          flushBlock();
          if (!all) continue;
          if (!out.title) { out.title = all; continue; }
          if (all === out.title) continue;
          if (!seenContent) section(all);
          else if (!out.notes.includes(all)) out.notes.push(all);
          continue;
        }
        const colOf = x => { for (let j = 0; j + 1 < edges.length; j++) if (x >= edges[j] && x < edges[j+1]) return j; return -1; };
        const col0 = textOf(bt.filter(t => colOf((t.x + t.x1) / 2) === 0));
        if (/^\d{1,4}$/.test(col0) && edges.length >= 4) {
          flushBlock(); seenContent = true;
          // sản phẩm
          const cols = [];
          for (let j = 0; j + 1 < edges.length; j++) {
            const a = edges[j], b = edges[j+1];
            const splits = HG.filter(g => g.c > y0 + 2 && g.c < y1 - 2 && cover(g, a + 1, b - 1) >= 0.9 * (b - a - 2)).map(g => g.c);
            const ce = [y0, ...splits, y1];
            const cells = [];
            for (let k = 0; k + 1 < ce.length; k++) {
              const c = { x0: a, x1: b, y0: ce[k], y1: ce[k+1] };
              c.texts = bt.filter(t => { const cx = (t.x + t.x1) / 2; return cx >= a && cx < b && t.cy > c.y0 && t.cy < c.y1; });
              c.text = clean(textOf(c.texts).replace(PH, ' '));
              c.imgs = bi.filter(r => inBox(r, c));
              cells.push(c);
            }
            const tl = cells.reduce((s, c) => s + c.text.length, 0), ic = cells.reduce((s, c) => s + c.imgs.length, 0);
            // ảnh có tâm trong cột: cột ảnh. Ảnh rộng phủ cả dòng (trang chụp lại): chỉ nhận cột không có chữ
            const icC = bi.filter(r => { const cx = (r.x0 + r.x1) / 2; return cx >= a && cx < b; }).length;
            cols.push({ j, cells, tl, ic, img: j >= 1 && ic > 0 && (icC > 0 ? tl < 6 : tl === 0) });
          }
          const nameCol = cols[1].img ? null : cols[1];
          const rest = cols.filter(c => c.j >= 2 && !c.img);
          let pi = -1;
          for (let k = rest.length - 1; k >= 0; k--) if (rest[k].cells.some(c => isPrice(c.text))) { pi = k; break; }
          const priceCol = pi >= 0 ? rest[pi] : null;
          const statusCol = pi >= 0 && rest[pi+1] ? rest[pi+1] : null;
          const detailCols = pi >= 0 ? rest.slice(0, pi) : rest;
          const at = (col, yc) => col && col.cells.find(c => yc >= c.y0 && yc <= c.y1);
          const base = priceCol ? priceCol.cells.filter(c => c.text || priceCol.cells.length === 1) : [{ y0, y1, text: '' }];
          const shared = [];
          const variants = base.map(pc => {
            const yc = (pc.y0 + pc.y1) / 2;
            const det = [];
            for (const dc of detailCols) {
              const c = at(dc, yc);
              if (!c || !c.text) continue;
              const isShared = base.length > 1 && base.every(o => at(dc, (o.y0 + o.y1) / 2) === c);
              if (isShared) { if (!shared.includes(c.text)) shared.push(c.text); } else det.push(c.text);
            }
            const st = at(statusCol, yc);
            return { label: det.join(' · '), price: clean(pc.text), status: st ? fixSt(st.text) : '' };
          });
          const { name, vat } = splitName(nameCol ? nameCol.cells.map(c => c.text).filter(Boolean).join(' ') : '');
          const pics = [];
          for (const c of cols.filter(c => c.img)) for (const cell of c.cells) {
            for (const r of cell.imgs.slice().sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0)) {
              const im = crop(cv, { x0: Math.max(r.x0, cell.x0 + 1), y0: Math.max(r.y0, cell.y0 + 1), x1: Math.min(r.x1, cell.x1 - 1), y1: Math.min(r.y1, cell.y1 - 1) });
              if (im) pics.push(im);
            }
          }
          const p = { type: 'product', no: col0, name, vat, pics, desc: '', variants };
          if (variants.length === 1) { p.desc = [...shared, variants[0].label].filter(Boolean).join(' · '); variants[0].label = ''; }
          else p.desc = shared.join(' · ');
          section(cur ? cur.name : 'Sản phẩm').items.push(p);
          continue;
        }
        if (/\bSTT\b|TÊN SẢN PHẨM|TÊN SP/i.test(all) && !biC.length) { flushBlock(); continue; } // dòng tên cột
        // phần khác (ví dụ bảng cường lực): giữ nguyên dạng ảnh
        seenContent = true;
        if (block && Math.abs(block.y1 - 1 - y0) < 1.5) block.y1 = y1 + 1;
        else { flushBlock(); block = { x0: left - 1, x1: right + 1, y0: y0 - 1, y1: y1 + 1, bands: [] }; }
        block.bands.push({ y0, y1, img: biC.length > 0 });
      }
      flushBlock();
      cv.width = cv.height = 0;
      page.cleanup();
    }
    for (const k in carry) if (carry[k] && cur) cur.items.push({ type: 'title', text: carry[k] });
    out.sections = out.sections.filter(s => s.items.length);
    if (nst) {
      out.nppInfo.style = nst.maxCards >= 3 ? 'v1' : 'v2';
      out.nppInfo.same = !!out.nppInfo.phone && out.nppInfo.phone === out.nppInfo.zalo;
      if (!out.nppInfo.tiers) out.nppInfo.tiers = [];
      out.title = 'BẢNG GIÁ NHÀ PHÂN PHỐI PICOM';
    } else if (sst) {
      out.title = out.stdInfo.title || '';
      if (out.stdInfo.subtitle) out.notes = [out.stdInfo.subtitle];
    } else autoGroup(out);
    if (!out.title && file.name) out.title = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim().toUpperCase();
    await pdf.destroy();
    return out;
  }
  return { parse, autoGroup, catOf };
})();
