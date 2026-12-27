// Bảng giá gửi nhà phân phối (bản riêng, tông đen vàng): dựng PDF ngay trên máy bằng jsPDF.
// window.NppBuilder.model(data, edits) -> danh sách nhóm/sản phẩm đã làm sạch (để sửa trong app)
// window.NppBuilder.build(model, opt)  -> Promise<{ blob, pages, products, sections }>
window.NppBuilder = (() => {
  const PT = 0.3528, W = 120, H = 250, M = 6;
  const C = {
    ink: '#121214', blk: '#0d0d10', g1: '#f6d98a', g2: '#d7a948', g3: '#a8771f', paper: '#f6f3ec', mute: '#6f6a60', line: '#e4ddcd',
    title: '#ebc56c', cream: '#e9e4d8', sand: '#bdb6a6', dim: '#9c9584', dark2: '#1a1405', white: '#ffffff'
  };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const fold = t => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
  const fmtN = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const pad2 = n => String(n).padStart(2, '0');
  const cap1 = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  // "15.000" -> 15000, "10K" -> 10000; chữ khác (Liên hệ…) -> null
  function toNum(s) {
    const t = String(s || '').trim().replace(/\s*(đ|vnđ|vnd)$/i, '');
    if (/^\d{1,3}([.,]\d{3})+$/.test(t) || /^\d+$/.test(t)) return Number(t.replace(/[.,]/g, ''));
    const k = t.match(/^(\d{1,4})\s*K$/i);
    return k ? Number(k[1]) * 1000 : null;
  }

  // ---------- Làm sạch dữ liệu từ file bảng giá ----------
  function cleanSpec(s) {
    s = s.trim().replace(/[:·,\s]+$/, '').trim()
      .replace(/cap cấp/g, 'cao cấp').replace(/(\d+)\s*mah/gi, (m, n) => fmtN(+n) + 'mAh')
      .replace(/pc \+ abs/i, 'PC + ABS').replace(/\babs\b/gi, 'ABS').replace(/\bgan\b/gi, 'GaN')
      .replace(/typec to typec/i, 'Type-C to Type-C').replace(/typec to lightning/i, 'Type-C to Lightning')
      .replace(/\bled\b/gi, 'LED').replace(/WIF[!iI]+\s*\+\s*LBS/gi, 'WiFi + LBS').replace(/WiFi\s*\+\s*LBS/gi, 'WiFi + LBS')
      .replace(/^wireless version v5\.3$/i, 'Kết nối không dây v5.3')
      .replace(/^Tích hợp 4in$/, 'Tích hợp 4 in 1').replace(/đeo cô$/, 'đeo cổ').replace(/đêm giờ/, 'đếm giờ')
      .replace(/^pin polymer$/i, 'Pin Polymer').replace(/,\s*/g, ', ');
    return cap1(s);
  }
  function shortName(n) {
    if (/ĐỒNG HỒ ĐỊNH VỊ/i.test(n)) return 'Đồng hồ định vị';
    let s = n.replace(/\(.*?\)/g, '').replace(/\bPICOM\b/gi, '').replace(/CHÍNH\s*HÃNG/gi, '').replace(/\s+/g, ' ').trim();
    s = cap1(s.toLowerCase()) || n;
    if (s.length > 22) s = s.slice(0, 22).replace(/\s+\S*$/, '');
    return s;
  }
  const isWatchGroup = n => /ĐỒNG HỒ/i.test(n);
  // tách "CÁP SẠC PICOM PC 01 IP" -> loại "CÁP SẠC PICOM", tên "PC 01 IP"
  function split(name, gname) {
    const m = name.match(/^(.*?\bPICOM)\s+(.*)$/i);
    if (m && m[1].trim().length > 5) return { cat: m[1].trim().toUpperCase(), code: m[2].replace(/TYPEC/g, 'TYPE-C') };
    return { cat: gname.replace(/\(.*?\)/g, '').replace(/CHÍNH\s*HÃNG/gi, '').trim().toUpperCase(), code: name.replace(/TYPEC/g, 'TYPE-C') };
  }

  function model(data, edits) {
    edits = edits || {};
    const seen = {}, groups = [];
    for (const s of data.sections || []) {
      const watchG = isWatchGroup(s.name);
      const g = { name: s.name, short: shortName(s.name), items: [] };
      for (const it of s.items) {
        if (it.type !== 'product') continue;
        const k0 = fold(it.name); seen[k0] = (seen[k0] || 0) + 1;
        const key = k0 + '#' + seen[k0];
        let specs = String(it.desc || '').split(/\s*·\s*/).map(cleanSpec).filter(Boolean);
        const pics = (it.pics || []).filter(x => x && x.url);
        const watch = watchG || pics.length >= 3;
        let p = { key, src: it, no: it.no, watch, pics, vat: !!it.vat, colors: '', pack: '' };
        if (watchG) {
          specs = specs.filter(x => {
            if (/^[A-ZĐÀ-Ỹ ]+(\/[A-ZĐÀ-Ỹ ]+)+$/.test(x.toUpperCase()) && x.includes('/') && x === x.toUpperCase()) {
              p.colors = x.split('/').map(c => cap1(c.trim().toLowerCase())).join(' · '); return false;
            }
            if (/ĐỒNG HỒ\s*\+/i.test(x)) { p.pack = cap1(x.replace(/^0(\d)/, '$1').replace(/\s*\+\s*/g, ' + ').toLowerCase()); return false; }
            return true;
          });
          p.cat = it.cat || s.name.replace(/\sVÀ\s/g, ' & ').toUpperCase();
          p.code = it.name.replace(/\b(plus|ultra|pro|max|mini|lite)\b/gi, w => cap1(w.toLowerCase()));
        } else Object.assign(p, it.cat ? { cat: it.cat, code: it.name } : split(it.name, s.name));
        if (it.colors) p.colors = it.colors;
        if (it.pack) p.pack = it.pack;
        p.specs = specs;
        p.variants = (it.variants || []).map(v => ({ label: v.label || '', price: v.price || '', out: /H[ẾE]T/i.test(v.status || '') }));
        if (!p.variants.length) p.variants = [{ label: '', price: '', out: false }];
        g.items.push(p);
      }
      // hai sản phẩm trùng tên trong nhóm (ví dụ PD03 10.000mAh và 20.000mAh): thêm dòng khác nhau vào tên
      const byCode = {};
      g.items.forEach(p => (byCode[p.code] = byCode[p.code] || []).push(p));
      for (const list of Object.values(byCode)) if (list.length > 1) for (const p of list) {
        const d = p.specs.find(x => list.some(q => q !== p && !q.specs.includes(x)));
        if (d) { p.code += ' · ' + d.replace(/^Dung lượng\s*/i, ''); p.specs = p.specs.filter(x => x !== d); }
      }
      if (g.items.length) groups.push(g);
    }
    // áp chỗ anh đã sửa
    for (const g of groups) for (const p of g.items) {
      p.orig = { cat: p.cat, code: p.code, specs: p.specs.slice(), price: p.variants[0].price, colors: p.colors, pack: p.pack };
      const e = edits[p.key]; if (!e) continue;
      if (e.cat != null) p.cat = e.cat;
      if (e.code != null) p.code = e.code;
      if (Array.isArray(e.specs)) p.specs = e.specs.slice();
      if (e.price != null && p.variants.length === 1) p.variants[0].price = e.price;
      if (e.colors != null) p.colors = e.colors;
      if (e.pack != null) p.pack = e.pack;
      if (e.hide) p.hide = true;
    }
    return { groups };
  }

  // ---------- Hình vẽ sẵn bằng canvas (biểu tượng, nền, logo) ----------
  const cache = new Map();
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const FONT = '"Be Vietnam Pro", system-ui, sans-serif';
  const ell = (cx, cy, rx, ry) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`;
  const ICONS = {
    phone: { fill: ['M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z'] },
    zalo: { fill: ['M12 3C6.5 3 2 6.9 2 11.6c0 2.7 1.5 5.1 3.8 6.7L5 21.5l3.6-1.9c1.1.3 2.2.5 3.4.5 5.5 0 10-3.9 10-8.6S17.5 3 12 3z'], text: ['Zalo', 12, 14.3, 6.2, '#0068ff'] },
    shield: { sw: 1.6, stroke: ['M12 2.8 4.5 5.6v6c0 4.6 3.1 8.4 7.5 9.6 4.4-1.2 7.5-5 7.5-9.6v-6z', 'm8.6 12 2.4 2.4 4.6-4.8'] },
    medal: { sw: 1.6, stroke: [ell(12, 10, 6.2, 6.2), 'm9.2 10 2 2 3.8-3.9', 'M8.3 15 7 21.5l5-2.4 5 2.4-1.3-6.5'] },
    truck: { sw: 1.6, stroke: ['M2.5 6.5h11v9.5h-11zM13.5 9.5h4l3.5 3.6v2.9h-7.5z'], dots: [[6.5, 17.5, 1.9], [17, 17.5, 1.9]] },
    heart: { sw: 1.6, stroke: ['M12 20.5s-8.5-5.1-8.5-11A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 8.5 2.9c0 5.9-8.5 11-8.5 11z'] },
    coins: { sw: 1.5, stroke: [ell(10, 6, 6.5, 2.6), 'M3.5 6v4c0 1.4 2.9 2.6 6.5 2.6s6.5-1.2 6.5-2.6V6M3.5 10v4c0 1.4 2.9 2.6 6.5 2.6M3.5 14v4c0 1.4 2.9 2.6 6.5 2.6', ell(16, 14.5, 5, 2.1), 'M11 14.5v3.6c0 1.2 2.2 2.1 5 2.1s5-.9 5-2.1v-3.6'] },
    lock: { sw: 1.8, stroke: ['M7 10.5h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z', 'M8 10.5V7.8a4 4 0 0 1 8 0v2.7'] },
  };
  function drawIcon(x, name, color, s, ox = 0, oy = 0, bg = C.blk) {
    const ic = ICONS[name];
    x.save(); x.translate(ox, oy); x.scale(s, s);
    x.lineJoin = 'round'; x.lineCap = 'round';
    for (const d of ic.fill || []) { x.fillStyle = color; x.fill(new Path2D(d)); }
    for (const d of ic.stroke || []) { x.strokeStyle = color; x.lineWidth = ic.sw; x.stroke(new Path2D(d)); }
    for (const [cx, cy, r] of ic.dots || []) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = bg; x.fill(); x.strokeStyle = color; x.lineWidth = ic.sw; x.stroke(); }
    if (ic.text) { const [t, tx, ty, fs, col] = ic.text; x.fillStyle = col; x.font = `700 ${fs}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(t, tx, ty); }
    x.restore();
  }
  function iconPng(name, color, bg) {
    const k = 'i' + name + color + bg;
    if (!cache.has(k)) { const c = canvas(96, 96); drawIcon(c.getContext('2d'), name, color, 4, 0, 0, bg); cache.set(k, c.toDataURL('image/png')); }
    return cache.get(k);
  }
  // dải vàng chéo 135 độ như thiết kế
  function goldJpg(w, h) {
    const k = 'g' + w.toFixed(1) + 'x' + h.toFixed(1);
    if (!cache.has(k)) {
      const s = 8, c = canvas(w * s, h * s), x = c.getContext('2d');
      const cx = c.width / 2, cy = c.height / 2, L = (c.width + c.height) / Math.SQRT2 / 2, d = L / Math.SQRT2;
      const gr = x.createLinearGradient(cx - d, cy - d, cx + d, cy + d);
      gr.addColorStop(0, '#f8e2a0'); gr.addColorStop(0.45, '#e0b456'); gr.addColorStop(1, '#b07e22');
      x.fillStyle = gr; x.fillRect(0, 0, c.width, c.height);
      cache.set(k, c.toDataURL('image/jpeg', 0.92));
    }
    return cache.get(k);
  }
  function coverJpg(flat) {
    const key = flat ? 'coverF' : 'cover';
    if (!cache.has(key)) {
      const s = 6, c = canvas(W * s, H * s), x = c.getContext('2d');
      x.fillStyle = flat ? '#0d0c0e' : '#08080a'; x.fillRect(0, 0, c.width, c.height);
      if (!flat) {
      // radial-gradient(120% 70% at 85% 0%, #3a2c10, #141210 42%, #08080a)
      const rx = 1.2 * c.width, ry = 0.7 * c.height;
      x.save(); x.translate(0.85 * c.width, 0); x.scale(1, ry / rx);
      const gr = x.createRadialGradient(0, 0, 0, 0, 0, rx);
      gr.addColorStop(0, '#3a2c10'); gr.addColorStop(0.42, '#141210'); gr.addColorStop(1, '#08080a');
      x.fillStyle = gr; x.fillRect(-rx * 2, -rx * 2, rx * 4, rx * 4); x.restore();
      }
      const ring = (r, lw, a) => { x.beginPath(); x.arc(105 * s, 105 * s, r * s, 0, 7); x.lineWidth = lw * s; x.strokeStyle = `rgba(224,180,86,${a})`; x.stroke(); };
      ring(45 - 0.175, 0.35, 0.25); ring(36 - 0.125, 0.25, 0.14);
      cache.set(key, c.toDataURL('image/jpeg', 0.9));
    }
    return cache.get(key);
  }
  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  async function logoPng(which, color, hpx) {
    const k = 'l' + which + color + hpx;
    if (!cache.has(k)) {
      const svg = PICOM_LOGO[which], vb = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/), r = vb[1] / vb[2];
      const w = Math.round(hpx * r);
      const src = svg.replace(/currentColor/g, color).replace('<svg ', `<svg width="${w}" height="${hpx}" `);
      const im = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src));
      const c = canvas(w, hpx); c.getContext('2d').drawImage(im, 0, 0, w, hpx);
      cache.set(k, { url: c.toDataURL('image/png'), r });
    }
    return cache.get(k);
  }
  // chữ có khoảng cách giữa các ký tự, vẽ bằng canvas (cho con dấu và khẩu hiệu nghiêng)
  function spaced(x, t, px, ls) { let w = 0; for (const ch of t) w += x.measureText(ch).width + ls; return w - ls; }
  function fillSpaced(x, t, px0, py, ls) { let px = px0; for (const ch of t) { x.fillText(ch, px, py); px += x.measureText(ch).width + ls; } }
  function stampPng() {
    if (!cache.has('stamp')) {
      const s = 14, fs = 5.8 * PT * s, ls = 0.12 * fs, t = 'BẢN RIÊNG · BẢO MẬT';
      const m = canvas(10, 10).getContext('2d'); m.font = `700 ${fs}px ${FONT}`;
      const tw = spaced(m, t, fs, ls), bw = 2 * s + 2.8 * s + 1.2 * s + tw, bh = 2.2 * s + fs * 1.25;
      const ang = -4 * Math.PI / 180, cw = Math.abs(bw * Math.cos(ang)) + Math.abs(bh * Math.sin(ang)) + 4, ch = Math.abs(bw * Math.sin(ang)) + Math.abs(bh * Math.cos(ang)) + 4;
      const c = canvas(cw, ch), x = c.getContext('2d');
      x.translate(c.width / 2, c.height / 2); x.rotate(ang); x.translate(-bw / 2, -bh / 2);
      x.strokeStyle = C.g2; x.lineWidth = 0.35 * s; x.beginPath(); x.roundRect ? x.roundRect(0, 0, bw, bh, s) : x.rect(0, 0, bw, bh); x.stroke();
      drawIcon(x, 'lock', C.g1, 2.8 * s / 24, 2 * s, (bh - 2.8 * s) / 2);
      x.fillStyle = C.g1; x.font = `700 ${fs}px ${FONT}`; x.textBaseline = 'middle';
      fillSpaced(x, t, 2 * s + 2.8 * s + 1.2 * s, bh / 2 + fs * 0.04, ls);
      cache.set('stamp', { url: c.toDataURL('image/png'), w: c.width / s, h: c.height / s });
    }
    return cache.get('stamp');
  }
  function sloganPng(t) {
    const k = 'sl' + t;
    if (!cache.has(k)) {
      const s = 14, fs = 10 * PT * s, m = canvas(10, 10).getContext('2d'); m.font = `italic 700 ${fs}px ${FONT}`;
      const c = canvas(m.measureText(t).width + fs * 0.4, fs * 1.4), x = c.getContext('2d');
      x.font = `italic 700 ${fs}px ${FONT}`; x.fillStyle = C.g1; x.textBaseline = 'middle'; x.fillText(t, fs * 0.15, c.height / 2);
      cache.set(k, { url: c.toDataURL('image/png'), w: c.width / s, h: c.height / s });
    }
    return cache.get(k);
  }

  // Ảnh sản phẩm cho kiểu "ảnh to": đưa nền xám/kem về trắng, cắt sát sản phẩm, mép mờ dần về trắng
  const LV = new Map();
  async function level(pic) {
    if (LV.has(pic.url)) return LV.get(pic.url);
    let r = pic;
    try {
      const im = await loadImg(pic.url);
      // bỏ dải màu đậm mỏng sát mép (vạch đỏ, chữ quảng cáo bị cắt dở của ảnh gốc)
      const W0 = im.naturalWidth, H0 = im.naturalHeight, c0 = canvas(W0, H0), x0 = c0.getContext('2d', { willReadFrequently: true });
      x0.fillStyle = '#fff'; x0.fillRect(0, 0, W0, H0); x0.drawImage(im, 0, 0);
      const d0 = x0.getImageData(0, 0, W0, H0).data, rs = new Float32Array(H0), cs = new Float32Array(W0);
      for (let k = 0, i = 0; k < W0 * H0; k++, i += 4) {
        if (Math.max(d0[i], d0[i + 1], d0[i + 2]) - Math.min(d0[i], d0[i + 1], d0[i + 2]) > 70) { rs[(k / W0) | 0] += 1 / W0; cs[k % W0] += 1 / H0; }
      }
      const edge = (prof, n, rev) => {
        const at = k => prof[rev ? n - 1 - k : k];
        let st = -1; for (let k = 0; k <= n * 0.05; k++) if (at(k) > 0.2) { st = k; break; }
        if (st < 0) return 0;
        let k = st; while (k < n && at(k) > 0.2) k++;
        return k - st > n * 0.06 ? 0 : k + 3;
      };
      const tT = edge(rs, H0, false), tB = H0 - edge(rs, H0, true), tL = edge(cs, W0, false), tR = W0 - edge(cs, W0, true);
      const Wd = Math.max(1, tR - tL), Hd = Math.max(1, tB - tT);
      const c = canvas(Wd, Hd), x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(c0, tL, tT, Wd, Hd, 0, 0, Wd, Hd); c0.width = c0.height = 0;
      const d = x.getImageData(0, 0, Wd, Hd), a = d.data;
      // màu nền = phân vị 60 của dải mép 6 điểm ảnh
      const ch = [[], [], []], B = Math.min(6, Math.floor(Math.min(Wd, Hd) / 4));
      for (let yy = 0; yy < Hd; yy++) for (let xx = 0; xx < Wd; xx++) {
        if (yy >= B && yy < Hd - B && xx >= B && xx < Wd - B) { xx = Wd - B - 1; continue; }
        const i = (yy * Wd + xx) * 4; ch[0].push(a[i]); ch[1].push(a[i + 1]); ch[2].push(a[i + 2]);
      }
      const bg = ch.map(v => { v.sort((p, q) => p - q); return Math.max(v[Math.floor(v.length * 0.6)] || 255, 120); });
      const lut = bg.map(b => { const t = new Uint8ClampedArray(256); for (let k = 0; k < 256; k++) t[k] = k * 255 / b; return t; });
      const colP = new Float32Array(Wd), rowP = new Float32Array(Hd), ink = new Uint8Array(Wd * Hd);
      for (let k = 0, i = 0; k < Wd * Hd; k++, i += 4) {
        a[i] = lut[0][a[i]]; a[i + 1] = lut[1][a[i + 1]]; a[i + 2] = lut[2][a[i + 2]];
        const yy = (k / Wd) | 0, xx = k - yy * Wd;
        if (Math.min(a[i], a[i + 1], a[i + 2]) < 200 && !(yy > Hd * 0.9 && xx > Wd * 0.55)) { ink[k] = 1; colP[xx]++; }
      }
      const seg = (prof, n, tot) => {
        const parts = []; for (let k = 0; k < n; k++) if (prof[k] / tot > 0.01) { const L = parts[parts.length - 1]; if (L && k - L[1] <= n * 0.025) L[1] = k; else parts.push([k, k]); }
        if (!parts.length) return null;
        const mass = parts.map(([p, q]) => { let s2 = 0; for (let k = p; k <= q; k++) s2 += prof[k]; return s2; }), all = mass.reduce((p, q) => p + q, 0);
        const keep = parts.filter((_, i) => mass[i] > all * 0.06); return keep.length ? [keep[0][0], keep[keep.length - 1][1]] : null;
      };
      const cols = seg(colP, Wd, Hd);
      let out = [0, 0, Wd, Hd];
      if (cols) {
        for (let k = 0; k < Wd * Hd; k++) if (ink[k]) { const xx = k % Wd; if (xx >= cols[0] && xx <= cols[1]) rowP[(k / Wd) | 0]++; }
        const rows = seg(rowP, Hd, Wd);
        if (rows) { const py = Hd * 0.04, px = Wd * 0.04; out = [Math.max(cols[0] - px, 0) | 0, Math.max(rows[0] - py, 0) | 0, Math.min(cols[1] + px, Wd) | 0, Math.min(rows[1] + py, Hd) | 0]; }
      }
      x.putImageData(d, 0, 0);
      const w2 = Math.max(1, out[2] - out[0]), h2 = Math.max(1, out[3] - out[1]);
      const c2 = canvas(w2, h2), x2 = c2.getContext('2d', { willReadFrequently: true });
      x2.drawImage(c, out[0], out[1], w2, h2, 0, 0, w2, h2);
      const e = x2.getImageData(0, 0, w2, h2), b2 = e.data, fy = h2 * 0.07, fx = w2 * 0.07;
      for (let yy = 0; yy < h2; yy++) for (let xx = 0; xx < w2; xx++) {
        const mm = Math.min(1, Math.min(yy, h2 - 1 - yy) / fy, Math.min(xx, w2 - 1 - xx) / fx);
        if (mm >= 1) continue;
        const i = (yy * w2 + xx) * 4; for (let q = 0; q < 3; q++) b2[i + q] = b2[i + q] * mm + 255 * (1 - mm);
      }
      x2.putImageData(e, 0, 0);
      r = { url: c2.toDataURL('image/jpeg', 0.93), w: w2, h: h2 };
      c.width = c.height = c2.width = c2.height = 0;
    } catch (e) { r = pic; }
    LV.set(pic.url, r);
    return r;
  }
  // ảnh cần làm sạch cho kiểu "ảnh to" (bỏ đồng hồ: ảnh chụp thật giữ nguyên)
  async function levelAll(m) {
    const map = new Map();
    for (const g of m.groups) for (const p of g.items) if (!p.hide && !p.watch && p.pics[0]) map.set(p.pics[0].url, { ...(await level(p.pics[0])), nowm: !!p.pics[0].nowm });
    return map;
  }

  async function build(m, opt) {
    opt = opt || {};
    if (document.fonts && document.fonts.load) {
      try { await Promise.all(['400', '600', '700', 'italic 700'].map(w => document.fonts.load(`${w} 20px "Be Vietnam Pro"`, 'BẢN Zalo'))); } catch (e) {}
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: [W, H], orientation: 'portrait', compress: true });
    doc.addFileToVFS('r.ttf', BVP.Regular); doc.addFont('r.ttf', 'R', 'normal');
    doc.addFileToVFS('s.ttf', BVP.SemiBold); doc.addFont('s.ttf', 'S', 'normal');
    doc.addFileToVFS('b.ttf', BVP.Bold); doc.addFont('b.ttf', 'B', 'normal');
    doc.setCharSpace(0);
    doc.setProperties({ title: 'Bảng giá Nhà phân phối' + (opt.partner ? ' - ' + opt.partner : ''), author: 'Phụ kiện Hoàng Đế' });

    const partner = (opt.partner || '').trim() || 'Quý Nhà phân phối';
    const digits = s => String(s || '').replace(/[^\d+]/g, '');
    const phone = (opt.phone || '').trim(), zalo = (opt.zalo || '').trim();
    const code = (opt.code || '').trim(), date = (opt.date || '').trim();
    const sub = (opt.sub || '').trim() || 'Sản phẩm PICOM chính hãng';
    const tiers = (opt.tiers || []).filter(t => t && +t[0] > 0 && +t[1] > 0).map(t => [+t[0], +t[1]]).sort((a, b) => a[0] - b[0]);
    const maxCk = tiers.length ? Math.max(...tiers.map(t => t[1])) : 0;
    const U = u => (opt.wm && opt.wm.get(u)) || u;
    const V2 = opt.style !== 'v1', GOLD = '#e2b45a';
    const P = pic => (opt.lv && opt.lv.get(pic.url)) || pic;

    const groups = m.groups.map(g => ({ ...g, items: g.items.filter(p => !p.hide) })).filter(g => g.items.length);
    const total = groups.reduce((n, g) => n + g.items.length, 0);

    // ---- chữ ----
    const font = (w, size, col) => { doc.setFont(w, 'normal'); doc.setFontSize(size); doc.setTextColor(...rgb(col || C.ink)); };
    const tw = (s, w, size, ls = 0) => { font(w, size); return doc.getTextWidth(s) + ls * size * PT * Math.max(0, [...s].length - 1); };
    // y là mép trên của dòng; lh là chiều cao dòng (bội số cỡ chữ)
    function T(s, x, y, o) {
      const size = o.size, sz = size * PT, lh = (o.lh || 1.25) * sz, cs = (o.ls || 0) * sz;
      font(o.w || 'R', size, o.c);
      const wd = doc.getTextWidth(s) + cs * Math.max(0, [...s].length - 1);
      const xx = o.align === 'right' ? x - wd : o.align === 'center' ? x - wd / 2 : x;
      doc.text(s, xx, y + (lh - sz) / 2 + sz * 0.8, { charSpace: cs });
      return { w: wd, h: lh };
    }
    const wrap = (s, w, size, maxW) => { font(w, size); return doc.splitTextToSize(String(s), maxW); };
    // đoạn chữ nhiều kiểu (đậm, màu) tự xuống dòng
    function rich(segs, x, y, maxW, size, o = {}) {
      const sz = size * PT, lh = (o.lh || 1.4) * sz, toks = [];
      for (const [t, w, c] of segs) for (const p of String(t).match(/\S+\s*|\s+/g) || []) toks.push({ t: p, w, c });
      const lines = []; let cur = [], cw = 0;
      for (const k of toks) {
        font(k.w, size); k.tw = doc.getTextWidth(k.t); const trim = doc.getTextWidth(k.t.trimEnd());
        if (cur.length && cw + trim > maxW) { lines.push(cur); cur = []; cw = 0; }
        cur.push(k); cw += k.tw;
      }
      if (cur.length) lines.push(cur);
      if (!o.measure) lines.forEach((ln, i) => {
        const last = ln[ln.length - 1]; font(last.w, size);
        const lw = ln.reduce((a, k) => a + k.tw, 0) - (last.tw - doc.getTextWidth(last.t.trimEnd()));
        let px = o.align === 'center' ? x + (maxW - lw) / 2 : x;
        for (const k of ln) { font(k.w, size, k.c); doc.text(k.t, px, y + i * lh + (lh - sz) / 2 + sz * 0.8, { charSpace: 0 }); px += k.tw; }
      });
      return lines.length * lh;
    }
    // ---- hình ----
    const fmtOf = u => /^data:image\/png/i.test(u) ? 'PNG' : 'JPEG';
    let nAlias = 0; const alias = new Map();
    const A = u => { if (!alias.has(u)) alias.set(u, 'im' + (++nAlias)); return alias.get(u); };
    const img = (u, x, y, w, h) => doc.addImage(u, fmtOf(u), x, y, w, h, A(u), 'FAST');
    const fill = (col, x, y, w, h, r) => { doc.setFillColor(...rgb(col)); r ? doc.roundedRect(x, y, w, h, r, r, 'F') : doc.rect(x, y, w, h, 'F'); };
    const box = (bg, bd, lw, x, y, w, h, r) => {
      doc.setLineWidth(lw); doc.setDrawColor(...rgb(bd));
      if (bg) { doc.setFillColor(...rgb(bg)); doc.roundedRect(x, y, w, h, r, r, 'FD'); } else doc.roundedRect(x, y, w, h, r, r, 'S');
    };
    const clipR = (x, y, w, h, r, fn) => { doc.saveGraphicsState(); doc.roundedRect(x, y, w, h, r, r, null); doc.clip(); doc.discardPath(); fn(); doc.restoreGraphicsState(); };
    // kiểu mới dùng màu vàng đều (iPhone hiện màu chuyển bị vệt đen)
    const gold = (x, y, w, h, r) => V2 ? fill(GOLD, x, y, w, h, r) : clipR(x, y, w, h, r, () => img(goldJpg(w, h), x, y, w, h));
    const icon = (name, col, x, y, s, bg) => img(iconPng(name, col, bg || C.blk), x, y, s, s);
    // ảnh vừa khung (contain) hoặc phủ kín khung (cover, có bo góc)
    function picIn(p, x, y, w, h, mode, r) {
      p = P(p);
      const u = U(p.url), pr = (p.w || 1) / (p.h || 1), br = w / h;
      if (mode === 'cover') {
        let iw = w, ih = h; if (pr > br) iw = h * pr; else ih = w / pr;
        clipR(x, y, w, h, r || 0, () => img(u, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih));
      } else {
        let iw = w, ih = h; if (pr > br) ih = w / pr; else iw = h * pr;
        img(u, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
      }
    }
    // mũi tên nhỏ › hoặc ‹ (phông chữ không có ký tự này)
    const chev = (x, ym, sz, dir, col) => { doc.setDrawColor(...rgb(col)); doc.setLineWidth(sz * 0.16); doc.setLineCap('round'); doc.setLineJoin('round'); const a = sz * 0.28 * dir; doc.lines([[a, sz * 0.32], [-a, sz * 0.32]], x, ym - sz * 0.32, [1, 1], 'S', false); doc.setLineCap('butt'); doc.setLineJoin('miter'); };
    const link = (x, y, w, h, target) => { if (typeof target === 'number') doc.link(x, y, w, h, { pageNumber: target }); else if (target) doc.link(x, y, w, h, { url: target }); };

    const ic = { icon: await logoPng('icon', C.g2, 240), word: await logoPng('word', C.g2, 120), mark: await logoPng('icon', '#b38732', 160) };
    const hdLogo = window.BRAND_LOGO ? { url: BRAND_LOGO.gold, r: 1 / BRAND_LOGO.ratio } : null;

    // ---- đầu trang: logo, tên tài liệu, thanh nhóm hàng ----
    const pills = [...(tiers.length ? [{ t: 'Chiết khấu', to: 'ck' }] : []), ...groups.map(g => ({ t: g.short, to: g }))];
    const PILL = { size: 6.1, px: 2, h: 6.1 * PT * 1.3 + 1.8, gap: 1.2 };
    const pillRows = (() => {
      const rows = [[]]; let x = M;
      for (const p of pills) {
        p.w = tw(p.t, 'S', PILL.size) + 2 * PILL.px;
        if (x + p.w > W - M + 0.01 && rows[rows.length - 1].length) { rows.push([]); x = M; }
        p.x = x; p.row = rows.length - 1; rows[rows.length - 1].push(p); x += p.w + PILL.gap;
      }
      return rows.length;
    })();
    const HD = 3.2 + 6.2 + 2.4 + pillRows * PILL.h + (pillRows - 1) * PILL.gap + 2.6;
    const FT = 2.2 + 7.4 + 1.6 + 6.4 * PT * 1.25 + 2.6, FT_Y = H - FT;

    function header(cur, dark) {
      fill(dark ? '#08080a' : C.blk, 0, 0, W, HD);
      if (dark) { doc.setDrawColor(...rgb('#26241f')); doc.setLineWidth(0.25); doc.line(0, HD, W, HD); }
      const iw = 6.2 * ic.icon.r; img(ic.icon.url, M, 3.2, iw, 6.2);
      const ww = 3.1 * ic.word.r; img(ic.word.url, M + iw + 1.6, 3.2 + 1.55, ww, 3.1);
      link(M, 3.2, iw + 1.6 + ww, 6.2, 1);
      T('BẢNG GIÁ NHÀ PHÂN PHỐI', W - M, 3.6, { size: 6.6, w: 'B', c: C.white, ls: 0.14, align: 'right' });
      const sTxt = 'Bản riêng' + (code ? ' · ' + code : '');
      const r = T(sTxt, W - M, 6.6, { size: 5.6, c: C.g1, ls: 0.04, align: 'right' });
      icon('lock', C.g1, W - M - r.w - 3.4, 6.6 + (r.h - 2.4) / 2, 2.4, dark ? '#08080a' : C.blk);
      const y0 = 3.2 + 6.2 + 2.4;
      for (const p of pills) {
        const y = y0 + p.row * (PILL.h + PILL.gap), on = p.to === 'ck' ? cur === 'policy' : [].concat(cur).includes(p.to);
        if (on) gold(p.x, y, p.w, PILL.h, PILL.h / 2);
        else box(null, p.to === 'ck' ? C.g3 : '#3a3833', 0.25, p.x, y, p.w, PILL.h, PILL.h / 2);
        T(p.t, p.x + PILL.px, y + 0.9, { size: PILL.size, w: 'S', c: on ? C.dark2 : p.to === 'ck' ? C.g1 : '#d8d3c7', lh: 1.3 });
        link(p.x, y, p.w, PILL.h, p.to === 'ck' ? 2 : p.to.page);
      }
    }
    function buttons(x, y, w, big) {
      const h = big ? 9.5 : 7.4, fs = big ? 8.6 : 7.4, isz = big ? 4.4 : 3.6, gap = 2;
      const list = [phone && ['call', '#16a34a', 'phone', 'Gọi ' + phone, 'tel:' + digits(phone)], zalo && ['zalo', '#0068ff', 'zalo', 'Zalo ' + zalo, 'https://zalo.me/' + digits(zalo)]].filter(Boolean);
      if (!list.length) return 0;
      const bw = (w - gap * (list.length - 1)) / list.length;
      list.forEach(([, bg, ico, t, href], i) => {
        const bx = x + i * (bw + gap);
        fill(bg, bx, y, bw, h, h / 2);
        const t1 = tw(t, 'B', fs), all = isz + 1.4 + t1, sx = bx + (bw - all) / 2;
        icon(ico, C.white, sx, y + (h - isz) / 2, isz, bg);
        T(t, sx + isz + 1.4, y + (h - fs * PT * 1.25) / 2, { size: fs, w: 'B', c: C.white });
        link(bx, y, bw, h, href);
      });
      return h;
    }
    function footer(no, dark) {
      fill(dark ? '#08080a' : C.white, 0, FT_Y, W, FT);
      doc.setDrawColor(...rgb(dark ? '#26241f' : C.line)); doc.setLineWidth(0.3); doc.line(0, FT_Y, W, FT_Y);
      const bh = buttons(M, FT_Y + 2.2, W - 2 * M, false);
      const y = FT_Y + 2.2 + (bh ? bh + 1.6 : 0);
      const ft = `Tài liệu dành riêng cho ${partner} · Vui lòng không chia sẻ`, fmax = W - 2 * M - 9;
      let fs = 5.4; while (fs > 4 && tw(ft, 'R', fs) > fmax) fs -= 0.2;
      T(fs > 4 || tw(ft, 'R', fs) <= fmax ? ft : wrap(ft, 'R', fs, fmax)[0], M, y + 0.3 + (5.4 - fs) * PT * 0.6, { size: fs, c: '#8a857a' });
      T(`${no}/${N}`, W - M, y, { size: 6.4, w: 'B', c: dark ? C.g1 : C.ink, align: 'right' });
    }

    // ---- xếp trang ----
    const pages = [{ kind: 'cover' }];
    if (tiers.length) pages.push({ kind: 'policy' });
    pages.push({ kind: 'toc' });
    const Y0 = HD, YMAX = FT_Y - 1.5, GH1 = 16.5, GH2 = 11, ROW = 53.5, RGAP = 2.2;
    let cur = null;
    for (const g of groups) {
      g.items.forEach((p, i) => {
        p.n = i + 1;
        if (p.watch) { pages.push(cur = { kind: 'prod', blocks: [{ g, items: [p], first: i === 0 }], full: true }); cur = null; return; }
        const need = (i === 0 ? GH1 : 0) + ROW + RGAP;
        const cont = cur && cur.blocks[cur.blocks.length - 1].g === g;
        if (!cur || cur.full || cur.rows >= (V2 ? 2 : 3) || (!V2 && cur.y + need > YMAX) || (i > 0 && !cont)) {
          pages.push(cur = { kind: 'prod', blocks: [], rows: 0, y: Y0 + (i === 0 ? 0 : GH2) });
        }
        let b = cur.blocks[cur.blocks.length - 1];
        if (!b || b.g !== g) { b = { g, items: [], first: i === 0 }; cur.blocks.push(b); }
        b.items.push(p); cur.rows++; cur.y += need;
      });
    }
    pages.push({ kind: 'end' });
    pages.forEach((p, i) => p.no = i + 1);
    const N = pages.length;
    const policyNo = tiers.length ? 2 : 0;
    for (const g of groups) g.page = pages.find(p => p.blocks && p.blocks.some(b => b.g === g && b.first)).no;

    // ---- thẻ sản phẩm ----
    function tag(x, y, t) { // ô số thứ tự đen chữ vàng
      const w = tw(t, 'B', 6.6) + 3, h = 6.6 * PT * 1.25 + 1;
      fill(C.blk, x, y, w, h, 1.4); T(t, x + 1.5, y + 0.5, { size: 6.6, w: 'B', c: C.g1 });
      return { w, h };
    }
    function priceBlock(p, x, y, w, big) {
      // trả về chiều cao; nếu y == null thì chỉ đo
      const vs = p.variants, one = vs.length === 1;
      const lbl = 5.8 * PT * 1.25, size = big ? 19 : 16;
      if (one) {
        const n = toNum(vs[0].price), h = lbl + size * PT * 1.1;
        if (y == null) return h;
        T('GIÁ SỈ', x, y, { size: 5.8, w: 'S', c: C.mute, ls: 0.1 });
        if (vs[0].out) pill(x + w, y - 0.3, 'Hết hàng', '#b91c1c', '#fee2e2', 'right');
        if (n != null) {
          const r = T(fmtN(n), x, y + lbl, { size, w: 'B', c: C.ink, lh: 1.1 });
          T('đ', x + r.w + 0.6, y + lbl + size * PT * 0.32, { size: big ? 10 : 9, w: 'B', c: C.g3 });
        } else T(vs[0].price || 'Liên hệ', x, y + lbl, { size: size * 0.7, w: 'B', c: C.ink, lh: 1.1 / 0.7 });
        return h;
      }
      const rh = 9.5 * PT * 1.3, h = lbl + vs.length * rh;
      if (y == null) return h;
      T('GIÁ SỈ', x, y, { size: 5.8, w: 'S', c: C.mute, ls: 0.1 });
      vs.forEach((v, i) => {
        const yy = y + lbl + i * rh, n = toNum(v.price);
        T(v.label || '—', x, yy + 0.5, { size: 6.6, c: v.out ? '#b91c1c' : C.mute });
        T((n != null ? fmtN(n) + ' đ' : v.price || 'Liên hệ') + (v.out ? ' · hết' : ''), x + w, yy, { size: 9.5, w: 'B', c: v.out ? '#b91c1c' : C.ink, align: 'right', lh: 1.3 });
      });
      return h;
    }
    function pill(xr, y, t, fg, bg, align) {
      const w = tw(t, 'S', 5.6) + 3.2, h = 5.6 * PT * 1.25 + 1.2, x = align === 'right' ? xr - w : xr;
      fill(bg, x, y, w, h, 1.4); T(t, x + 1.6, y + 0.6, { size: 5.6, w: 'S', c: fg });
      return { w, h };
    }
    function bullets(list, x, y, w, size, maxY, gapB) {
      const lh = size * PT * 1.35; let yy = y;
      for (const s of list) {
        const ls = wrap(s, 'R', size, w - 2.6);
        if (maxY != null && yy + ls.length * lh > maxY) break;
        doc.setFillColor(...rgb(C.g2)); doc.circle(x + 0.55, yy + lh / 2, 0.55, 'F');
        ls.forEach((l, i) => T(l, x + 2.6, yy + i * lh, { size, c: '#3d3a34', lh: 1.35 }));
        yy += ls.length * lh + gapB;
      }
      return yy - y;
    }
    function row(p, y) {
      const x = M, w = W - 2 * M;
      box(C.white, C.line, 0.3, x, y, w, ROW, 3);
      const px = x + 2.8, py = y + 2.8, ps = ROW - 5.6;
      box(C.white, '#efeae0', 0.25, px, py, ps, ps, 2.2);
      if (p.pics[0]) clipR(px, py, ps, ps, 2.2, () => picIn(p.pics[0], px + 0.3, py + 0.3, ps - 0.6, ps - 0.6, 'contain'));
      tag(px + 1.6, py + 1.6, pad2(p.n));
      const tx = px + ps + 3.6, tW = x + w - 2.8 - tx;
      let ty = py;
      ty += T(p.cat || '', tx, ty, { size: 6, w: 'B', c: C.g3, ls: 0.08 }).h + 0.6;
      const nm = wrap(p.code || '', 'B', 11.5, tW).slice(0, 3);
      nm.forEach(l => { T(l, tx, ty, { size: 11.5, w: 'B', lh: 1.15 }); ty += 11.5 * PT * 1.15; });
      const prH = priceBlock(p, tx, null, tW), prY = y + ROW - 2.8 - prH;
      bullets(p.specs, tx, ty + 1.8, tW, 6.6, prY - 1.6 - 0.5, 0.55);
      doc.setDrawColor(...rgb('#efeae0')); doc.setLineWidth(0.25); doc.line(tx, prY - 1.6, tx + tW, prY - 1.6);
      priceBlock(p, tx, prY, tW);
    }
    // thẻ kiểu mới: ảnh to trên nền trắng, thông tin trên nền tối, ô giá vàng
    function card2(p, y, h) {
      const x = M - 1, w = W - 2 * (M - 1), pd = 3.6, pw = 34;
      const tW = w - 2 * pd - pw - 3;
      const nm = wrap(p.code || '', 'B', 15, tW).slice(0, 2);
      const specs = []; let sh = 0;
      for (const sp of p.specs) { const l = wrap(sp, 'R', 7.4, tW - 2.8); specs.push(l); sh += l.length * 7.4 * PT * 1.3 + 0.8; }
      const one = p.variants.length === 1;
      const prH = one ? 0 : 5.8 * PT * 1.25 + p.variants.length * 9.5 * PT * 1.3 + 4;
      let infH = 3 + 6.6 * PT * 1.25 + 0.6 + nm.length * 15 * PT * 1.1 + (specs.length ? 1.8 + sh - 0.8 : 0) + 3.4;
      infH = Math.max(infH, prH + 6.4, 24);
      infH = Math.min(infH, h * 0.55);
      const sH = h - infH;
      clipR(x, y, w, h, 3.5, () => {
        fill('#18171b', x, y, w, h);
        fill(C.white, x, y, w, sH);
        if (p.pics[0]) picIn(p.pics[0], x + 6, y + 4, w - 12, sH - 9, 'contain');
        fill(C.g2, x, y + sH, w, 0.5);
      });
      box(null, '#3a342a', 0.3, x, y, w, h, 3.5);
      // số thứ tự và dấu PICOM
      const t = pad2(p.n), tw1 = tw(t, 'B', 8) + 4, th1 = 8 * PT * 1.25 + 1.4;
      fill(C.blk, x + 3, y + 3, tw1, th1, 1.6); T(t, x + 5, y + 3.7, { size: 8, w: 'B', c: C.g1 });
      const mk = 6 * ic.mark.r; img(ic.mark.url, x + w - 3 - mk, y + 2.6, mk, 6);
      // chữ
      let ty = y + sH + 0.5 + 3; const tx = x + pd;
      T(p.cat || '', tx, ty, { size: 6.6, w: 'B', c: C.g2, ls: 0.08 }); ty += 6.6 * PT * 1.25 + 0.6;
      nm.forEach(l => { T(l, tx, ty, { size: 15, w: 'B', c: C.white, lh: 1.1 }); ty += 15 * PT * 1.1; });
      ty += 1.8;
      const lh = 7.4 * PT * 1.3, maxY = y + h - 2.5;
      for (const l of specs) {
        if (ty + l.length * lh > maxY) break;
        doc.setFillColor(...rgb(C.g2)); doc.circle(tx + 0.65, ty + lh / 2, 0.65, 'F');
        l.forEach((q, i) => T(q, tx + 2.8, ty + i * lh, { size: 7.4, c: '#e3ddd0', lh: 1.3 }));
        ty += l.length * lh + 0.8;
      }
      // ô giá
      const bx = x + w - pd - pw, by = y + sH + 0.5 + 3, bh = h - sH - 0.5 - 3 - 3.4;
      fill(GOLD, bx, by, pw, bh, 2.6);
      if (one) {
        const n = toNum(p.variants[0].price), lab = 6.4 * PT * 1.25, ps = 19, blkH = lab + 0.6 + ps * PT * 1.05;
        const yy = by + (bh - blkH) / 2;
        T('GIÁ SỈ', bx + pw / 2, yy, { size: 6.4, w: 'B', c: C.dark2, ls: 0.16, align: 'center' });
        if (n != null) {
          let fs2 = ps; while (fs2 > 12 && tw(fmtN(n), 'B', fs2) + tw('đ', 'B', fs2 * 0.53) + 1 > pw - 3) fs2 -= 0.5;
          const a1 = tw(fmtN(n), 'B', fs2), a2 = tw('đ', 'B', fs2 * 0.53), sx = bx + (pw - a1 - a2 - 0.5) / 2;
          T(fmtN(n), sx, yy + lab + 0.6, { size: fs2, w: 'B', c: C.dark2, lh: 1.05 });
          T('đ', sx + a1 + 0.5, yy + lab + 0.6 + fs2 * PT * 0.36, { size: fs2 * 0.53, w: 'B', c: C.dark2 });
        } else T(p.variants[0].price || 'Liên hệ', bx + pw / 2, yy + lab + 0.6, { size: 11, w: 'B', c: C.dark2, align: 'center', lh: 1.6 });
        if (p.variants[0].out) T('Hết hàng', bx + pw / 2, by + bh - 4, { size: 6.4, w: 'B', c: '#7f1d1d', align: 'center' });
      } else {
        const rh = 9.5 * PT * 1.3; let yy = by + (bh - prH + 4) / 2;
        T('GIÁ SỈ', bx + pw / 2, yy, { size: 5.8, w: 'B', c: C.dark2, ls: 0.16, align: 'center' }); yy += 5.8 * PT * 1.25;
        p.variants.forEach(v => {
          const n = toNum(v.price);
          T(v.label || '—', bx + 2, yy + 0.6, { size: 6, c: '#4a3a14' });
          T((n != null ? fmtN(n) : v.price || 'Liên hệ') + (v.out ? ' · hết' : ''), bx + pw - 2, yy, { size: 9.5, w: 'B', c: v.out ? '#7f1d1d' : C.dark2, align: 'right', lh: 1.3 });
          yy += rh;
        });
      }
    }
    function watchCard(p, y0, maxH) {
      const x = M, w = W - 2 * M, pd = 3.4, ix = x + pd, iw = w - 2 * pd;
      // đo trước để ảnh chính lấp đủ chỗ trống
      const nm = wrap('PICOM ' + p.code.replace(/^PICOM\s+/i, ''), 'B', 15, iw - 12);
      const topH = 6 * PT * 1.25 + 0.5 + nm.length * 15 * PT * 1.1;
      const thumbs = p.pics.slice(1), rowH = thumbs.length ? 44 : 0;
      const tags = [p.vat && 'Đã gồm VAT · Xuất hóa đơn miễn phí', p.pack].filter(Boolean);
      const tagH = tags.length * (5.6 * PT * 1.25 + 1.4 + 1) - (tags.length ? 1 : 0);
      const prH = Math.max(priceBlock(p, 0, null, 40, true), tagH);
      const clH = p.colors ? 2.2 + 7 * PT * 1.35 : 0;
      const colW = (iw - 3) / 2, lh = 6.5 * PT * 1.35;
      const half = Math.ceil(p.specs.length / 2), colH = list => list.reduce((a, s) => a + wrap(s, 'R', 6.5, colW - 2.6).length * lh + 1, 0);
      const olH = p.specs.length ? 2 + Math.max(colH(p.specs.slice(0, half)), colH(p.specs.slice(half))) : 0;
      const fixed = pd + topH + 2.6 + (rowH ? 1.8 + rowH : 0) + 3 + prH + 2.6 + clH + olH + pd;
      const mainH = Math.max(45, Math.min(thumbs.length ? 90 : 120, maxH - fixed));
      const ch = fixed + mainH;
      box(C.white, C.line, 0.3, x, y0, w, ch, 3);
      let y = y0 + pd;
      T(p.cat || '', ix, y, { size: 6, w: 'B', c: C.g3, ls: 0.08 });
      const tg = tag(0, -100, pad2(p.n)); tag(ix + iw - tg.w, y, pad2(p.n));
      y += 6 * PT * 1.25 + 0.5;
      nm.forEach(l => { T(l, ix, y, { size: 15, w: 'B', lh: 1.1 }); y += 15 * PT * 1.1; });
      y += 2.6;
      if (p.pics[0]) { fill('#f3efe6', ix, y, iw, mainH, 2.2); picIn(p.pics[0], ix, y, iw, mainH, 'cover', 2.2); }
      y += mainH;
      if (thumbs.length) {
        y += 1.8;
        const g = 1.6;
        if (thumbs.length === 1) picIn(thumbs[0], ix, y, iw, rowH, 'cover', 1.6);
        else {
          const bw = 40; picIn(thumbs[0], ix, y, bw, rowH, 'cover', 1.6);
          const rest = thumbs.slice(1, 5), gx = ix + bw + g, gw = iw - bw - g, cw = (gw - g) / 2, chh = (rowH - g) / 2;
          if (rest.length === 1) picIn(rest[0], gx, y, gw, rowH, 'cover', 1.6);
          else if (rest.length === 2) rest.forEach((q, i) => picIn(q, gx + i * (cw + g), y, cw, rowH, 'cover', 1.6));
          else if (rest.length === 3) { picIn(rest[0], gx, y, gw, chh, 'cover', 1.6); rest.slice(1).forEach((q, i) => picIn(q, gx + i * (cw + g), y + chh + g, cw, chh, 'cover', 1.6)); }
          else rest.forEach((q, i) => picIn(q, gx + (i % 2) * (cw + g), y + Math.floor(i / 2) * (chh + g), cw, chh, 'cover', 1.6));
        }
        y += rowH;
      }
      y += 3;
      const pY = y + prH - priceBlock(p, 0, null, 40, true);
      priceBlock(p, ix, pY, 50, true);
      let ty = y + prH - tagH;
      tags.forEach((t, i) => { const r = pill(ix + iw, ty, t, i === 0 && p.vat ? C.g1 : '#4a463e', i === 0 && p.vat ? C.dark2 : '#f1ece1', 'right'); ty += r.h + 1; });
      y += prH + 2.6;
      doc.setDrawColor(...rgb('#efeae0')); doc.setLineWidth(0.25); doc.line(ix, y, ix + iw, y);
      if (p.colors) {
        y += 2.2;
        const r = T('MÀU SẮC', ix, y + 0.3, { size: 5.8, c: C.mute, ls: 0.1, lh: 1.35 * 7 / 5.8 });
        T(p.colors, ix + r.w + 1.6, y, { size: 7, w: 'S', lh: 1.35 });
        y += 7 * PT * 1.35;
      }
      if (p.specs.length) {
        y += 2;
        bullets(p.specs.slice(0, half), ix, y, colW, 6.5, null, 1);
        bullets(p.specs.slice(half), ix + colW + 3, y, colW, 6.5, null, 1);
      }
      return ch;
    }
    function groupHead(g, first, y, dry) {
      const gi = groups.indexOf(g);
      const L = V2 ? M - 1 : M, R = W - L, hs = V2 ? 13.5 : 12.5, cs = V2 ? 7 : 6.6;
      const lineC = V2 ? C.g3 : C.ink, lw = V2 ? 0.4 : 0.5;
      if (first) {
        const top = V2 ? 3.2 : 3.4;
        const nl = wrap(g.name, 'B', hs, R - L - tw(g.items.length + ' sản phẩm', 'R', cs) - 2).slice(0, 2);
        const ty = y + top + 5.8 * PT * 1.25 + 0.5;
        const by = ty + nl.length * hs * PT * 1.15 + (V2 ? 2 : 2.2);
        if (!dry) {
          T('NHÓM ' + (gi + 1), L, y + top, { size: 5.8, w: 'B', c: V2 ? C.g2 : C.g3, ls: 0.24 });
          nl.forEach((l, i) => T(l, L, ty + i * hs * PT * 1.15, { size: hs, w: 'B', c: V2 ? C.white : C.ink, lh: 1.15 }));
          T(g.items.length + ' sản phẩm', R, by - 2.2 - cs * PT * 1.25, { size: cs, c: V2 ? C.sand : C.mute, align: 'right' });
          doc.setDrawColor(...rgb(lineC)); doc.setLineWidth(lw); doc.line(L, by, R, by);
        }
        return by + lw / 2 + 2.6 - y;
      }
      const top = V2 ? 2.6 : 3;
      const by = y + top + 9 * PT * 1.15 + (V2 ? 1.6 : 2.2);
      if (!dry) {
        T(g.name, L, y + top, { size: 9, w: 'B', c: V2 ? C.cream : '#4a463e', lh: 1.15 });
        T('tiếp theo', R, y + top + 0.6, { size: cs, c: V2 ? C.sand : C.mute, align: 'right' });
        doc.setDrawColor(...rgb(lineC)); doc.setLineWidth(lw); doc.line(L, by, R, by);
      }
      return by + lw / 2 + 2.6 - y;
    }

    // ---- từng loại trang ----
    function cover() {
      img(coverJpg(V2), 0, 0, W, H);
      const X = 8; let y = 9;
      let x = X;
      const ch = 11 + 1.4 + 3.8;
      if (hdLogo) { const lw = 15 * hdLogo.r; img(hdLogo.url, x, y + (ch - 15) / 2, lw, 15); x += lw + 4; T('×', x, y + ch / 2 - 2.6, { size: 13, c: C.g3 }); x += tw('×', 'R', 13) + 4; }
      const icw = 11 * ic.icon.r, wdw = 3.8 * ic.word.r, cw = Math.max(icw, wdw);
      img(ic.icon.url, x + (cw - icw) / 2, y, icw, 11); img(ic.word.url, x + (cw - wdw) / 2, y + 12.4, wdw, 3.8);
      const st = stampPng(); img(st.url, W - 8 - st.w + 0.6, 12 - 0.8, st.w, st.h);
      y += ch + 20;
      T('BẢNG GIÁ', X, y, { size: 10, w: 'S', c: C.g1, ls: 0.42 });
      y += 10 * PT * 1.25 + 1.5;
      let ts = 31; while (ts > 20 && tw('NHÀ PHÂN PHỐI', 'B', ts) > W - 2 * X) ts -= 1;
      T('NHÀ PHÂN PHỐI', X, y, { size: ts, w: 'B', c: C.title, lh: 1.02 });
      y += ts * PT * 1.02 + 4.5;
      gold(X, y, 22, 0.7, 0.35); y += 0.7 + 3;
      T(sub, X, y, { size: 10.5, c: C.cream }); y += 10.5 * PT * 1.25;
      // Kính gửi
      y += 11;
      const nl = wrap(partner, 'B', 16, W - 2 * X - 5).slice(0, 2);
      const toH = 1 + 6.4 * PT * 1.25 + 1 + nl.length * 16 * PT * 1.2 + 1.2 + 7.6 * PT * 1.25 + 1;
      fill(C.g2, X, y, 0.8, toH);
      let ty = y + 1;
      ty += T('KÍNH GỬI', X + 4.8, ty, { size: 6.4, w: 'S', c: C.g1, ls: 0.3 }).h + 1;
      nl.forEach(l => { T(l, X + 4.8, ty, { size: 16, w: 'B', c: C.white, lh: 1.2 }); ty += 16 * PT * 1.2; });
      ty += 1.2; T('Bảng giá này được chuẩn bị riêng cho Quý đối tác.', X + 4.8, ty, { size: 7.6, c: C.sand });
      y += toH;
      // ô vàng chiết khấu
      if (policyNo) {
        y += 9;
        const bh = 3.6 * 2 + 7 * PT * 1.25 + 17 * PT * 1.1;
        gold(X, y, W - 2 * X, bh, 3);
        T('Chính sách chiết khấu đại lý', X + 4.5, y + 3.6, { size: 7, w: 'S', c: C.dark2 });
        T('Lên tới ' + maxCk + '%', X + 4.5, y + 3.6 + 7 * PT * 1.25, { size: 17, w: 'B', c: C.dark2, lh: 1.1 });
        const bt = 'Xem chi tiết', bw = tw(bt, 'B', 7.4) + 8, bhh = 7.4 * PT * 1.25 + 3.2;
        fill(C.dark2, W - X - 4.5 - bw, y + (bh - bhh) / 2, bw, bhh, bhh / 2);
        const r0 = T(bt, W - X - 4.5 - bw + 3, y + (bh - bhh) / 2 + 1.6, { size: 7.4, w: 'B', c: C.g1 });
        chev(W - X - 4.5 - bw + 3 + r0.w + 1.1, y + bh / 2, 2.4, 1, C.g1);
        link(X, y, W - 2 * X, bh, policyNo);
        y += bh;
      }
      // mã tài liệu, ngày, số sản phẩm
      y += 7;
      const meta = [code && ['Mã tài liệu', code], date && ['Áp dụng từ', date], ['Danh mục', total + ' sản phẩm']].filter(Boolean);
      const mh = 2.6 * 2 + 5.6 * PT * 1.25 + 8.4 * PT * 1.25, mw = (W - 2 * X) / meta.length;
      doc.setDrawColor(...rgb('#34302a')); doc.setLineWidth(0.25);
      doc.line(X, y, W - X, y); doc.line(X, y + mh, W - X, y + mh);
      meta.forEach(([a, b], i) => {
        const mx = X + i * mw + (i ? 2.5 : 0);
        if (i) doc.line(X + i * mw, y, X + i * mw, y + mh);
        T(a, mx, y + 2.6, { size: 5.6, c: C.dim, ls: 0.06 });
        T(b, mx, y + 2.6 + 5.6 * PT * 1.25, { size: 8.4, w: 'S', c: C.white });
      });
      y += mh;
      // chân bìa (đặt từ dưới lên)
      const bH = (phone || zalo) ? 9.5 : 0;
      const fy = H - 8 - bH - (bH ? 3.5 : 0) - 6.6 * PT * 1.25 - 0.8 - 7.4 * PT * 1.25;
      // danh mục
      y += V2 ? 9 : 8;
      const cg = V2 ? 2.6 : 1.8, nb = V2 ? 5 : 4.2, nfs = V2 ? 7.4 : 6.4, bfs = V2 ? 8.6 : 7.4;
      const rows = Math.ceil(groups.length / 2), avail = fy - 4 - y - 5.8 * PT * 1.25 - 2.2;
      const cellH = Math.max(5.2, Math.min(V2 ? 11.4 : 7.4, (avail - (rows - 1) * cg) / rows));
      if (avail > 6) {
        T('DANH MỤC TRONG BẢNG GIÁ', X, y, { size: 5.8, w: 'S', c: C.dim, ls: 0.22 });
        y += 5.8 * PT * 1.25 + 2.2;
        const cw2 = (W - 2 * X - cg) / 2, ip = V2 ? 3 : 2.4;
        groups.forEach((g, i) => {
          const cx = X + (i % 2) * (cw2 + cg), cy = y + Math.floor(i / 2) * (cellH + cg);
          if (cy + cellH > fy - 2) return;
          box(V2 ? '#141315' : '#141311', '#34302a', 0.25, cx, cy, cw2, cellH, 2);
          fill(C.title, cx + ip, cy + (cellH - nb) / 2, nb, nb, 1);
          T(String(i + 1), cx + ip + nb / 2, cy + (cellH - nfs * PT * 1.25) / 2, { size: nfs, w: 'B', c: C.dark2, align: 'center' });
          T(g.short, cx + ip + nb + 2, cy + (cellH - bfs * PT * 1.25) / 2, { size: bfs, w: 'S', c: C.white });
          T(String(g.items.length), cx + cw2 - ip, cy + (cellH - 6.4 * PT * 1.25) / 2, { size: 6.4, c: C.dim, align: 'right' });
          link(cx, cy, cw2, cellH, g.page);
        });
      }
      let fy2 = fy;
      rich([['PHỤ KIỆN HOÀNG ĐẾ', 'B', C.g1], [' · Nhà phân phối độc quyền PICOM tại Việt Nam', 'R', C.cream]], X, fy2, W - 2 * X, 7.4, { lh: 1.25 });
      fy2 += 7.4 * PT * 1.25 + 0.8;
      T('Đội phát triển thị trường BD Team', X, fy2, { size: 6.6, c: C.dim });
      if (bH) buttons(X, H - 8 - bH, W - 2 * X, true);
    }
    function policy(no) {
      fill(C.blk, 0, 0, W, H);
      header('policy', true);
      let y = HD + 6;
      const hasWatch = groups.some(g => g.items.some(p => p.watch));
      T('DÀNH CHO ĐẠI LÝ · NHÀ PHÂN PHỐI', M, y, { size: 6.2, w: 'B', c: C.g2, ls: 0.24 }); y += 6.2 * PT * 1.25 + 1.5;
      T('Chính sách', M, y, { size: 21, w: 'B', c: C.white, lh: 1.1 }); y += 21 * PT * 1.1;
      T('chiết khấu đại lý', M, y, { size: 21, w: 'B', c: C.title, lh: 1.1 }); y += 21 * PT * 1.1 + 2;
      y += rich([[hasWatch ? 'Áp dụng cho toàn bộ sản phẩm PICOM chính hãng: phụ kiện và đồng hồ định vị' : 'Áp dụng cho sản phẩm phụ kiện PICOM chính hãng', 'R', C.sand]], M, y, W - 2 * M, 7.6, { lh: 1.3 });
      y += 5.5;
      // phần dưới: ví dụ, 4 giá trị, khẩu hiệu (kiểu mới chữ to hơn, đặt sát chân trang)
      const n = tiers.length;
      const exS = V2 ? 8.4 : 7.2, exP = V2 ? 3.6 : 2.6, viS = V2 ? 9 : 7.5, vtS = V2 ? 7.4 : 6.3, condS = V2 ? 6.6 : 5.8;
      const ex = tiers[n <= 2 ? n - 1 : n - 2], sales = ex[0] * 1.2 * 1e6, get = sales * ex[1] / 100;
      const segs = [['Doanh số ', 'R', '#d9d3c5'], [fmtN(sales) + ' đ', 'B', C.white], [` đạt mức trên ${fmtN(ex[0])} triệu, được chiết khấu `, 'R', '#d9d3c5'], [ex[1] + '%', 'B', C.white], [' = ', 'R', '#d9d3c5'], [fmtN(get) + ' đ', 'B', C.g1], ['.', 'R', '#d9d3c5']];
      const lw = tw('Ví dụ', 'B', 6) + 3.6, tW = W - 2 * M - 2 * exP - lw - 3;
      const eh = rich(segs, 0, 0, tW, exS, { lh: 1.45, measure: true }) + 2 * exP;
      const vh = viS + 1.4 + 2 * vtS * PT * 1.3;
      const sl = sloganPng('Cùng PICOM phát triển bền vững!'), slK = V2 ? 1.2 : 1;
      const condT = 'Điều kiện và cách tính chiết khấu chi tiết, Quý đối tác vui lòng liên hệ trực tiếp với chúng tôi.';
      const condH = rich([[condT, 'R', '#8a857a']], 0, 0, W - 2 * M, condS, { lh: 1.35, measure: true });
      const exGap = V2 ? 5 : 1.9, vGap = V2 ? 6 : 5, sGap = V2 ? 6 : 4.5;
      const botH = exGap + eh + vGap + vh + sGap + sl.h * slK + 1.5 + condH;
      // các mức chiết khấu: mức cao nhất tô vàng
      const gap = V2 ? 5 : 2.6;
      let th, topH, ty0;
      if (V2) {
        const zone = FT_Y - 5 - botH - y;
        th = Math.min(n <= 2 ? 36 : n === 3 ? 26 : 21, (zone - (n - 1) * gap - 4) / n); topH = th + 4;
        ty0 = y + Math.max(0, (zone - (n * th + 4 + (n - 1) * gap)) / 2);
      } else {
        const avail = FT_Y - 70 - y; th = Math.min(19, (avail - (n - 1) * gap - 3) / n); topH = th + 3; ty0 = y;
      }
      y = ty0;
      tiers.forEach(([mm, ck], i) => {
        const top = i === n - 1, h = top ? topH : th, x = M, w = W - 2 * M;
        if (top) gold(x, y, w, h, 3);
        else {
          box('#17161a', '#2e2b25', 0.3, x, y, w, h, 3);
          const bw = w * [0.32, 0.46, 0.7, 0.85, 0.92][Math.min(i, 4)] * (n === 2 ? 1.6 : 1);
          clipR(x, y, w, h, 3, () => V2 ? fill(GOLD, x, y + h - 0.9, bw, 0.9) : img(goldJpg(bw, 0.9), x, y + h - 0.9, bw, 0.9));
        }
        const dk = top ? C.dark2 : null, k = V2 && th >= 30 ? 1.15 : 1;
        icon('coins', top ? C.dark2 : C.g2, x + 4.5, y + (h - 8 * k) / 2, 8 * k, top ? (V2 ? GOLD : '#e0b456') : '#17161a');
        const lx = x + 4.5 + 8 * k + 3, bs = 14.5 * k, lH = 6.6 * PT * 1.25 + bs * PT * 1.15;
        T('Doanh số trên', lx, y + (h - lH) / 2, { size: 6.6, c: top ? '#4a3a14' : C.sand });
        T(fmtN(mm) + ' TRIỆU', lx, y + (h - lH) / 2 + 6.6 * PT * 1.25, { size: bs, w: 'B', c: dk || C.g1, lh: 1.15 });
        const ps = (top ? 30 : 24) * (k > 1 ? 1.25 : 1), rH = 6.6 * PT * 1.25 + ps * PT;
        T('Chiết khấu', x + w - 4.5, y + (h - rH) / 2 - 0.4, { size: 6.6, c: top ? '#4a3a14' : C.sand, align: 'right' });
        const pc = T('%', x + w - 4.5, y + (h - rH) / 2 + 6.6 * PT * 1.25 + ps * PT * 0.42, { size: ps * 0.58, w: 'B', c: dk || C.white, align: 'right', lh: 1 });
        T(String(ck), x + w - 4.5 - pc.w - 0.4, y + (h - rH) / 2 + 6.6 * PT * 1.25, { size: ps, w: 'B', c: dk || C.white, align: 'right', lh: 1 });
        if (top && n > 1) {
          const bt = 'MỨC CAO NHẤT', bw = tw(bt, 'B', 5.2, 0.16) + 4, bh = 5.2 * PT * 1.25 + 1.2;
          fill(C.dark2, x + (w - bw) / 2, y + 1.6, bw, bh, 1.6);
          T(bt, x + w / 2, y + 1.6 + 0.6, { size: 5.2, w: 'B', c: C.g1, ls: 0.16, align: 'center' });
        }
        y += h + gap;
      });
      y -= gap;
      if (V2) y = FT_Y - 5 - botH;
      // ví dụ tính chiết khấu
      y += exGap;
      doc.setLineDashPattern([0.8, 0.6], 0); box(null, '#4a4436', 0.3, M, y, W - 2 * M, eh, 2.5); doc.setLineDashPattern([], 0);
      const lh2 = 6 * PT * 1.25 + 1.6;
      fill(V2 ? GOLD : C.g2, M + exP, y + (eh - lh2) / 2, lw, lh2, 1.5);
      T('Ví dụ', M + exP + 1.8, y + (eh - lh2) / 2 + 0.8, { size: 6, w: 'B', c: C.dark2 });
      rich(segs, M + exP + lw + 3, y + exP, tW, exS, { lh: 1.45 });
      y += eh + vGap;
      // 4 giá trị
      const vals = [['shield', 'Sản phẩm', 'chính hãng'], ['medal', 'Chất lượng', 'vượt trội'], ['truck', 'Hỗ trợ', 'nhanh chóng'], ['heart', 'Đồng hành', 'cùng đại lý']];
      const vw = (W - 2 * M) / 4;
      vals.forEach(([k, a, b], i) => {
        const vx = M + i * vw;
        if (i) { doc.setDrawColor(...rgb('#2e2b25')); doc.setLineWidth(0.25); doc.line(vx, y, vx, y + vh); }
        icon(k, C.g2, vx + (vw - viS) / 2, y, viS);
        T(a, vx + vw / 2, y + viS + 1.4, { size: vtS, w: 'S', c: C.cream, align: 'center', lh: 1.3 });
        T(b, vx + vw / 2, y + viS + 1.4 + vtS * PT * 1.3, { size: vtS, w: 'S', c: C.cream, align: 'center', lh: 1.3 });
      });
      y += vh + sGap;
      img(sl.url, (W - sl.w * slK) / 2, y, sl.w * slK, sl.h * slK); y += sl.h * slK + 1.5;
      rich([[condT, 'R', '#8a857a']], M, y, W - 2 * M, condS, { align: 'center', lh: 1.35 });
      footer(no, true);
    }
    function toc(no) {
      fill(C.paper, 0, 0, W, H);
      header([]);
      let y = HD + 6;
      T('DANH MỤC SẢN PHẨM', M, y, { size: 6.2, w: 'B', c: C.g2, ls: 0.24 }); y += 6.2 * PT * 1.25 + 1;
      T('Mục lục', M, y, { size: 21, w: 'B', lh: 1.15 }); y += 21 * PT * 1.15 + 1;
      T('Bấm vào tên nhóm hàng để chuyển tới trang đó.', M, y, { size: 7.2, c: C.mute }); y += 7.2 * PT * 1.25 + 4;
      const vatGroups = groups.filter(g => g.items.some(p => p.vat)).map(g => g.short);
      const notes = ['Giá trong bảng là ||giá sỉ||' + (policyNo ? ', chưa trừ chiết khấu theo doanh số.' : '.'),
        vatGroups.length && vatGroups.join(', ') + ': giá đã gồm VAT, xuất hóa đơn miễn phí.',
        'Giá có thể thay đổi theo từng đợt, vui lòng liên hệ để nhận bảng giá mới nhất.'].filter(Boolean);
      const nW = W - 2 * M - 7 - 3.6, nS = V2 ? 7.6 : 6.6, nT = V2 ? 8 : 7;
      const nH = 3 * 2 + nT * PT * 1.25 + 1 + notes.reduce((a, s) => a + rich(s.split('||').map((t, i) => [t, i % 2 ? 'B' : 'R', '#4a463e']), 0, 0, nW, nS, { lh: 1.4, measure: true }) + 1.2, 0);
      const entries = [...(policyNo ? [{ i: '%', t: 'Chính sách chiết khấu đại lý', s: tiers.length + ' mức · lên tới ' + maxCk + '%', pg: policyNo, dark: true }] : []),
        ...groups.map((g, k) => ({ i: String(k + 1), t: g.name, s: g.items.length + ' sản phẩm', pg: g.page }))];
      const avail = FT_Y - (V2 ? 5 : 3) - nH - 3.5 - y;
      let ih = 13.2, gap = 2.2;
      if (V2) ih = Math.min(24, (avail - (entries.length - 1) * gap) / entries.length);
      if (entries.length * (ih + gap) - gap > avail) { const k = avail / (entries.length * (ih + gap)); ih = Math.max(8.5, ih * k); gap = Math.max(1, gap * k); }
      // kz: hệ số cỡ chữ theo chiều cao dòng (kiểu mới tới 1,25 lần)
      const kz = Math.min(V2 ? 1.25 : 1, ih / 13.2 * (ih > 13.2 ? 0.6 : 1) + (ih > 13.2 ? 0.4 : 0)), bs = Math.max(6, 8 * kz);
      for (const e of entries) {
        const x = M, w = W - 2 * M;
        box(e.dark ? C.blk : C.white, e.dark ? C.blk : C.line, 0.3, x, y, w, ih, 2.6);
        if (e.dark) gold(x + 3.5, y + (ih - bs) / 2, bs, bs, 2); else fill(C.blk, x + 3.5, y + (ih - bs) / 2, bs, bs, 2);
        T(e.i, x + 3.5 + bs / 2, y + (ih - 10 * kz * PT * 1.25) / 2, { size: 10 * kz, w: 'B', c: e.dark ? C.dark2 : C.g1, align: 'center' });
        const tx = x + 3.5 + bs + 3.2, pw = tw('Tr. ' + e.pg, 'B', 7) + 3.5;
        const ts = 8.2 * Math.max(0.85, kz), ss = 6.4 * Math.max(1, kz * 0.92), ps2 = 7 * Math.max(1, kz * 0.96);
        const t1 = wrap(e.t, 'B', ts, w - (tx - x) - pw - 2)[0];
        const tH = ts * PT * 1.25 + (kz > 1 ? 1.4 : 0) + ss * PT * 1.25;
        T(t1, tx, y + (ih - tH) / 2, { size: ts, w: 'B', c: e.dark ? C.white : C.ink });
        T(e.s, tx, y + (ih - tH) / 2 + ts * PT * 1.25 + (kz > 1 ? 1.4 : 0), { size: ss, c: e.dark ? C.sand : C.mute });
        T('Tr. ' + e.pg, x + w - 3.5, y + (ih - ps2 * PT * 1.25) / 2, { size: ps2, w: 'B', c: e.dark ? C.g1 : C.g3, align: 'right' });
        link(x, y, w, ih, e.pg);
        y += ih + gap;
      }
      y += 3.5 - gap;
      fill('#efe9dc', M, y, W - 2 * M, nH, 2.5);
      let ny = y + 3;
      T('Lưu ý', M + 3.5, ny, { size: nT, w: 'B', c: '#4a463e' }); ny += nT * PT * 1.25 + 1;
      for (const s of notes) {
        doc.setFillColor(...rgb('#4a463e')); doc.circle(M + 3.5 + 1.2, ny + nS * PT * 0.7, 0.45, 'F');
        ny += rich(s.split('||').map((t, i) => [t, i % 2 ? 'B' : 'R', '#4a463e']), M + 3.5 + 3.6, ny, nW, nS, { lh: 1.4 }) + 1.2;
      }
      footer(no);
    }
    function prodPage(pg) {
      fill(V2 ? '#111012' : C.paper, 0, 0, W, H);
      header(pg.blocks.map(b => b.g));
      let y = HD;
      if (V2 && !pg.full) {
        // 2 thẻ chia đều chỗ còn lại (tên nhóm tính trước)
        const heads = pg.blocks.map(b => groupHead(b.g, b.first, 0, true));
        const n = pg.blocks.reduce((a, b) => a + b.items.length, 0), bottom = FT_Y - 3;
        const ch = (bottom - y - heads.reduce((a, b) => a + b, 0) - (n - 1) * 3) / n;
        pg.blocks.forEach(({ g, items, first }) => {
          y += groupHead(g, first, y);
          for (const p of items) { card2(p, y, ch); y += ch + 3; }
        });
        footer(pg.no, true);
        return;
      }
      for (const { g, items, first } of pg.blocks) {
        y += groupHead(g, first, y);
        if (pg.full) watchCard(items[0], y, FT_Y - 3 - y);
        else for (const p of items) { row(p, y); y += ROW + RGAP; }
      }
      footer(pg.no, V2);
    }
    function end(no) {
      img(coverJpg(V2), 0, 0, W, H);
      const X = 8, cx = W / 2;
      const lg = hdLogo ? 22 : 0, iconH = 13, wordH = 4.4;
      const btnH = (phone || zalo) ? 9.5 : 0;
      const hh = lg + 6 + 20 * PT * 1.25 + 1 + 8.6 * PT * 1.25 + 6 + 0.7 + 6 + iconH + 1.4 + wordH + 7 + 3 * 7.6 * PT * 1.6 + 10 + 7.6 * PT * 1.25 + 3.5 + btnH + 5 + 7 * PT * 1.25;
      let y = (H - hh) / 2;
      if (hdLogo) { const lw = lg * hdLogo.r; img(hdLogo.url, cx - lw / 2, y, lw, lg); y += lg; }
      y += 6; T('Cảm ơn Quý đối tác', cx, y, { size: 20, w: 'B', c: C.title, align: 'center' }); y += 20 * PT * 1.25 + 1;
      T('đã tin tưởng và đồng hành cùng PICOM', cx, y, { size: 8.6, c: C.cream, align: 'center' }); y += 8.6 * PT * 1.25 + 6;
      gold(cx - 11, y, 22, 0.7, 0.35); y += 0.7 + 6;
      const iw = iconH * ic.icon.r, ww = wordH * ic.word.r;
      img(ic.icon.url, cx - iw / 2, y, iw, iconH); y += iconH + 1.4; img(ic.word.url, cx - ww / 2, y, ww, wordH); y += wordH + 7;
      const l2 = 7.6 * PT * 1.6;
      T('PHỤ KIỆN HOÀNG ĐẾ', cx, y, { size: 7.6, w: 'B', c: C.g1, ls: 0.06, align: 'center', lh: 1.6 }); y += l2;
      T('Nhà phân phối độc quyền PICOM tại Việt Nam', cx, y, { size: 7.6, c: C.cream, align: 'center', lh: 1.6 }); y += l2;
      T('Đội phát triển thị trường BD Team', cx, y, { size: 6.8, c: C.dim, align: 'center', lh: 1.6 * 7.6 / 6.8 }); y += l2 + 10;
      T('Liên hệ đặt hàng và nhận chính sách riêng', cx, y, { size: 7.6, c: C.sand, align: 'center' }); y += 7.6 * PT * 1.25 + 3.5;
      if (btnH) { buttons(X, y, W - 2 * X, true); y += btnH; }
      if (policyNo) {
        y += 5; const r = T('Xem lại chính sách chiết khấu', cx + 1, y, { size: 7, w: 'S', c: C.g1, align: 'center' });
        chev(cx + 1 - r.w / 2 - 1.2, y + r.h / 2, 2.2, -1, C.g1);
        link(cx - r.w / 2 - 2, y, r.w + 2, r.h, policyNo);
      }
      T(`Tài liệu dành riêng cho ${partner}` + (code ? ' · Mã ' + code : '') + (date ? ' · ' + date : ''), cx, H - 6 - 5.6 * PT * 1.25, { size: 5.6, c: '#7d776a', align: 'center' });
    }

    pages.forEach((pg, i) => {
      if (i) doc.addPage([W, H], 'portrait');
      if (pg.kind === 'cover') cover();
      else if (pg.kind === 'policy') policy(pg.no);
      else if (pg.kind === 'toc') toc(pg.no);
      else if (pg.kind === 'end') end(pg.no);
      else prodPage(pg);
    });
    return { blob: doc.output('blob'), pages: N, products: total, sections: groups.length };
  }

  return { model, build, levelAll, toNum, fmtN };
})();
