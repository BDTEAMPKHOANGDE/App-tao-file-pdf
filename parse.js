// Đọc file PDF bảng giá (dạng bảng xuất từ Excel) và tách thành nhóm hàng, sản phẩm, ảnh.
window.QuoteParser = (() => {
  const S = 3; // độ phân giải khi cắt ảnh (3 = 216 dpi)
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
    const max = opts.max || 720, k = Math.min(1, max / Math.max(cw, ch));
    const o = document.createElement('canvas');
    o.width = Math.round(cw * k); o.height = Math.round(ch * k);
    const oc = o.getContext('2d');
    oc.fillStyle = '#fff'; oc.fillRect(0, 0, o.width, o.height);
    oc.imageSmoothingQuality = 'high';
    oc.drawImage(cv, x0 + bx0, y0 + by0, cw, ch, 0, 0, o.width, o.height);
    const url = o.toDataURL('image/jpeg', 0.9);
    o.width = o.height = 0;
    return { url, w: Math.round(cw * k), h: Math.round(ch * k) };
  }

  const isPrice = s => /\d{1,3}([.,]\d{3})+|\d{4,}/.test(s);
  const VAT = /\(?\s*GI[ÁA]\s*(Đ[ÃA]\s*|CH[ƯU]A\s*)?BAO\s*G[ỒO]M\s*VAT\s*\)?/iu;

  function splitName(raw) {
    const m = raw.match(VAT);
    let vat = null, name = raw;
    if (m) { vat = /CH[ƯU]A/i.test(m[0]) ? 'no' : 'yes'; name = raw.replace(VAT, ' '); }
    name = clean(name.replace(/\(\s*\)/g, '')).replace(/[(\s]+$/, '');
    return { name, vat };
  }

  async function parse(file, onProgress) {
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise;
    const out = { title: '', notes: [], sections: [], pages: pdf.numPages };
    let cur = null;
    const carry = {};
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
      // vẽ trang để cắt ảnh
      const vp = page.getViewport({ scale: S });
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;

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
                if (im) sec.items.push({ type: 'pic', img: im, wide: (r.x1 - r.x0) > 0.42 * (hx1 - hx0) });
              }
            } else if (ht) {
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
        const bi = imgs.filter(r => (r.y0 + r.y1) / 2 > y0 && (r.y0 + r.y1) / 2 < y1);
        const seps = VG.filter(g => g.c > left + 2 && g.c < right - 2 && cover(g, y0, y1) >= 0.35 * (y1 - y0)).map(g => g.c);
        const edges = [left, ...seps, right];
        const all = textOf(bt);
        if (!seps.length && !bi.length) { // dòng tiêu đề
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
              c.text = textOf(c.texts);
              c.imgs = bi.filter(r => { const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2; return cx >= a && cx < b && cy > c.y0 && cy < c.y1; });
              cells.push(c);
            }
            const tl = cells.reduce((s, c) => s + c.text.length, 0), ic = cells.reduce((s, c) => s + c.imgs.length, 0);
            cols.push({ j, cells, tl, ic, img: j >= 1 && ic > 0 && tl < 6 });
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
            return { label: det.join(' · '), price: clean(pc.text), status: st ? st.text : '' };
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
        if (/\bSTT\b|TÊN SẢN PHẨM|TÊN SP/i.test(all) && !bi.length) { flushBlock(); continue; } // dòng tên cột
        // phần khác (ví dụ bảng cường lực): giữ nguyên dạng ảnh
        seenContent = true;
        if (block && Math.abs(block.y1 - 1 - y0) < 1.5) block.y1 = y1 + 1;
        else { flushBlock(); block = { x0: left - 1, x1: right + 1, y0: y0 - 1, y1: y1 + 1, bands: [] }; }
        block.bands.push({ y0, y1, img: bi.length > 0 });
      }
      flushBlock();
      cv.width = cv.height = 0;
      page.cleanup();
    }
    for (const k in carry) if (carry[k] && cur) cur.items.push({ type: 'title', text: carry[k] });
    out.sections = out.sections.filter(s => s.items.length);
    await pdf.destroy();
    return out;
  }
  return { parse };
})();
