// Đọc ảnh tờ rơi sản phẩm (ví dụ ảnh đồng hồ PICOM): lấy tên, giá, phân loại, tính năng, VAT và tách ảnh sản phẩm.
// Dùng Tesseract.js (chạy ngay trên máy, không gửi ảnh đi đâu). Thư viện chỉ tải khi anh thêm ảnh.
window.FlyerOCR = (() => {
  const TV = '5.1.1';
  const CDN = 'https://cdn.jsdelivr.net/npm/';
  let worker = null, loading = null;

  const loadScript = src => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Không tải được bộ đọc chữ')); document.head.append(s);
  });
  async function getWorker() {
    if (worker) return worker;
    if (!loading) loading = (async () => {
      if (!window.Tesseract) await loadScript(CDN + 'tesseract.js@' + TV + '/dist/tesseract.min.js');
      worker = await Tesseract.createWorker('vie', 1, {
        workerPath: CDN + 'tesseract.js@' + TV + '/dist/worker.min.js',
        corePath: CDN + 'tesseract.js-core@' + TV,
        langPath: CDN + '@tesseract.js-data/vie/4.0.0_best_int',
      });
      return worker;
    })().catch(e => { loading = null; throw e; });
    return loading;
  }
  async function done() { if (worker) { const w = worker; worker = null; loading = null; try { await w.terminate(); } catch (e) {} } }

  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  // ảnh xám, đảo màu hoặc giữ nguyên: chữ trắng trên nền đỏ đọc tốt khi đảo màu
  function gray(src, W, H, mode) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, W, H);
    const id = x.getImageData(0, 0, W, H), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      let v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (mode === 'inv') v = 255 - v; else if (mode === 'bin') v = v > 185 ? 0 : 255;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    x.putImageData(id, 0, 0);
    return c;
  }

  // sửa vài lỗi đọc dấu hay gặp
  const FIX = [
    [/Đ[ÒÔÓỒ]NG\s+H[ÒỖOÔ](?![A-Za-zÀ-ỹ])/g, 'ĐỒNG HỒ'], [/đ[òôóồ]ng\s+h[òỗoô](?![A-Za-zÀ-ỹ])/g, 'đồng hồ'],
    [/\bH[ÒO]NG\b/g, 'HỒNG'], [/\bTR[ÁAĂÂ]NG\b/g, 'TRẮNG'], [/(?<![A-Za-zÀ-ỹ])[ÓO]P\b/g, 'ỐP'], [/\bD[ẦẤ]Y(?![A-Za-zÀ-ỹ])/g, 'DÂY'], [/\bC[ỎÓ](?![A-Za-zÀ-ỹ])/g, 'CỔ'],
    [/(?<![A-Za-zÀ-ỹ])Đ[ẠA]M(?![A-Za-zÀ-ỹ])/g, 'ĐẬM'], [/\bK[ÉE]T(?![A-Za-zÀ-ỹ])/g, 'KẾT'], [/\bM[ÕOỐ]I NGÀY/g, 'MỖI NGÀY'], [/\bCH[ÁA]T\b/g, 'CHẤT'],
    [/ti[êệ]p\b/g, 'tiếp'], [/cao cập/g, 'cao cấp'], [/móng nhẹ/g, 'mỏng nhẹ'], [/s[Il]licon[ec]\b/g, 'silicone'],
    [/\bW[Ii][FT][Ii1]\b/g, 'WiFi'], [/Báo hành/g, 'Bảo hành'], [/dộc lập/g, 'độc lập'], [/đeo cô\b/g, 'đeo cổ'],
    [/\bhông\b/g, 'hồng'], [/\bđcn\b/g, 'đen'], [/chát lượng/g, 'chất lượng'], [/Báo thức/g, 'Báo thức'],
    [/\s+([,.;:])/g, '$1'], [/([,;])(?=[A-Za-zÀ-ỹ])/g, '$1 '],
  ];
  const fix = s => FIX.reduce((t, [a, b]) => t.replace(a, b), s.replace(/\s+/g, ' ').trim());

  async function lines(w, cv) {
    const r = await w.recognize(cv);
    return (r.data.lines || []).map(l => ({ t: l.text.trim(), c: l.confidence, y0: l.bbox.y0, y1: l.bbox.y1, x0: l.bbox.x0, x1: l.bbox.x1, h: l.bbox.y1 - l.bbox.y0 }))
      .filter(l => l.t);
  }
  // gộp kết quả 2 lần đọc: cùng một dòng thì lấy lần đọc tin cậy hơn
  function mergeLines(a, b) {
    const all = [...a, ...b].filter(l => l.c >= 60 && /[A-Za-zÀ-ỹ0-9]{2,}/.test(l.t)).sort((p, q) => q.c - p.c);
    const out = [];
    const yo = (o, l) => Math.min(o.y1, l.y1) - Math.max(o.y0, l.y0) > 0.5 * Math.min(o.h, l.h);
    const xo = (o, l) => Math.min(o.x1, l.x1) - Math.max(o.x0, l.x0) > 0.3 * Math.min(o.x1 - o.x0, l.x1 - l.x0);
    for (const l of all) if (!out.some(o => yo(o, l) && xo(o, l))) out.push(l);
    // các mảnh cùng hàng (2 cột) nối lại thành 1 dòng, trái trước phải sau
    const rows = [];
    for (const l of out.sort((p, q) => p.x0 - q.x0)) {
      const r = rows.find(r => yo(r, l));
      if (r) { r.t += ' ' + l.t; r.x1 = Math.max(r.x1, l.x1); r.y0 = Math.min(r.y0, l.y0); r.y1 = Math.max(r.y1, l.y1); r.h = Math.max(r.h, l.h); r.c = Math.min(r.c, l.c); }
      else rows.push({ ...l });
    }
    return rows.sort((p, q) => p.y0 - q.y0);
  }

  const PRICE = /(\d{1,3}(?:[.,]\d{3})+)\s*(VN[ĐD]|Đ|đ)?/;
  const fmt = s => Number(s.replace(/[^\d]/g, '')).toLocaleString('vi-VN').replace(/,/g, '.');

  // tách ảnh sản phẩm: vùng trống chữ lớn nhất, rồi lấy các khối ảnh lớn trong vùng đó
  function photos(img, W, H, ls) {
    const good = ls.filter(l => l.c >= 80 && l.x1 - l.x0 >= W * 0.3).sort((p, q) => p.y0 - q.y0);
    let best = null, prev = 0;
    for (const l of [...good, { y0: H, y1: H }]) {
      const g = l.y0 - prev;
      if (!best || g > best.g) best = { g, y0: prev, y1: l.y0 };
      prev = Math.max(prev, l.y1);
    }
    if (!best || best.g < H * 0.18) return [];
    const by0 = Math.round(best.y0 + 4), by1 = Math.round(best.y1 - 4);
    // lưới nhỏ để tìm khối khác màu nền
    const k = Math.min(1, 240 / W), gw = Math.max(1, Math.round(W * k)), gh = Math.max(1, Math.round((by1 - by0) * k));
    const c = document.createElement('canvas'); c.width = gw; c.height = gh;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, by0, W, by1 - by0, 0, 0, gw, gh);
    const d = x.getImageData(0, 0, gw, gh).data;
    // màu nền: màu hay gặp nhất ở viền vùng
    const cnt = new Map();
    const key = i => (d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4);
    for (let xx = 0; xx < gw; xx++) for (const yy of [0, gh - 1]) { const kk = key((yy * gw + xx) * 4); cnt.set(kk, (cnt.get(kk) || 0) + 1); }
    for (let yy = 0; yy < gh; yy++) for (const xx of [0, gw - 1]) { const kk = key((yy * gw + xx) * 4); cnt.set(kk, (cnt.get(kk) || 0) + 1); }
    const bg = [...cnt.entries()].sort((p, q) => q[1] - p[1])[0][0].split(',').map(v => v * 16 + 8);
    const on = new Uint8Array(gw * gh);
    for (let i = 0; i < gw * gh; i++) on[i] = Math.abs(d[i * 4] - bg[0]) + Math.abs(d[i * 4 + 1] - bg[1]) + Math.abs(d[i * 4 + 2] - bg[2]) > 30 ? 1 : 0;
    const seen = new Uint8Array(gw * gh), boxes = [];
    for (let s = 0; s < gw * gh; s++) {
      if (!on[s] || seen[s]) continue;
      let x0 = gw, y0 = gh, x1 = 0, y1 = 0, n = 0; const st = [s]; seen[s] = 1;
      while (st.length) {
        const p = st.pop(), px = p % gw, py = (p - px) / gw; n++;
        if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
        for (const q of [p - 1, p + 1, p - gw, p + gw]) {
          if (q < 0 || q >= gw * gh || seen[q] || !on[q]) continue;
          if ((q === p - 1 && px === 0) || (q === p + 1 && px === gw - 1)) continue;
          seen[q] = 1; st.push(q);
        }
      }
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      if (area < gw * gh * 0.012 || x1 - x0 <= gw * 0.08 || y1 - y0 <= gh * 0.08) continue;
      if (y1 - y0 < (x1 - x0) * 0.3 || (y0 === 0 && x1 - x0 > gw * 0.6)) continue; // dải dài mỏng hoặc phần khung phía trên lấn xuống
      // bỏ mảng màu trơn (ví dụ viền khung đỏ): ảnh thật có nhiều màu khác nhau
      let sm = 0, sq = 0, m = 0;
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) { const i = (yy * gw + xx) * 4, v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; sm += v; sq += v * v; m++; }
      if (Math.sqrt(sq / m - (sm / m) ** 2) < 22) continue;
      boxes.push({ x0, y0, x1, y1, area });
    }
    // lấy tất cả ảnh: ảnh lớn nhất làm ảnh chính, các ảnh còn lại theo thứ tự đọc (trên xuống, trái sang)
    boxes.sort((p, q) => q.area - p.area);
    const main = boxes.slice(0, 1), rest = boxes.slice(1);
    const row = b => Math.round(b.y0 / (gh * 0.12));
    rest.sort((p, q) => row(p) - row(q) || p.x0 - q.x0);
    const pick = [...main, ...rest];
    const cut = (sx, sy, sw, sh) => {
      const kk = Math.min(1, 1100 / Math.max(sw, sh)), o = document.createElement('canvas');
      o.width = Math.round(sw * kk); o.height = Math.round(sh * kk);
      const ox = o.getContext('2d'); ox.fillStyle = '#fff'; ox.fillRect(0, 0, o.width, o.height);
      ox.imageSmoothingQuality = 'high'; ox.drawImage(img, sx, sy, sw, sh, 0, 0, o.width, o.height);
      return { url: o.toDataURL('image/jpeg', 0.9), w: o.width, h: o.height };
    };
    if (!pick.length) return [cut(0, by0, W, by1 - by0)];
    return pick.map(b => {
      const sx = Math.max(0, b.x0 / k), sy = by0 + Math.max(0, b.y0 / k);
      return cut(sx, sy, Math.min(W - sx, (b.x1 - b.x0 + 1) / k), Math.min(by1 - sy, (b.y1 - b.y0 + 1) / k));
    });
  }

  // đọc 1 ảnh, trả về thông tin sản phẩm hoặc null nếu không phải tờ rơi có giá
  async function read(file) {
    const url = URL.createObjectURL(file);
    try {
      const im = await loadImg(url);
      const W0 = im.naturalWidth, H0 = im.naturalHeight;
      const k = Math.min(1, 1200 / W0), W = Math.round(W0 * k), H = Math.round(H0 * k);
      const w = await getWorker();
      const A = await lines(w, gray(im, W, H, 'inv'));
      const B = await lines(w, gray(im, W, H, 'norm'));
      let ls = mergeLines(A, B).map(l => ({ ...l, t: fix(l.t) }));

      const pl = ls.filter(l => PRICE.test(l.t)).sort((p, q) => q.h - p.h)[0];
      if (!pl) return null;
      const price = fmt(pl.t.match(PRICE)[1]);
      const top = ls.filter(l => l.y1 <= pl.y0);
      // tên: dòng chữ to nhất phía trên giá; nếu sót thì đọc riêng khoảng trống giữa dòng loại hàng và dòng VAT
      let cat = top[0] && top[0].y0 < H * 0.12 && top[0].t === top[0].t.toUpperCase() ? top[0] : null;
      let nameL = top.filter(l => l !== cat && !/VAT/i.test(l.t)).sort((p, q) => q.h - p.h)[0];
      if (cat && (!nameL || nameL.h < cat.h * 1.05)) {
        const next = top.find(l => l.y0 > cat.y1 + 2);
        const gy0 = cat.y1 + 2, gy1 = next ? next.y0 - 2 : Math.min(H, cat.y1 + cat.h * 3);
        if (gy1 - gy0 > cat.h * 0.8) {
          const s = document.createElement('canvas'), sw = Math.round(W * 0.8), sh = Math.round(gy1 - gy0), kk = Math.min(1, 480 / sw);
          s.width = Math.round(sw * kk); s.height = Math.round(sh * kk);
          s.getContext('2d').drawImage(gray(im, W, H, 'bin'), W * 0.1, gy0, sw, sh, 0, 0, s.width, s.height);
          await w.setParameters({ tessedit_pageseg_mode: '7' });
          const r = await w.recognize(s);
          await w.setParameters({ tessedit_pageseg_mode: '6' });
          const t = fix(r.data.text.replace(/^[^A-Za-zÀ-ỹ0-9]+/, '')).replace(/([A-ZĐ]{4,})([A-Z]\d)/, '$1 $2');
          if (t.length >= 3 && r.data.confidence >= 0) nameL = { t, h: cat.h * 1.5, y0: gy0, y1: gy1, c: r.data.confidence };
        }
      }
      if (!nameL) nameL = cat;
      if (!nameL) return null;
      const vat = ls.some(l => /\bVAT\b/i.test(l.t)) ? 'yes' : '';
      const after = ls.filter(l => l.y0 >= pl.y1 - 2);
      const feats = [];
      let variant = '';
      for (const l of after) {
        if (/^\d\s*[.)]/.test(l.t) || /\s\d\s*[.)]\s/.test(l.t)) {
          const parts = l.t.split(/\s+(?=\d\s*[.)]\s*\S)/);
          parts.forEach((p, i) => {
            const m = p.match(/^(\d)\s*[.)]\s*(.+)$/);
            if (m) return feats.push({ n: +m[1], t: m[2].trim() });
            // số đầu dòng đọc sai (ví dụ "1." thành "TẾ"): suy ra từ số ở cột bên cạnh
            const nx = i === 0 && parts[1] && parts[1].match(/^(\d)/);
            if (nx && +nx[1] > 4) feats.push({ n: +nx[1] - 4, t: p.replace(/^[A-ZÀ-Ỹ]{1,3}\s+(?=[A-ZÀ-Ỹ])/, '').trim() });
            else if (feats.length) feats[feats.length - 1].t += ' ' + p;
          });
        } else if (!variant && !feats.length && l.y0 - pl.y1 < pl.h * 1.5 && l.t.length > 2) variant = l.t;
      }
      feats.sort((p, q) => p.n - q.n);
      const desc = [variant, ...feats.map(f => f.t)].filter(Boolean).join(' · ');
      const pics = photos(im, W0, H0, ls.map(l => ({ ...l, x0: l.x0 / k, x1: l.x1 / k, y0: l.y0 / k, y1: l.y1 / k })));
      return { group: cat && cat !== nameL ? cat.t.toUpperCase() : '', name: nameL.t, price, vat, desc, pics };
    } finally { URL.revokeObjectURL(url); }
  }
  return { read, done };
})();
