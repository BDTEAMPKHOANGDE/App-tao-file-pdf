// Dựng file PDF mới: khổ điện thoại (mặc định, chữ to) hoặc khổ A4 để in.
window.QuoteBuilder = (() => {
  let W = 210, H = 297, M = 12, CW = W - 2 * M;
  const PT = 0.3528;
  const C = {
    ink: [17, 17, 17], muted: [92, 92, 92], soft: [140, 140, 140], line: [222, 222, 218], yellow: [255, 230, 0],
    concrete: [238, 238, 234], white: [255, 255, 255], green: [21, 128, 61], greenBg: [220, 244, 228],
    red: [185, 28, 28], redBg: [254, 226, 226], amber: [133, 77, 14], amberBg: [254, 243, 199]
  };
  const fmtPrice = s => {
    const t = (s || '').trim();
    if (/^\d{1,3}([.,]\d{3})+$/.test(t) || /^\d{4,}$/.test(t)) return Number(t.replace(/[.,]/g, '')).toLocaleString('vi-VN').replace(/,/g, '.') + ' đ';
    const k = t.match(/^(\d{1,4})\s*K$/i); // "10K" = 10.000 đ
    if (k) return (Number(k[1]) * 1000).toLocaleString('vi-VN').replace(/,/g, '.') + ' đ';
    return t;
  };
  const statusOf = s => {
    if (/H[ẾE]T/i.test(s || '')) return { t: 'Hết hàng', fg: C.red, bg: C.redBg, out: true };
    if (/C[ÒO]N\s*[ÍI]T/i.test(s || '')) return { t: 'Còn ít', fg: C.amber, bg: C.amberBg };
    if (/C[ÒO]N/i.test(s || '')) return { t: 'Còn hàng', fg: C.green, bg: C.greenBg };
    return s ? { t: s, fg: C.muted, bg: C.concrete } : null;
  };
  const cap = s => s; // giữ nguyên chữ hoa/thường như bản gốc

  function build(data, opt) {
    const { jsPDF } = window.jspdf;
    const phone = opt.size !== 'a4';
    if (phone) { W = 120; H = 250; M = 6; } else { W = 210; H = 297; M = 12; }
    CW = W - 2 * M;
    const doc = new jsPDF({ unit: 'mm', format: [W, H], orientation: 'portrait', compress: true });
    doc.addFileToVFS('r.ttf', BVP.Regular); doc.addFont('r.ttf', 'R', 'normal');
    doc.addFileToVFS('s.ttf', BVP.SemiBold); doc.addFont('s.ttf', 'S', 'normal');
    doc.addFileToVFS('b.ttf', BVP.Bold); doc.addFont('b.ttf', 'B', 'normal');
    const f = (w, size, col) => { doc.setFont(w, 'normal'); doc.setFontSize(size); doc.setTextColor(...(col || C.ink)); };
    const lh = size => size * PT * 1.32;
    // ảnh đã gắn hình chìm logo (app.js chuẩn bị sẵn), không có thì dùng ảnh gốc
    const U = u => (opt.wm && opt.wm.get(u)) || u;
    const logo = opt.wm && window.BRAND_LOGO;
    const title = opt.title || data.title || 'Bảng giá';
    const sub = opt.subtitle ?? (data.notes[0] || '');
    const foot = [opt.contact, sub].filter(Boolean)[0] || title;

    // lọc theo tuỳ chọn
    const fold = t => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
    const q = fold((opt.q || '').trim());
    const sections = data.sections.map(s => ({
      name: s.name,
      items: (opt.only && !opt.only.includes(s.name)) ? [] : s.items.map(it => {
        if (it.type !== 'product') return q ? null : it;
        if (q && !fold(it.name + ' ' + it.desc + ' ' + it.variants.map(v => v.label).join(' ')).includes(q)) return null;
        const st = opt.status || (opt.hideOut ? 'in' : 'all');
        if (st === 'all') return it;
        const v = it.variants.filter(v => st === 'in' ? !statusOf(v.status)?.out : !!statusOf(v.status)?.out);
        if (v.length === it.variants.length) return it;
        return v.length ? { ...it, variants: v } : null;
      }).filter(Boolean)
    })).filter(s => s.items.length);
    // tách ghi chú dính sau giá, ví dụ "42.000 (Mua 10 tặng 5)"
    for (const s of sections) s.items = s.items.map(it => {
      if (it.type !== 'product') return it;
      let desc = it.desc;
      const variants = it.variants.map(v => {
        const m = (v.price || '').match(/^\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,})\s*(?:đ|vnđ|vnd)?\s*([^\d.,\s].*)$/i);
        if (!m || /SALE/i.test(m[2])) return v;
        const note = m[2].replace(/^[(\s-]+|[)\s]+$/g, '').trim();
        if (!note) return { ...v, price: m[1] };
        if (it.variants.length === 1 && !v.label) { desc = [desc, note].filter(Boolean).join(' · '); return { ...v, price: m[1] }; }
        return { ...v, price: m[1], label: [v.label, note].filter(Boolean).join(' · ') };
      });
      return { ...it, desc, variants };
    });
    const nProducts = sections.reduce((n, s) => n + s.items.filter(i => i.type === 'product').length, 0);

    const pill = (x, y, txt, fg, bg, size = 7.5, align = 'left') => {
      f('S', size, fg);
      const w = doc.getTextWidth(txt) + 4, h = size * PT + 2.2;
      const px = align === 'right' ? x - w : x;
      doc.setFillColor(...bg); doc.roundedRect(px, y, w, h, h / 2, h / 2, 'F');
      doc.text(txt, px + 2, y + h / 2, { baseline: 'middle' });
      return { w, h };
    };

    let y = 0, secName = '';
    // thanh thư mục: tên ngắn các nhóm hàng, bấm để chuyển trang
    const short = n => n.replace(/\s*(WK\s*)?CHÍNH\s*HÃNG\s*$/i, '').trim() || n;
    const navItems = [{ t: 'Mục lục', i: -1 }, ...sections.map((s, i) => ({ t: short(s.name), i }))];
    let navSize = 7.5, navRows;
    const layoutNav = size => {
      f('S', size); const rows = [[]]; let x = 0;
      for (const it of navItems) {
        it.w = doc.getTextWidth(it.t) + 5;
        if (x + it.w > CW && rows[rows.length - 1].length) { rows.push([]); x = 0; }
        rows[rows.length - 1].push(it); x += it.w + 1.6;
      }
      return rows;
    };
    navRows = layoutNav(navSize);
    if (navRows.length > 1) { navSize = 6.8; navRows = layoutNav(navSize); }
    const navH = 6, navY = 6;
    const navBottom = navY + navRows.length * (navH + 1.6) - 1.6;
    const digits = t => (t || '').replace(/[^\d+]/g, '');
    const tel = digits(opt.phone), zalo = digits(opt.zalo).replace(/^\+?84/, '0');
    const hasCt = !!(tel || zalo);
    const top = navBottom + 8, bottom = H - (hasCt ? 19 : 16);
    // nút Gọi / Zalo, bấm được trong trình xem PDF
    const ctButtons = (x, yy, size) => {
      const items = [];
      if (tel) items.push({ t: 'Gọi ' + opt.phone.trim(), url: 'tel:' + tel, bg: [21, 128, 61] });
      if (zalo) items.push({ t: 'Zalo ' + opt.zalo.trim(), url: 'https://zalo.me/' + zalo, bg: [0, 104, 255] });
      const h = size * PT + 3.4;
      for (const it of items) {
        f('B', size, C.white); const w = doc.getTextWidth(it.t) + 6;
        doc.setFillColor(...it.bg); doc.roundedRect(x, yy, w, h, h / 2, h / 2, 'F');
        doc.text(it.t, x + 3, yy + h / 2, { baseline: 'middle' });
        doc.link(x, yy, w, h, { url: it.url });
        x += w + 2.5;
      }
      return h;
    };
    const pageSec = {};
    const runHeader = () => {
      pageSec[doc.getCurrentPageInfo().pageNumber] = secName;
      doc.setDrawColor(...C.line); doc.setLineWidth(0.3); doc.line(M, navBottom + 3, W - M, navBottom + 3);
    };
    const newPage = () => { doc.addPage(); runHeader(); y = top; };
    const ensure = h => { if (y + h > bottom) newPage(); };

    // ---- Trang "Hướng dẫn sử dụng file thông minh" ----
    const GUIDE = 'Hướng dẫn sử dụng file thông minh';
    const drawGuide = (withHead) => {
      const ix = M + 11, iw = CW - 11;
      if (withHead) {
        ensure(24);
        doc.setFillColor(...C.yellow); doc.roundedRect(M, y, CW, 13, 2.5, 2.5, 'F');
        f('B', phone ? 12.5 : 14, C.ink); doc.text(GUIDE.toUpperCase(), M + 5, y + 6.5, { baseline: 'middle', maxWidth: CW - 8 });
        y += 19;
      }
      const chip = (x, yy, t, on) => {
        f(on ? 'B' : 'S', 7.5, on ? C.ink : C.muted); const w = doc.getTextWidth(t) + 5;
        doc.setFillColor(...(on ? C.yellow : C.concrete)); doc.roundedRect(x, yy, w, 6, 1.6, 1.6, 'F');
        doc.text(t, x + 2.5, yy + 3, { baseline: 'middle' }); return w;
      };
      const btn = (x, yy, t, bg, url) => {
        f('B', 8.5, C.white); const w = doc.getTextWidth(t) + 6, h = 8.5 * PT + 3.4;
        doc.setFillColor(...bg); doc.roundedRect(x, yy, w, h, h / 2, h / 2, 'F');
        doc.text(t, x + 3, yy + h / 2, { baseline: 'middle' }); if (url) doc.link(x, yy, w, h, { url }); return w;
      };
      const pills = (yy, list) => {
        let x = ix, row = yy, h = 0;
        for (const [t, fg, bg] of list) { f('S', 7.5); const w = doc.getTextWidth(t) + 4; if (x + w > ix + iw) { x = ix; row += h + 2; } h = pill(x, row, t, fg, bg).h; x += w + 2; }
        return row + h - yy;
      };
      const steps = [
        { t: 'Mở mục lục', d: 'Trang đầu có mục lục. Bấm vào tên nhóm hàng để nhảy thẳng tới trang đó.', h: 8, ill: yy => {
          doc.setDrawColor(...C.line); doc.setLineWidth(0.25); doc.roundedRect(ix, yy, iw, 8, 1.5, 1.5, 'S');
          doc.setFillColor(...C.yellow); doc.roundedRect(ix + 2, yy + 1.25, 5.5, 5.5, 1.2, 1.2, 'F');
          f('B', 8, C.ink); doc.text('1', ix + 4.75, yy + 4, { align: 'center', baseline: 'middle' });
          f('S', 8.5, C.ink); doc.text(short(sections[0] ? sections[0].name : 'SẠC DỰ PHÒNG'), ix + 10.5, yy + 4, { baseline: 'middle' });
          f('B', 8.5, C.ink); doc.text('Tr. 2', ix + iw - 2.5, yy + 4, { baseline: 'middle', align: 'right' });
          doc.link(ix, yy, iw, 8, { pageNumber: 1 });
        } },
        { t: 'Thanh thư mục ở đầu mỗi trang', d: 'Bấm tên nhóm để chuyển nhóm hàng. Nhóm đang xem được tô vàng. Bấm "Mục lục" để về trang đầu.', h: 6, ill: yy => {
          let x = ix; x += chip(x, yy, 'Mục lục') + 1.6;
          const names = sections.length ? sections.slice(0, 3).map(s => short(s.name)) : ['SẠC DỰ PHÒNG', 'CÁP SẠC', 'BỘ SẠC'];
          names.forEach((t, k) => { f('S', 7.5); if (x + doc.getTextWidth(t) + 5 <= ix + iw) x += chip(x, yy, t, k === 0) + 1.6; });
        } },
        { t: 'Đọc nhãn màu', d: 'Xanh là còn hàng, vàng là còn ít, đỏ là hết hàng. Nhãn Hàng mới, Tăng giá, Giảm giá cho biết thay đổi so với đợt trước.',
          list: [['Còn hàng', C.green, C.greenBg], ['Còn ít', C.amber, C.amberBg], ['Hết hàng', C.red, C.redBg], ['Giá đã gồm VAT', C.muted, C.concrete], ['Giá chưa gồm VAT', C.amber, C.amberBg],
            ['Hàng mới', C.ink, C.yellow], ['Tăng giá', C.white, [200, 30, 30]], ['Giảm giá', C.white, C.green]] },
        { t: 'Gọi hoặc nhắn Zalo để đặt hàng', d: 'Bấm nút xanh lá để gọi ngay, nút xanh dương để mở Zalo nhắn tin. Nút có ở cuối mỗi trang.', h: 8.5 * PT + 3.4, ill: yy => {
          let x = ix;
          x += btn(x, yy, tel ? 'Gọi ' + opt.phone.trim() : 'Gọi điện', [21, 128, 61], tel ? 'tel:' + tel : '') + 2.5;
          btn(x, yy, zalo ? 'Zalo ' + opt.zalo.trim() : 'Zalo', [0, 104, 255], zalo ? 'https://zalo.me/' + zalo : '');
        } },
        { t: 'Nếu bấm không được', d: 'Lưu file vào Tệp (iPhone) hoặc mở bằng trình đọc PDF (Android) rồi bấm lại. Chụm hai ngón để phóng to.' }
      ];
      steps.forEach((st, k) => {
        f('B', 11.5); const tl = doc.splitTextToSize(st.t, iw);
        f('R', 9.5); const dl = doc.splitTextToSize(st.d, iw);
        const listH = st.list ? 16 : 0;
        const need = tl.length * lh(11.5) + dl.length * lh(9.5) + (st.h ? st.h + 2 : 0) + listH + 3;
        ensure(need);
        doc.setFillColor(...C.ink); doc.circle(M + 3.8, y + 1.2, 3.8, 'F');
        f('B', 9, C.yellow); doc.text(String(k + 1), M + 3.8, y + 1.3, { align: 'center', baseline: 'middle' });
        f('B', 11.5, C.ink); doc.text(tl, ix, y + 2.6, { lineHeightFactor: 1.32 }); let yy = y + 2.6 + tl.length * lh(11.5) - 0.6;
        f('R', 9.5, C.muted); doc.text(dl, ix, yy + 1, { lineHeightFactor: 1.32 }); yy += dl.length * lh(9.5) + 1.5;
        if (st.ill) { st.ill(yy); yy += st.h + 2; }
        if (st.list) { yy += pills(yy, st.list) + 2; }
        y = yy + 2;
        if (k < steps.length - 1) { doc.setDrawColor(...C.line); doc.setLineWidth(0.25); doc.line(ix, y - 1, W - M, y - 1); y += 3.5; }
      });
    };
    let guidePage = 0;
    if (opt.guideOnly) {
      // file hướng dẫn riêng: một dải tiêu đề rồi các bước
      doc.setFillColor(...C.ink); doc.rect(0, 0, W, 40, 'F');
      doc.setFillColor(...C.yellow); doc.rect(M, 9, 14, 2, 'F');
      f('B', phone ? 17 : 22, C.white); const gl = doc.splitTextToSize('HƯỚNG DẪN SỬ DỤNG FILE BẢNG GIÁ THÔNG MINH', CW);
      doc.text(gl, M, 20, { lineHeightFactor: 1.15 });
      f('S', 9.5, C.yellow); doc.text(opt.subtitle || 'Xem nhanh trong 1 phút', M, 20 + gl.length * (phone ? 17 : 22) * PT * 1.15 + 1.5);
      y = 48; pageSec[1] = '';
      drawGuide(false);
      const n = doc.getNumberOfPages();
      for (let i = 1; i <= n; i++) {
        doc.setPage(i);
        doc.setDrawColor(...C.line); doc.setLineWidth(0.3); doc.line(M, H - 11.5, W - M, H - 11.5);
        f('R', 7.5, C.soft); doc.text(opt.contact || title, M, H - 7, { maxWidth: CW - 30 });
        f('S', 7.5, C.muted); doc.text('Trang ' + i + ' / ' + n, W - M, H - 7, { align: 'right' });
      }
      doc.setProperties({ title: 'Hướng dẫn sử dụng file bảng giá', creator: 'Sắp xếp bảng giá' });
      return { blob: doc.output('blob'), pages: n, products: 0, sections: 0 };
    }

    // ---- Trang bìa ----
    const ts = phone ? 19 : 24;
    f('B', ts, C.white);
    const tl = doc.splitTextToSize(title, logo ? CW - (phone ? 19 : 24) : CW);
    let cy = 30 + (tl.length - 1) * ts * PT * 1.15 + 9;
    f('S', 11); const sl = sub ? doc.splitTextToSize(sub, CW) : [];
    const nPics = sections.reduce((n, s) => n + (s.name === 'HÌNH ẢNH' ? s.items.length : 0), 0);
    const info = [opt.date ? 'Áp dụng từ ' + opt.date : '', nProducts ? nProducts + ' sản phẩm' : '', nPics ? nPics + ' ảnh' : '', sections.length + ' nhóm hàng'].filter(Boolean).join('  ·  ');
    f('R', 9); const nl = opt.note ? doc.splitTextToSize(opt.note, CW) : [];
    const ch = data.changes;
    const chTxt = ch ? 'Cập nhật: ' + [ch.added && ch.added + ' hàng mới', ch.up && ch.up + ' tăng giá', ch.down && ch.down + ' giảm giá', ch.out && ch.out + ' mới hết hàng', ch.back && ch.back + ' có hàng lại'].filter(Boolean).join(' · ') : '';
    f('S', 9); const chl = chTxt && ch && (ch.added || ch.up || ch.down || ch.out || ch.back) ? doc.splitTextToSize(chTxt, CW) : [];
    f('S', 9.5); const cl = opt.contact ? doc.splitTextToSize(opt.contact, CW) : [];
    const bandH = cy + sl.length * lh(11) + (nl.length ? nl.length * lh(9) + 1 : 0) + 6 + cl.length * lh(9.5) + 8 + (hasCt ? 11 : 0) + (chl.length ? chl.length * lh(9) + 2 : 0);
    doc.setFillColor(...C.ink); doc.rect(0, 0, W, bandH, 'F');
    doc.setFillColor(...C.yellow); doc.rect(M, 16, 14, 2.2, 'F');
    f('B', ts, C.white); doc.text(tl, M, 30, { lineHeightFactor: 1.15 });
    if (sl.length) { f('S', 11, C.yellow); doc.text(sl, M, cy, { lineHeightFactor: 1.32 }); cy += sl.length * lh(11) + 2; }
    if (nl.length) { f('R', 9, [235, 225, 150]); doc.text(nl, M, cy - 0.5, { lineHeightFactor: 1.32 }); cy += nl.length * lh(9) + 1; }
    f('R', 9.5, [210, 210, 210]); doc.text(info, M, cy + 2);
    if (chl.length) { f('S', 9, C.yellow); doc.text(chl, M, cy + 8, { lineHeightFactor: 1.32 }); cy += chl.length * lh(9) + 2; }
    if (cl.length) { f('S', 9.5, C.white); doc.text(cl, M, cy + 8, { lineHeightFactor: 1.32 }); }
    if (hasCt) ctButtons(M, bandH - 11, 10);
    if (logo) { const lw = phone ? 15 : 20; doc.addImage(logo.gold, 'PNG', W - M - lw, 7, lw, lw * logo.ratio, 'logoGold', 'SLOW'); }

    // Mục lục (điền số trang sau)
    f('B', 15, C.ink); doc.text('Mục lục', M, bandH + 14);
    f('R', 9, C.soft); doc.text(doc.splitTextToSize('Bấm vào tên nhóm hàng để chuyển tới trang đó.', CW), M, bandH + 20);
    // mục lục: nhiều nhóm hàng thì hàng thấp lại để không đè lên dòng Ký hiệu
    const tocY = bandH + 30, tocH = Math.max(7.5, Math.min(12.5, (bottom - 22 - tocY) / (sections.length + 1))), tz = tocH / 12.5;
    const tocRows = sections.map((s, i) => ({ s, y: tocY + i * tocH }));

    // Xếp gọn: nếu thẻ không vừa chỗ còn lại thì co ảnh (tối đa còn 62%) cho vừa;
    // nếu vừa, thử co cả thẻ này và thẻ sau để 2 thẻ cùng nằm trên trang.
    const K = new Map(), KMIN = 0.62;
    const hk = (p, k) => card(p, { measure: true, k });
    const findK = (fits) => { for (let k = 1; k >= KMIN - 1e-6; k -= 0.02) if (fits(k)) return k; return 0; };
    function fitK(it, nx) {
      if (K.has(it)) return;
      const avail = bottom - y - 4;
      if (hk(it, 1) > avail) { const k = findK(k => hk(it, k) <= avail); if (k) K.set(it, k); return; }
      if (!nx || nx.type !== 'product') return;
      if (hk(it, 1) + hk(nx, 1) + 4 <= avail) return;
      const k = findK(k => hk(it, k) + hk(nx, k) + 4 <= avail);
      if (k) { K.set(it, k); K.set(nx, k); }
    }

    // ---- Nội dung ----
    const pages = [];
    sections.forEach((s, si) => {
      secName = s.name;
      if (si === 0 || opt.newPage) newPage(); else ensure(40);
      pages[si] = doc.getCurrentPageInfo().pageNumber;
      // thanh tên nhóm
      const np = s.items.filter(i => i.type === 'product').length;
      const cnt = np ? np + ' sản phẩm' : '';
      f('S', 9); const cw = cnt ? doc.getTextWidth(cnt) + 6 : 0;
      let fsz = 13; f('B', fsz); while (fsz > 9 && doc.getTextWidth(s.name) > CW - 10 - cw) f('B', --fsz);
      doc.setFillColor(...C.yellow); doc.roundedRect(M, y, CW, 13, 2, 2, 'F');
      f('B', fsz, C.ink); doc.text(s.name, M + 5, y + 6.5, { baseline: 'middle' });
      if (cnt) { f('S', 9, C.ink); doc.text(cnt, W - M - 5, y + 6.5, { baseline: 'middle', align: 'right' }); }
      y += 18;
      const its = s.items;
      for (let k = 0; k < its.length; k++) {
        const it = its[k];
        if (it.type === 'product') { fitK(it, its[k + 1]); card(it); }
        else if (it.type === 'title') titleRow(it.text);
        else if (it.type === 'pic' && !it.wide) {
          const row = [it]; if (its[k+1] && its[k+1].type === 'pic' && !its[k+1].wide) row.push(its[++k]);
          picRow(row);
        } else blockImg(it);
      }
    });

    function titleRow(t) {
      f('B', 12); const l = doc.splitTextToSize(t, CW - 8);
      const h = l.length * lh(12) + 5;
      ensure(h + 30);
      doc.setFillColor(255, 237, 213); doc.roundedRect(M, y, CW, h, 2, 2, 'F');
      doc.setFillColor(234, 88, 12); doc.rect(M, y, 1.6, h, 'F');
      f('B', 12, C.ink); doc.text(l, M + 5, y + 2.5 + 12 * PT * 0.85, { lineHeightFactor: 1.32 });
      y += h + 3;
    }
    function picRow(row) {
      const gap = 3, bw = (CW - gap) / 2;
      const hs = row.map(p => Math.min(bw * p.img.h / p.img.w, bw * 1.4));
      const h = Math.max(...hs);
      ensure(h + 4);
      row.forEach((p, i) => {
        const r = Math.min(bw / p.img.w, h / p.img.h), w = p.img.w * r, hh = p.img.h * r;
        doc.addImage(U(p.img.url), 'JPEG', M + i * (bw + gap) + (bw - w) / 2, y + (h - hh) / 2, w, hh, undefined, 'FAST');
      });
      y += h + 4;
    }

    function blockImg(it) {
      let w = it.type === 'pic' && !phone ? Math.min(CW, 130) : CW, h = w * it.img.h / it.img.w;
      const maxH = bottom - top - 4;
      if (h > maxH) { h = maxH; w = h * it.img.w / it.img.h; }
      ensure(h + 4);
      doc.addImage(U(it.img.url), 'JPEG', M + (CW - w) / 2, y, w, h, undefined, 'FAST');
      y += h + 5;
    }

    // giá, có hỗ trợ dạng "17000 SALE 13.000" (giá cũ gạch ngang)
    function priceText(raw, x, by, size, align, prev) {
      let m = (raw || '').match(/^\s*([\d.,]+)\s*(?:đ|vnđ|vnd)?\s*SALE\s*(?:CÒN\s*)?([\d.,]+(?:\s*K\b)?)/i);
      let tag = 'SALE';
      if (!m && prev) { const pm = (prev || '').match(/(\d{1,3}(?:[.,]\d{3})+|\d{4,})/); if (pm) { m = [0, pm[1], raw]; tag = ''; } }
      const now = m ? fmtPrice(m[2]) : (fmtPrice(raw) || (align === 'left' ? 'Liên hệ' : '—'));
      f('B', size, C.ink); const nw = doc.getTextWidth(now);
      const nx = align === 'right' ? x - nw : x;
      doc.text(now, nx, by);
      if (m) {
        const old = fmtPrice(m[1]); const os = size * 0.62;
        f('R', os, C.soft); const ow = doc.getTextWidth(old);
        const ox = align === 'right' ? nx - ow - 2 : nx + nw + 2.5;
        doc.text(old, ox, by); doc.setDrawColor(...C.soft); doc.setLineWidth(0.25);
        doc.line(ox, by - os * PT * 0.32, ox + ow, by - os * PT * 0.32);
        if (tag) { f('B', 6.5, C.red); doc.text(tag, align === 'right' ? ox - doc.getTextWidth(tag) - 1.5 : ox + ow + 2, by); }
      }
    }

    function card(p, mo = {}) {
      const pad = 4, gap = 3;
      const hasPic = p.pics.length > 0;
      const IA = hasPic ? (phone ? CW - 2 * pad : 96) : 0;
      const box = (IA - gap) / 2;
      const bh = phone ? box * 0.95 : box;
      // vị trí ảnh: 1–2 ảnh xếp cạnh nhau; từ 3 ảnh: 1 ảnh chính to + hàng ảnh nhỏ bên dưới (3 ảnh mỗi hàng)
      const rects = [];
      const np = p.pics.length;
      if (np >= 3) {
        const mh = phone ? IA * 0.7 : IA * 0.75;
        rects.push([0, 0, IA, mh]);
        const cols = 3, tb = (IA - (cols - 1) * gap) / cols, tbh = phone ? tb * 0.9 : tb;
        for (let i = 1; i < np; i++) { const k = i - 1; rects.push([(k % cols) * (tb + gap), mh + gap + Math.floor(k / cols) * (tbh + gap), tb, tbh]); }
      } else if (np === 1) rects.push([0, 0, IA, phone ? IA * 0.66 : IA * 0.75]); // 1 ảnh: to hết bề ngang
      else p.pics.forEach((im, k) => rects.push([(k % 2) * (box + gap), Math.floor(k / 2) * (bh + gap), box, bh]));
      let imgH = hasPic ? Math.max(...rects.map(r => r[1] + r[3])) : 0;
      const tx = phone ? M + pad : M + pad + (hasPic ? IA + 5 : 10), tw = W - M - pad - tx;
      let tOff = phone && hasPic ? imgH + 3 : 0;
      // đo chiều cao phần chữ
      f('B', 11.5); const nameL = doc.splitTextToSize(p.name || '—', tw);
      f('R', 9); const descL = p.desc ? doc.splitTextToSize(p.desc, tw) : [];
      const multi = p.variants.length > 1 || p.variants[0]?.label;
      const vw = tw - (phone ? 44 : 50);
      const vrows = p.variants.map(v => { f('R', 9); const l = v.label ? doc.splitTextToSize(v.label, vw) : []; return { v, l, h: Math.max(l.length * lh(9), 5) + 3 }; });
      const badges = [];
      if (p.chg === 'new') badges.push(['Hàng mới', C.ink, C.yellow]);
      if (p.variants.some(v => v.chg === 'up')) badges.push(['Tăng giá', C.white, C.red]);
      if (p.variants.some(v => v.chg === 'down')) badges.push(['Giảm giá', C.white, C.green]);
      if (p.variants.some(v => v.nowOut)) badges.push(['Mới hết hàng', C.red, C.redBg]);
      let th = nameL.length * lh(11.5) + (p.vat || badges.length ? 6 : 0) + (descL.length ? descL.length * lh(9) + 2 : 0) + 2;
      th += multi ? vrows.reduce((s, r) => s + r.h, 0) + 2 : 14;
      // thẻ nhiều ảnh cao quá 1 trang: thu thấp khung ảnh lại cho vừa (ảnh vẫn giữ đúng tỉ lệ)
      const maxH = bottom - top - 22 - pad * 2;
      const need = phone ? tOff + th : Math.max(imgH, th);
      if (hasPic && need > maxH && imgH > 0) {
        const k = Math.max(0.45, (imgH - (need - maxH)) / imgH);
        rects.forEach(r => { r[1] *= k; r[3] *= k; });
        imgH *= k; if (phone) tOff = imgH + 3;
      }
      // co ảnh thêm một chút để 2 sản phẩm nằm chung 1 trang (xem fitK)
      const kx = mo.k || K.get(p) || 1;
      if (hasPic && kx < 1) { rects.forEach(r => { r[1] *= kx; r[3] *= kx; }); imgH *= kx; if (phone) tOff = imgH + 3; }
      const ch = (phone ? tOff + th : Math.max(imgH, th)) + pad * 2;
      if (mo.measure) return ch;
      ensure(ch + 4);
      const y0 = y;
      doc.setDrawColor(...C.line); doc.setLineWidth(0.3); doc.setFillColor(...C.white);
      doc.roundedRect(M, y0, CW, ch, 2.5, 2.5, 'FD');
      // ảnh
      p.pics.forEach((im, k) => {
        const [rx, ry, bw0, bh0] = rects[k];
        const bx = M + pad + rx, by = y0 + pad + ry;
        doc.setDrawColor(...C.line); doc.roundedRect(bx, by, bw0, bh0, 1.5, 1.5, 'S');
        const r = Math.min((bw0 - 2.4) / im.w, (bh0 - 2.4) / im.h);
        const w = im.w * r, h = im.h * r;
        doc.addImage(U(im.url), 'JPEG', bx + (bw0 - w) / 2, by + (bh0 - h) / 2, w, h, undefined, 'FAST');
      });
      // số thứ tự
      const nb = String(p.no);
      f('B', 8, C.yellow);
      const bw = Math.max(6, doc.getTextWidth(nb) + 3.4);
      doc.setFillColor(...C.ink); doc.roundedRect(M + 1.6, y0 + 1.6, bw, 5.2, 1.2, 1.2, 'F');
      doc.text(nb, M + 1.6 + bw / 2, y0 + 4.2, { align: 'center', baseline: 'middle' });
      // tên
      let ty = y0 + pad + 4 + tOff;
      f('B', 11.5, C.ink); doc.text(nameL, tx, ty, { lineHeightFactor: 1.32 });
      ty += (nameL.length - 1) * lh(11.5) + 2;
      if (p.vat || badges.length) {
        let bx = tx;
        for (const b of badges) bx += pill(bx, ty, b[0], b[1], b[2]).w + 1.5;
        if (p.vat) { const v = p.vat === 'yes' ? ['Giá đã gồm VAT', C.muted, C.concrete] : ['Giá chưa gồm VAT', C.amber, C.amberBg]; pill(bx, ty, v[0], v[1], v[2]); }
        ty += 6;
      }
      if (descL.length) { f('R', 9, C.muted); doc.text(descL, tx, ty + 3, { lineHeightFactor: 1.32 }); ty += descL.length * lh(9) + 2; }
      ty += 1;
      if (!multi) {
        const v = p.variants[0] || {};
        f('R', 7.5, C.soft); doc.text('Giá buôn', tx, ty + 2.6);
        priceText(v.price, tx, ty + 9.4, 15, 'left', v.old);
        const st = statusOf(v.status); if (st) pill(W - M - pad, ty + 5, st.t, st.fg, st.bg, 8, 'right');
      } else {
        doc.setDrawColor(...C.line); doc.setLineWidth(0.25);
        for (const r of vrows) {
          doc.line(tx, ty, W - M - pad, ty);
          const mid = ty + r.h / 2;
          if (r.l.length) { f('R', 9, C.ink); doc.text(r.l, tx, mid - (r.l.length - 1) * lh(9) / 2 + 9 * PT * 0.36, { lineHeightFactor: 1.32 }); }
          priceText(r.v.price, W - M - pad - 22, mid + 10.5 * PT * 0.36, 10.5, 'right', r.v.old);
          const st = statusOf(r.v.status); if (st) pill(W - M - pad, mid - 2.2, st.t.replace(' hàng', ''), st.fg, st.bg, 7.5, 'right');
          ty += r.h;
        }
      }
      y = y0 + ch + 4;
    }

    secName = ''; newPage(); guidePage = doc.getCurrentPageInfo().pageNumber; drawGuide(true);

    // ---- Mục lục: điền số trang + liên kết ----
    doc.setPage(1);
    tocRows.forEach(({ s, y: ry }, i) => {
      if (ry > bottom - 6) return;
      doc.setFillColor(...C.yellow); doc.roundedRect(M, ry - 4.6 * tz, 8 * tz, 8 * tz, 1.5, 1.5, 'F');
      f('B', 9.5 * Math.max(tz, 0.8), C.ink); doc.text(String(i + 1), M + 4 * tz, ry - 0.6 * tz, { align: 'center', baseline: 'middle' });
      let ts2 = Math.round(11.5 * Math.max(tz, 0.8)); f('S', ts2); while (ts2 > 8 && doc.getTextWidth(s.name) > CW - (phone ? 30 : 62)) f('S', --ts2);
      f('S', ts2, C.ink); doc.text(s.name, M + 12, ry, { baseline: 'middle' });
      const np = s.items.filter(x => x.type === 'product').length;
      if (!phone) { f('R', 9, C.soft); doc.text(np ? np + ' sản phẩm' : (s.name === 'HÌNH ẢNH' ? s.items.length + ' ảnh' : 'Xem bảng'), W - M - 18, ry, { baseline: 'middle', align: 'right' }); }
      f('B', 11.5 * Math.max(tz, 0.8), C.ink); doc.text('Tr. ' + pages[i], W - M, ry, { baseline: 'middle', align: 'right' });
      doc.setDrawColor(...C.line); doc.setLineWidth(0.25); doc.line(M, ry + 5.6 * tz, W - M, ry + 5.6 * tz);
      doc.link(M, ry - 6 * tz, CW, tocH, { pageNumber: pages[i] });
      try { doc.outline.add(null, s.name, { pageNumber: pages[i] }); } catch (e) {}
    });
    // mục cuối: hướng dẫn sử dụng file
    {
      const ry = tocY + sections.length * tocH, i = sections.length;
      if (ry <= bottom - 6) {
        const gt = GUIDE.toUpperCase();
        doc.setFillColor(...C.yellow); doc.roundedRect(M, ry - 4.6 * tz, 8 * tz, 8 * tz, 1.5, 1.5, 'F');
        f('B', 9.5 * Math.max(tz, 0.8), C.ink); doc.text(String(i + 1), M + 4 * tz, ry - 0.6 * tz, { align: 'center', baseline: 'middle' });
        let ts2 = Math.round(11.5 * Math.max(tz, 0.8)); f('S', ts2); while (ts2 > 8 && doc.getTextWidth(gt) > CW - (phone ? 30 : 62)) f('S', --ts2);
        f('S', ts2, C.ink); doc.text(gt, M + 12, ry, { baseline: 'middle' });
        f('B', 11.5 * Math.max(tz, 0.8), C.ink); doc.text('Tr. ' + guidePage, W - M, ry, { baseline: 'middle', align: 'right' });
        doc.setDrawColor(...C.line); doc.setLineWidth(0.25); doc.line(M, ry + 5.6 * tz, W - M, ry + 5.6 * tz);
        doc.link(M, ry - 6 * tz, CW, tocH, { pageNumber: guidePage });
      }
      try { doc.outline.add(null, GUIDE, { pageNumber: guidePage }); } catch (e) {}
    }
    // chú thích
    const ly = Math.min(tocY + (sections.length + 1) * tocH, bottom - 16);
    f('R', 8.5, C.soft); doc.text('Ký hiệu:', M, ly + 2.6);
    let lx = M + 16, lyy = ly;
    [['Còn hàng', C.green, C.greenBg], ['Hết hàng', C.red, C.redBg], ['Giá đã gồm VAT', C.muted, C.concrete], ['Giá chưa gồm VAT', C.amber, C.amberBg]]
      .forEach(([t, fg, bg]) => { f('S', 7.5); if (lx + doc.getTextWidth(t) + 4 > W - M) { lx = M + 16; lyy += 6.5; } lx += pill(lx, lyy, t, fg, bg).w + 3; });

    // ---- Chân trang ----
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      if (i > 1) navRows.forEach((row, r) => {
        let x = M; const ry = navY + r * (navH + 1.6);
        for (const it of row) {
          const on = it.i >= 0 && sections[it.i].name === pageSec[i];
          doc.setFillColor(...(on ? C.yellow : C.concrete)); doc.roundedRect(x, ry, it.w, navH, 1.6, 1.6, 'F');
          f(on ? 'B' : 'S', navSize, on ? C.ink : C.muted); doc.text(it.t, x + 2.5, ry + navH / 2, { baseline: 'middle' });
          doc.link(x, ry, it.w, navH, { pageNumber: it.i < 0 ? 1 : pages[it.i] });
          x += it.w + 1.6;
        }
      });
      if (hasCt) {
        doc.setDrawColor(...C.line); doc.setLineWidth(0.3); doc.line(M, H - 14.5, W - M, H - 14.5);
        ctButtons(M, H - 11.8, 8.5);
        f('S', 7.5, C.muted); doc.text(i + ' / ' + n, W - M, H - 8.2, { align: 'right', baseline: 'middle' });
      } else {
        doc.setDrawColor(...C.line); doc.setLineWidth(0.3); doc.line(M, H - 11.5, W - M, H - 11.5);
        f('R', 7.5, C.soft); doc.text(foot, M, H - 7, { maxWidth: CW - 30 });
        f('S', 7.5, C.muted); doc.text('Trang ' + i + ' / ' + n, W - M, H - 7, { align: 'right' });
      }
    }
    doc.setProperties({ title, creator: 'Sắp xếp bảng giá' });
    return { blob: doc.output('blob'), pages: n, products: nProducts, sections: sections.length };
  }
  return { build, fmtPrice };
})();
