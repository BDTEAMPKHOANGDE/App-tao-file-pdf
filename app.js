{
  const $ = id => document.getElementById(id);
  let data = null, fileData = null, out = null, fileName = 'bang-gia', dl = null, timer = null, busy = false;
  if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  // Lấy quyền lưu file của Claude. window.claude có thể xuất hiện muộn, nên thử lại vài lần.
  let dlP = null;
  const getDl = () => {
    if (dl) return Promise.resolve(dl);
    if (!dlP) dlP = (async () => {
      for (let i = 0; i < 40 && !window.claude?.use; i++) await new Promise(r => setTimeout(r, 250));
      if (!window.claude?.use) return null;
      try { dl = await window.claude.use('downloads'); } catch (e) { dl = null; }
      if (!dl) dlP = null; // cho phép thử lại lần sau
      return dl;
    })();
    return dlP;
  };
  getDl();

  const show = (id, on) => $(id).classList.toggle('hidden', !on);
  const opts = () => ({
    title: $('oTitle').value.trim(), subtitle: $('oSub').value.trim(), note: $('oNote').value.trim(), phone: $('oPhone').value.trim(), zalo: $('oZalo').value.trim(), date: $('oDate').value.trim(),
    contact: $('oContact').value.trim(), newPage: $('oNew').checked, wm: $('oWm').checked,
    size: $('zA4').checked ? 'a4' : 'phone',
    q: $('fQ').value, status: (document.querySelector('input[name=fSt]:checked') || {}).value || 'all',
    only: (() => { const b = [...document.querySelectorAll('#fSec input')]; return b.every(x => x.checked) ? null : b.filter(x => x.checked).map(x => x.value); })(),
    npp: nppOpts()
  });

  // ---- Bảng gửi nhà phân phối (bản riêng, có chiết khấu) ----
  let mode = (() => { try { return localStorage.getItem('bgd-mode') === 'npp' ? 'npp' : 'std'; } catch (e) { return 'std'; } })();
  const NPP_KEYS = ['nName', 'nPhone', 'nZalo', 'nCode', 'nDate', 'nSub'];
  const TIERS0 = [[5, 8], [10, 10], [50, 14], [100, 17]];
  const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return { date: `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`, code: `PC-NPP-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}` }; };
  function nppOpts() {
    const v = k => ($(k) ? $(k).value.trim() : '');
    const tiers = [...document.querySelectorAll('#nTiers .tier')].map(r => [...r.querySelectorAll('input')].map(i => Number(i.value.replace(',', '.')) || 0));
    return { partner: v('nName'), phone: v('nPhone'), zalo: $('nSame') && $('nSame').checked ? v('nPhone') : v('nZalo'), same: !!($('nSame') && $('nSame').checked),
      code: v('nCode'), date: v('nDate'), sub: v('nSub'), tiers, style: $('nV1') && $('nV1').checked ? 'v1' : 'v2' };
  }
  function nppFill(o) {
    const t0 = today();
    o = { phone: '0878701888', zalo: '0857573888', code: t0.code, date: t0.date, sub: 'Sản phẩm PICOM chính hãng', tiers: TIERS0, ...o };
    $('nName').value = o.partner || ''; $('nPhone').value = o.phone || ''; $('nZalo').value = o.zalo || '';
    $('nCode').value = o.code || ''; $('nDate').value = o.date || ''; $('nSub').value = o.sub || '';
    (o.style === 'v1' ? $('nV1') : $('nV2')).checked = true;
    $('nSame').checked = !!o.same || (!!o.phone && o.phone === o.zalo); show('nZaloBox', !$('nSame').checked);
    const box = $('nTiers'); box.textContent = '';
    for (let i = 0; i < 4; i++) {
      const t = (o.tiers || [])[i] || ['', ''], r = document.createElement('div'); r.className = 'tier';
      const a = document.createElement('input'), b = document.createElement('input');
      [a, b].forEach(x => { x.type = 'text'; x.inputMode = 'decimal'; x.addEventListener('input', nppChanged); });
      a.value = t[0] || ''; b.value = t[1] || ''; a.setAttribute('aria-label', 'Doanh số mức ' + (i + 1)); b.setAttribute('aria-label', 'Chiết khấu mức ' + (i + 1));
      r.append('Trên', a, 'triệu', b, '%'); box.append(r);
    }
  }
  function nppSaveText() { try { localStorage.setItem('bgd-npp', JSON.stringify(nppOpts())); } catch (e) {} }
  function nppChanged() { nppSaveText(); if (mode === 'npp') changed(); }
  try { nppFill(JSON.parse(localStorage.getItem('bgd-npp') || '{}')); } catch (e) { nppFill({}); }
  // chỗ anh sửa từng sản phẩm: nhớ trên máy (theo tên sản phẩm) và lưu kèm bản trong lịch sử
  let nEdits = (() => { try { return JSON.parse(localStorage.getItem('bgd-npp-items') || '{}'); } catch (e) { return {}; } })();
  const nppEdits = () => { if (data && data.npp) for (const k in data.npp) if (!(k in nEdits)) nEdits[k] = data.npp[k]; return nEdits; };
  function nppEdit(key, patch) {
    nEdits[key] = { ...(nEdits[key] || {}), ...patch };
    if (data) data.npp = { ...(data.npp || {}), [key]: nEdits[key] };
    try { localStorage.setItem('bgd-npp-items', JSON.stringify(nEdits)); } catch (e) {}
    changed();
  }
  let nSig = '';
  function renderNpp(force) {
    if (!data) return;
    const m = NppBuilder.model(data, nppEdits());
    const sig = m.groups.map(g => g.name + ':' + g.items.map(p => p.key).join(',')).join('|');
    if (!force && sig === nSig) return; nSig = sig;
    const box = $('nList'), open = new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.g)); box.textContent = '';
    for (const g of m.groups) {
      const wrapG = document.createElement('div'); wrapG.className = 'ngrp';
      const det = document.createElement('details'); det.dataset.g = g.name; det.open = open.has(g.name);
      const sum = document.createElement('summary'); sum.textContent = `${g.name} (${g.items.length})`; det.append(sum);
      // bật/tắt cả nhóm (ví dụ bỏ hết đồng hồ)
      const ga = document.createElement('label'); ga.className = 'check gall'; const gc = document.createElement('input'); gc.type = 'checkbox';
      gc.checked = g.items.some(p => !p.hide); ga.append(gc, ' Có nhóm này trong bảng'); det.append(ga);
      gc.addEventListener('change', () => {
        g.items.forEach(p => { nEdits[p.key] = { ...(nEdits[p.key] || {}), hide: !gc.checked }; if (data) data.npp = { ...(data.npp || {}), [p.key]: nEdits[p.key] }; });
        try { localStorage.setItem('bgd-npp-items', JSON.stringify(nEdits)); } catch (e) {}
        det.querySelectorAll('.nrow').forEach(r => { r.classList.toggle('off', !gc.checked); const c = r.querySelector('input[type=checkbox]'); if (c) c.checked = gc.checked; });
        changed();
      });
      for (const p of g.items) {
        const row = document.createElement('div'); row.className = 'nrow' + (p.hide ? ' off' : '');
        const th = document.createElement('img'); th.alt = ''; th.loading = 'lazy'; if (p.pics[0]) th.src = p.pics[0].url;
        const f = document.createElement('div'); f.className = 'ifields';
        const on = document.createElement('label'); on.className = 'check'; const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !p.hide;
        on.append(cb, ' Có trong bảng'); f.append(on);
        const field = (lab, el, val, fn) => { const l = document.createElement('label'); l.textContent = lab; el.value = val; el.addEventListener('input', () => fn(el.value)); f.append(l, el); return el; };
        const inp = () => { const i = document.createElement('input'); i.type = 'text'; return i; };
        field('Loại (chữ nhỏ màu vàng)', inp(), p.cat, v => nppEdit(p.key, { cat: v.trim() }));
        field('Tên sản phẩm', inp(), p.code, v => nppEdit(p.key, { code: v.trim() }));
        const ta = document.createElement('textarea'); ta.rows = Math.max(3, p.specs.length + 1);
        field('Chú thích (mỗi dòng một ý)', ta, p.specs.join('\n'), v => nppEdit(p.key, { specs: v.split('\n').map(x => x.trim()).filter(Boolean) }));
        if (p.watch) {
          field('Màu sắc', inp(), p.colors, v => nppEdit(p.key, { colors: v.trim() }));
          field('Bộ sản phẩm gồm', inp(), p.pack, v => nppEdit(p.key, { pack: v.trim() }));
        }
        if (p.variants.length === 1) { const pr = inp(); pr.inputMode = 'numeric'; field('Giá sỉ', pr, p.variants[0].price, v => nppEdit(p.key, { price: v.trim() })); }
        cb.addEventListener('change', () => { row.classList.toggle('off', !cb.checked); nppEdit(p.key, { hide: !cb.checked }); });
        row.append(th, f); det.append(row);
      }
      wrapG.append(det); box.append(wrapG);
    }
  }
  function setMode(m, quiet) {
    mode = m; document.body.classList.toggle('npp', m === 'npp');
    $('tabStd').setAttribute('aria-selected', m === 'std'); $('tabNpp').setAttribute('aria-selected', m === 'npp');
    try { localStorage.setItem('bgd-mode', m); } catch (e) {}
    if (data && !quiet) { if (m === 'npp') renderNpp(); clearTimeout(timer); rebuild(); }
  }
  const short = n => n.replace(/\s*(WK\s*)?CHÍNH\s*HÃNG\s*$/i, '').trim() || n;
  function fillSections() {
    const box = $('fSec'); box.textContent = '';
    data.sections.forEach((s, i) => {
      const l = document.createElement('label'), c = document.createElement('input'), sp = document.createElement('span');
      c.type = 'checkbox'; c.checked = true; c.value = s.name; c.id = 'fSec' + i;
      sp.textContent = short(s.name); l.append(c, sp); box.append(l);
      c.addEventListener('change', changed);
    });
  }
  function changed() { if (!data) return; clearTimeout(timer); timer = setTimeout(rebuild, 600); }

  const isPdf = f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
  const isImg = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name);

  // Đọc một ảnh, thu nhỏ nếu quá lớn, đổi sang JPG để đưa vào PDF
  async function readImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      const k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
      const r = { url: c.toDataURL('image/jpeg', 0.9), w: c.width, h: c.height };
      c.width = c.height = 0;
      return r;
    } finally { URL.revokeObjectURL(url); }
  }

  // Ảnh sản phẩm anh thêm: cắt bớt viền trống rồi đặt vào thẻ sản phẩm như hàng trong bảng giá
  const NEWSEC = 'SẢN PHẨM MỚI';
  let uid = 0;
  async function trimImage(img) {
    try {
      const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = img.url; });
      const c = document.createElement('canvas'); c.width = img.w; c.height = img.h;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, img.w, img.h).data, W = img.w, H = img.h;
      const bg = [d[0], d[1], d[2]], diff = i => Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 40;
      let t = 0, b = H - 1, l = 0, r = W - 1;
      const rowHas = yy => { for (let xx = 0; xx < W; xx += 2) if (diff((yy * W + xx) * 4)) return true; return false; };
      const colHas = xx => { for (let yy = t; yy <= b; yy += 2) if (diff((yy * W + xx) * 4)) return true; return false; };
      while (t < b && !rowHas(t)) t++; while (b > t && !rowHas(b)) b--;
      while (l < r && !colHas(l)) l++; while (r > l && !colHas(r)) r--;
      const m = Math.round(Math.max(r - l, b - t) * 0.04);
      l = Math.max(0, l - m); t = Math.max(0, t - m); r = Math.min(W - 1, r + m); b = Math.min(H - 1, b + m);
      const w = r - l + 1, h = b - t + 1;
      if (w < W * 0.2 || h < H * 0.2 || (w === W && h === H)) return img;
      const o = document.createElement('canvas'); o.width = w; o.height = h;
      const ox = o.getContext('2d'); ox.fillStyle = '#fff'; ox.fillRect(0, 0, w, h); ox.drawImage(c, l, t, w, h, 0, 0, w, h);
      return { url: o.toDataURL('image/jpeg', 0.9), w, h };
    } catch (e) { return img; }
  }
  const nameFromFile = (n, k) => {
    const t = n.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    return !t || /^(img|image|photo|anh|dsc|screenshot|z\d)?\s*[\d\s]*$/i.test(t) || /^z\d+/i.test(t) ? 'Sản phẩm mới ' + k : t;
  };
  const nextNo = sec => sec ? sec.items.reduce((m, it) => Math.max(m, parseInt(it.no) || 0), 0) + 1 : 1;

  // ô sửa tên, giá, tình trạng, nhóm cho từng ảnh sản phẩm đã thêm
  function renderImgEdit() {
    const list = $('imgList'); list.textContent = '';
    const rows = [];
    data.sections.forEach(sec => sec.items.forEach(it => { if (it.fromImg) rows.push({ sec, it }); }));
    show('imgEdit', rows.length > 0);
    const groups = [...new Set([...data.sections.map(x => x.name), NEWSEC])];
    for (const { sec, it } of rows) {
      const row = document.createElement('div'); row.className = 'irow';
      const th = document.createElement('img'); th.src = it.pics[0].url; th.alt = '';
      const box = document.createElement('div'); box.className = 'ifields';
      const mk = (lab, el) => { const l = document.createElement('label'); l.textContent = lab; box.append(l, el); return el; };
      const nm = mk('Tên sản phẩm', document.createElement('input')); nm.type = 'text'; nm.value = it.name;
      const pr = mk('Giá (để trống là "Liên hệ")', document.createElement('input')); pr.type = 'text'; pr.inputMode = 'numeric'; pr.placeholder = 'Ví dụ: 150000'; pr.value = it.variants[0].price;
      const ds = mk('Mô tả, tính năng (cách nhau bằng dấu ·)', document.createElement('textarea')); ds.rows = 3; ds.value = it.desc || '';
      const st = mk('Tình trạng', document.createElement('select'));
      ['Còn hàng', 'Còn ít', 'Hết hàng'].forEach(v => st.add(new Option(v, v, false, it.variants[0].status === v)));
      const gr = mk('Nhóm hàng', document.createElement('select'));
      groups.forEach(g => gr.add(new Option(g, g, false, g === sec.name)));
      const del = document.createElement('button'); del.type = 'button'; del.className = 'ghost small'; del.textContent = 'Bỏ ảnh này';
      box.append(del);
      nm.addEventListener('input', () => { it.name = nm.value.trim() || 'Sản phẩm'; changed(); });
      pr.addEventListener('input', () => { const t = pr.value.trim(), n = t.replace(/[^\d]/g, ''); it.variants[0].price = /^[\d.,\s]*(đ|vnđ|vnd)?$/i.test(t) && n ? Number(n).toLocaleString('vi-VN').replace(/,/g, '.') : t; changed(); });
      ds.addEventListener('input', () => { it.desc = ds.value.replace(/\s*\n+\s*/g, ' · ').trim(); changed(); });
      st.addEventListener('change', () => { it.variants[0].status = st.value; changed(); });
      gr.addEventListener('change', () => { moveItem(it, gr.value); });
      del.addEventListener('click', () => { removeItem(it); });
      row.append(th, box); list.append(row);
    }
  }
  function findItem(it) { for (const s of data.sections) { const i = s.items.indexOf(it); if (i >= 0) return { s, i }; } return null; }
  function moveItem(it, name) {
    const f = findItem(it); if (!f || f.s.name === name) return;
    f.s.items.splice(f.i, 1);
    let t = data.sections.find(x => x.name === name);
    if (!t) { t = { name, items: [] }; data.sections.push(t); }
    it.no = String(nextNo(t)); t.items.push(it);
    data.sections = data.sections.filter(x => x.items.length);
    fillSections(); renderImgEdit(); changed();
  }
  function removeItem(it) {
    const f = findItem(it); if (!f) return;
    f.s.items.splice(f.i, 1); data.sections = data.sections.filter(x => x.items.length);
    fillSections(); renderImgEdit(); changed();
  }

  // Ghép kết quả của nhiều file: nhóm hàng trùng tên thì nối tiếp nhau
  function merge(all, part) {
    if (!all.title && part.title) all.title = part.title;
    for (const n of part.notes || []) if (!all.notes.includes(n)) all.notes.push(n);
    for (const s of part.sections) {
      const t = all.sections.find(x => x.name === s.name);
      if (t) t.items.push(...s.items); else all.sections.push({ name: s.name, items: s.items.slice() });
    }
    all.pages += part.pages || 0;
  }

  async function handle(input, add) {
    const files = [...(input && input.length !== undefined ? input : [input])].filter(Boolean);
    add = !!(add && data);
    if (!files.length || busy) return;
    const ok = files.filter(f => isPdf(f) || isImg(f));
    if (!ok.length) { $('dropS').textContent = 'Hãy chọn file PDF hoặc ảnh (JPG, PNG).'; return; }
    busy = true;
    const first = ok.find(isPdf) || ok[0];
    if (!add) {
      fileName = ok.length > 1 ? first.name.replace(/\.[^.]+$/, '') + ' (ghép ' + ok.length + ' file)' : first.name.replace(/\.[^.]+$/, '');
      $('dropT').textContent = ok.length > 1 ? ok.length + ' file đã chọn' : ok[0].name;
      $('dropS').textContent = ok.length > 1 ? ok.map(f => f.name).join(', ') : 'Bấm để chọn file khác';
    } else $('dropS').textContent = 'Đã thêm: ' + ok.map(f => f.name).join(', ');
    show('work', true); show('prog', true); show('done', false); show('jpgBox', false);
    $('progT').textContent = 'Đang đọc file…'; $('progB').style.width = '0%'; $('progS').classList.remove('err');
    $('progS').textContent = 'Mỗi trang mất khoảng một giây.';
    $('pages').innerHTML = ''; show('empty', true); $('empty').textContent = 'Đang sắp xếp…';
    // thêm vào bản đang có: giữ nguyên các nhóm cũ, nối thêm ảnh / file mới
    const all = add ? { ...data, notes: data.notes.slice(), sections: data.sections.map(s => ({ ...s, items: s.items.slice() })) }
      : { title: '', notes: [], sections: [], pages: 0 };
    const bad = [];
    let nppImp = null, stdImp = null;
    try {
      for (let fi = 0; fi < ok.length; fi++) {
        const f = ok[fi], pre = ok.length > 1 ? `File ${fi + 1}/${ok.length} · ` : '';
        try {
          if (isPdf(f)) {
            const d = await QuoteParser.parse(f, (i, n) => {
              $('progT').textContent = `${pre}Đang đọc trang ${i} / ${n}`;
              $('progB').style.width = Math.round((fi + (i - 1) / n) / ok.length * 100) + '%';
            });
            merge(all, d);
            if (d.nppInfo) nppImp = d.nppInfo;
            if (d.stdInfo) stdImp = d.stdInfo;
          } else {
            $('progT').textContent = `${pre}Đang đọc chữ trong ảnh…`;
            $('progS').textContent = 'Lần đầu cần tải bộ đọc chữ (khoảng 5 MB), mỗi ảnh mất vài giây.';
            // ảnh tờ rơi: tự đọc tên, giá, tính năng; ảnh thường: anh tự gõ
            let info = null;
            try { info = window.FlyerOCR ? await FlyerOCR.read(f) : null; } catch (e) { console.warn(e); }
            const pics = info && info.pics.length ? info.pics : [await trimImage(await readImage(f))];
            let gname = NEWSEC;
            if (info) {
              const kind = QuoteParser.catOf(info.group || '') || QuoteParser.catOf(info.name);
              const same = kind && all.sections.find(x => QuoteParser.catOf(x.name) === kind);
              gname = same ? same.name : info.group || NEWSEC;
            }
            const sec = all.sections.find(x => x.name === gname);
            merge(all, { sections: [{ name: gname, items: [{ type: 'product', fromImg: ++uid, no: String(nextNo(sec)), name: info ? info.name : nameFromFile(f.name, uid),
              vat: info ? info.vat : '', desc: info ? info.desc : '', pics, variants: [{ label: '', price: info ? info.price : '', status: 'Còn hàng' }] }] }] });
          }
        } catch (e) { console.error(e); bad.push(f.name); }
        $('progB').style.width = Math.round((fi + 1) / ok.length * 100) + '%';
      }
      if (window.FlyerOCR) FlyerOCR.done();
      all.sections = all.sections.filter(s => s.items.length);
      if (!all.sections.length) throw new Error(bad.length ? 'bad' : 'empty');
      if (!all.title) all.title = 'BẢNG GIÁ';
      data = all; fileData = all;
      fillSections();
      if (nppImp && !add) {
        // file bảng nhà phân phối đã làm: giữ nguyên tên đối tác, số, chiết khấu, kiểu bảng, chú thích như trong file
        nppFill({ ...nppOpts(), ...nppImp }); nppSaveText();
        for (const g of NppBuilder.model(data, {}).groups) for (const p of g.items) delete nEdits[p.key];
        try { localStorage.setItem('bgd-npp-items', JSON.stringify(nEdits)); } catch (e) {}
        setMode('npp', true);
      }
      if (!add) {
        $('hName').value = fileName; $('hSum').textContent = ''; show('hSum', false);
        $('oTitle').value = data.title || ''; $('oSub').value = data.notes[0] || '';
        // dùng lại chữ anh đã gõ lần trước (lưu trên máy này)
        try { const sv = JSON.parse(localStorage.getItem('bgd-text') || '{}'); for (const k in sv) if (sv[k] && $(k)) $(k).value = sv[k]; } catch (e) {}
        if (stdImp && !nppImp) { // file bảng giá thường do app làm: giữ chữ như trong file
          const m = { oTitle: 'title', oSub: 'subtitle', oNote: 'note', oPhone: 'phone', oZalo: 'zalo' };
          for (const k in m) if (stdImp[m[k]]) $(k).value = stdImp[m[k]];
          remember(); setMode('std', true);
        }
      }
      $('progT').textContent = 'Đang tạo bản PDF mới…';
      await rebuild();
      show('prog', false); show('done', true); show('addBtn', true); renderImgEdit();
      if (bad.length) { $('saveMsg').textContent = 'Không đọc được: ' + bad.join(', ') + '. Các file còn lại đã ghép xong.'; $('saveMsg').classList.add('err'); }
    } catch (e) {
      console.error(e);
      if (add) { show('prog', false); show('done', true); $('saveMsg').textContent = 'Không thêm được file này, bản cũ vẫn giữ nguyên.'; $('saveMsg').classList.add('err'); busy = false; return; }
      $('progT').textContent = 'Không đọc được file này';
      $('progS').textContent = e.message === 'empty' ? 'Không tìm thấy bảng giá trong file. File cần là bảng có cột tên, ảnh, giá.' : 'File có thể bị khoá mật khẩu hoặc bị lỗi. Hãy thử file khác.';
      $('progS').classList.add('err');
      $('empty').textContent = 'Chưa có bản xem trước.';
    }
    busy = false;
  }

  // ---- Hình chìm logo: gắn thẳng vào điểm ảnh của từng ảnh sản phẩm ----
  const WM = new Map(); let wmLogo = null, wmWhite = null;
  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  async function markOne(url) {
    const im = await loadImg(url);
    const c = document.createElement('canvas'), W = c.width = im.naturalWidth, H = c.height = im.naturalHeight, x = c.getContext('2d');
    x.drawImage(im, 0, 0);
    const r = BRAND_LOGO.ratio;
    // logo giữa ảnh rất nhẹ, chỉ thấy khi nhìn kỹ
    const lw = Math.min(W * 0.3, H * 0.5 / r), lh = lw * r;
    const n = Math.max(1, Math.round(W / (lw * 3)));
    for (let k = 0; k < n; k++) {
      const lx = (W / n) * (k + 0.5) - lw / 2, ly = (H - lh) / 2;
      x.globalAlpha = 0.07; x.drawImage(wmWhite, lx + 1, ly + 1, lw, lh);
      x.globalAlpha = 0.045; x.drawImage(wmLogo, lx, ly, lw, lh);
    }
    const fs = Math.max(9, Math.round(Math.min(W, H) * 0.035));
    x.globalAlpha = 0.25; x.font = '600 ' + fs + 'px "Be Vietnam Pro", system-ui, sans-serif';
    x.textAlign = 'right'; x.textBaseline = 'bottom'; x.fillStyle = '#111111';
    x.fillText('© Phụ kiện Hoàng Đế', W - fs * 0.6, H - fs * 0.45);
    return c.toDataURL('image/jpeg', 0.93);
  }
  async function markAll(d) {
    if (!window.BRAND_LOGO) return null;
    try {
      if (!wmLogo) {
        wmLogo = await loadImg(BRAND_LOGO.mono);
        wmWhite = document.createElement('canvas'); wmWhite.width = wmLogo.naturalWidth; wmWhite.height = wmLogo.naturalHeight;
        const g = wmWhite.getContext('2d'); g.drawImage(wmLogo, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, wmWhite.width, wmWhite.height);
      }
      for (const s of d.sections) for (const it of s.items) for (const im of [...(it.pics || []), it.img].filter(Boolean))
        if (im.url && !WM.has(im.url)) WM.set(im.url, im.nowm ? im.url : await markOne(im.url)); // ảnh lấy từ bảng đã làm: đã có hình chìm
      return WM;
    } catch (e) { return null; }
  }

  async function rebuild() {
    const o = opts();
    const wm = o.wm ? await markAll(data) : null;
    if (mode === 'npp') {
      renderNpp();
      const nm = NppBuilder.model(data, nppEdits());
      // kiểu ảnh to: làm trắng nền, cắt sát sản phẩm trước, rồi mới gắn hình chìm
      const lv = o.npp.style === 'v1' ? null : await NppBuilder.levelAll(nm);
      if (wm && lv) for (const v of lv.values()) if (!WM.has(v.url)) try { WM.set(v.url, v.nowm ? v.url : await markOne(v.url)); } catch (e) {}
      out = await NppBuilder.build(nm, { ...o.npp, wm, lv });
    }
    else out = QuoteBuilder.build(data, { ...o, wm });
    const nf = !out.products && !out.sections;
    $('save').disabled = nf;
    if (nf) { $('sP').textContent = 0; $('sS').textContent = 0; $('sG').textContent = 0; $('pages').innerHTML = ''; show('empty', true); $('empty').textContent = 'Không có sản phẩm nào khớp bộ lọc.'; $('pvH').textContent = 'Xem trước'; return; }
    window.__out = out; window.__data = data;
    $('sP').textContent = out.products; $('sS').textContent = out.sections; $('sG').textContent = out.pages;
    $('saveMsg').textContent = ''; $('saveMsg').classList.remove('err'); show('openWrap', false); resetJpg();
    await preview(out.blob);
  }

  let pvDoc = null, io = null;
  async function preview(blob) {
    if (io) io.disconnect();
    if (pvDoc) { pvDoc.destroy(); pvDoc = null; }
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), verbosity: 0 }).promise;
    pvDoc = doc;
    const box = $('pages'); box.innerHTML = ''; show('empty', false);
    $('pvH').textContent = `Xem trước: ${doc.numPages} trang`;
    io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); draw(e.target); } }), { rootMargin: '600px' });
    for (let i = 1; i <= doc.numPages; i++) {
      const c = document.createElement('canvas');
      c.width = 340; c.height = 604; c.dataset.p = i; c.setAttribute('aria-label', 'Trang ' + i);
      box.appendChild(c); io.observe(c);
    }
    async function draw(c) {
      if (pvDoc !== doc) return;
      const page = await doc.getPage(+c.dataset.p);
      const w = Math.min(640, box.clientWidth || 640) * Math.min(3, window.devicePixelRatio || 1);
      const vp = page.getViewport({ scale: w / page.getViewport({ scale: 1 }).width });
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    }
  }

  // Cách 2: đưa file PDF lên kho của trang rồi cho một liên kết để mở. iPhone mở PDF ở ngoài, có nút Chia sẻ.
  let openUrl = '', openFor = null, openId = '';
  const plain = t => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[\\/:*?"<>|]/g, '').trim();
  const pdfName = () => {
    const o = opts();
    if (mode === 'npp') return 'Bang gia Nha phan phoi PICOM' + (o.npp.partner ? ' - ' + plain(o.npp.partner) : '') + '.pdf';
    return fileName + (o.q || o.status !== 'all' || o.only ? ' - da loc' : '') + ' - ban dep.pdf';
  };
  // Cách của trình duyệt thường (Safari, Chrome): bảng Chia sẻ của máy, hoặc tải trực tiếp
  async function shareOrDownload() {
    const msg = $('saveMsg'), name = pdfName();
    msg.classList.remove('err');
    let file = null;
    try { file = new File([out.blob], name, { type: 'application/pdf' }); } catch (e) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); msg.textContent = 'Xong.'; return true; }
      catch (e) { if (e && e.name === 'AbortError') { msg.textContent = 'Bạn đã đóng bảng chia sẻ.'; return true; } }
    }
    try {
      const a = document.createElement('a'); a.href = URL.createObjectURL(out.blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      msg.textContent = 'Đã tải file. Trên iPhone, file nằm trong ứng dụng Tệp, thư mục Tải về.';
      return true;
    } catch (e) { return false; }
  }
  const outsideClaude = () => !window.claude;

  async function makeLink() {
    const msg = $('saveMsg');
    if (outsideClaude()) { // Safari: mở PDF ở thẻ mới, có nút Chia sẻ
      const u = URL.createObjectURL(out.blob);
      const w = window.open(u, '_blank');
      if (!w) { $('openLink').href = u; show('openWrap', true); msg.textContent = 'Bấm nút đen "Mở file PDF" bên dưới, rồi bấm nút Chia sẻ của iPhone.'; }
      return;
    }
    if (openFor === out && openUrl) return showLink();
    msg.classList.remove('err'); msg.textContent = 'Đang chuẩn bị file PDF…';
    let a = null;
    try { a = window.claude?.use ? await Promise.race([window.claude.use('assets'), new Promise(r => setTimeout(() => r(null), 10000))]) : null; } catch (e) { a = null; }
    if (!a) {
      if (await shareOrDownload()) return;
      msg.textContent = 'App Claude trên iPhone chưa cho tải file từ trang này. Anh mở app bằng Safari để tải nhé.'; msg.classList.add('err'); return;
    }
    try {
      const r = await a.upload(out.blob, { type: 'application/pdf' });
      if (openId) { try { await a.delete(openId); } catch (e) {} } // xoá bản cũ của lần trước
      openUrl = r.url; openId = r.id; openFor = out;
      showLink();
    } catch (e) {
      msg.textContent = e && e.code === 'too_large' ? 'File quá lớn. Hãy lọc bớt sản phẩm rồi thử lại.' : 'Chưa chuẩn bị được file, hãy thử lại sau giây lát.';
      msg.classList.add('err');
    }
  }
  function showLink() {
    const l = $('openLink'); l.href = openUrl; show('openWrap', true);
    $('saveMsg').classList.remove('err');
    $('saveMsg').textContent = 'File đã sẵn sàng. Bấm nút đen "Mở file PDF" bên dưới, rồi bấm nút Chia sẻ của iPhone để lưu vào Tệp hoặc gửi Zalo.';
  }

  async function save() {
    if (!out) return;
    if (outsideClaude()) { await shareOrDownload(); return; } // Safari, Chrome…
    const name = pdfName();
    $('saveMsg').classList.remove('err');
    $('saveMsg').textContent = 'Đang mở hộp lưu file…';
    const d = dl || await Promise.race([getDl(), new Promise(r => setTimeout(() => r(null), 6000))]);
    if (d) {
      try { await d.save({ filename: name, data: out.blob }); $('saveMsg').textContent = 'Xong. Trên iPhone, chọn "Lưu vào Tệp" hoặc gửi qua Zalo trong bảng chia sẻ.'; return; }
      catch (e) {
        if (e && e.code === 'declined') { $('saveMsg').textContent = 'Bạn đã huỷ lưu file.'; return; }
        if (e && e.code === 'rate_limited') { $('saveMsg').textContent = 'Đang có một hộp lưu file mở, thử lại sau giây lát.'; return; }
      }
    }
    return makeLink(); // trong app Claude: thử cách mở file PDF
  }

  $('file').addEventListener('change', e => { handle([...e.target.files]); e.target.value = ''; });
  const drop = $('drop');
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } });
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('on'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('on'); }));
  drop.addEventListener('drop', e => handle([...e.dataTransfer.files]));
  // ---- Xuất ảnh JPG từng trang + gửi sang Zalo ----
  let jpgs = [], jpgUrls = [], jpgBusy = false;
  function resetJpg() {
    jpgUrls.forEach(u => URL.revokeObjectURL(u)); jpgs = []; jpgUrls = [];
    if ($('jpgBox')) { show('jpgBox', false); $('jpgBtns').textContent = ''; $('jpgThumbs').textContent = ''; }
  }
  async function makeJpg() {
    if (!out || jpgBusy) return;
    jpgBusy = true; resetJpg(); show('jpgBox', true); show('jpgBar', true);
    const msg = $('jpgMsg'); msg.classList.remove('err');
    try {
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await out.blob.arrayBuffer()), verbosity: 0 }).promise;
      const n = doc.numPages, base = fileName.replace(/[\\/:*?"<>|]/g, '');
      for (let i = 1; i <= n; i++) {
        msg.textContent = `Đang tạo ảnh trang ${i} / ${n}…`; $('jpgB').style.width = Math.round(i / n * 100) + '%';
        const page = await doc.getPage(i);
        const v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 1080 / v1.width });
        const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: x, viewport: vp }).promise;
        const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
        c.width = c.height = 0;
        const name = `${base} - trang ${String(i).padStart(2, '0')}.jpg`;
        jpgs.push(new File([b], name, { type: 'image/jpeg' }));
        const u = URL.createObjectURL(b); jpgUrls.push(u);
        const im = document.createElement('img'); im.src = u; im.alt = 'Trang ' + i; $('jpgThumbs').append(im);
      }
      doc.destroy();
      show('jpgBar', false);
      const canSh = !!(navigator.canShare && navigator.canShare({ files: jpgs.slice(0, 1) }));
      const per = canSh ? 20 : 1e9, box = $('jpgBtns');
      for (let k = 0; k < jpgs.length; k += per) {
        const part = jpgs.slice(k, k + per);
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'zalo';
        btn.textContent = !canSh ? 'Tải ' + jpgs.length + ' ảnh về máy' : jpgs.length <= per ? 'Gửi ' + jpgs.length + ' ảnh sang Zalo' : `Gửi ảnh ${k + 1}–${k + part.length}`;
        btn.addEventListener('click', () => shareFiles(part, msg));
        box.append(btn);
      }
      msg.textContent = `Đã tạo ${jpgs.length} ảnh JPG (mỗi trang một ảnh).` + (jpgs.length > per ? ' Zalo gửi tốt nhất mỗi lần 20 ảnh, nên em chia thành nhiều nút.' : '') + (canSh ? ' Bấm nút xanh, rồi chọn Zalo trong bảng chia sẻ.' : '');
    } catch (e) { console.error(e); msg.textContent = 'Chưa tạo được ảnh, hãy thử lại.'; msg.classList.add('err'); show('jpgBar', false); }
    jpgBusy = false;
  }
  // Mở bảng Chia sẻ của máy (có Zalo). Máy tính không có bảng này thì tải file về.
  async function shareFiles(files, msg) {
    msg.classList.remove('err');
    if (window.claude) { msg.textContent = 'Trong app Claude chưa gửi file được. Anh mở app bằng Safari để gửi nhé.'; msg.classList.add('err'); return; }
    if (navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files }); msg.textContent = 'Xong.'; return; }
      catch (e) { if (e && e.name === 'AbortError') { msg.textContent = 'Bạn đã đóng bảng chia sẻ.'; return; } }
    }
    // máy tính: 1 file thì tải thẳng, nhiều file thì gói thành 1 file .zip
    let blob = files[0], name = files[0].name;
    if (files.length > 1 && window.JSZip) {
      msg.textContent = 'Đang gói ảnh thành 1 file…';
      const z = new JSZip(); files.forEach(f => z.file(f.name, f));
      blob = await z.generateAsync({ type: 'blob', mimeType: 'application/zip' }); name = fileName + ' - anh JPG.zip';
    }
    const a = document.createElement('a'); const u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 10000);
    msg.textContent = files.length > 1 && blob !== files[0] ? 'Máy này không có bảng chia sẻ, em đã tải ' + files.length + ' ảnh về máy trong 1 file .zip.' : 'Máy này không có bảng chia sẻ, em đã tải file về máy.';
  }
  async function zaloPdf() {
    if (!out) return;
    let file = null;
    try { file = new File([out.blob], pdfName(), { type: 'application/pdf' }); } catch (e) {}
    if (file) await shareFiles([file], $('saveMsg'));
  }

  // ---- Lịch sử trên máy này ----
  const H = window.QuoteHistory;
  let hSel = '', hDelArm = '';
  const fmtDate = t => { const d = new Date(t); const p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const chText = c => c ? [c.added && c.added + ' mới', c.up && c.up + ' tăng giá', c.down && c.down + ' giảm giá', c.out && c.out + ' hết hàng'].filter(Boolean).join(', ') : '';
  async function refreshHistory() {
    if (!H || !window.indexedDB) { $('hist').querySelector('.msg').textContent = 'Máy này không cho lưu lịch sử.'; return; }
    let fl = [], ls = [];
    try { fl = await H.folders(); ls = await H.list(); } catch (e) { console.error(e); $('hist').querySelector('.msg').textContent = 'Không mở được lịch sử trên máy này (có thể đang ở chế độ duyệt riêng tư).'; return; }
    // chip thư mục
    const fc = $('hFolders'); fc.textContent = '';
    [['', 'Tất cả (' + ls.length + ')'], ...fl.map(f => [f, f + ' (' + ls.filter(x => x.folder === f).length + ')'])].forEach(([v, t]) => {
      const l = el('label'), c = el('input'), sp = el('span', null, t);
      c.type = 'radio'; c.name = 'hF'; c.checked = v === hSel; c.addEventListener('change', () => { hSel = v; refreshHistory(); });
      l.append(c, sp); fc.append(l);
    });
    // danh sách
    const box = $('hList'); box.textContent = '';
    const shown = ls.filter(x => !hSel || x.folder === hSel);
    if (!shown.length) box.append(el('p', 'msg', ls.length ? 'Thư mục này chưa có bản nào.' : 'Chưa có bản nào. Tạo PDF xong, bấm "Lưu vào lịch sử".'));
    for (const m of shown) {
      const it = el('div', 'hitem');
      it.append(el('b', null, m.name));
      it.append(el('small', null, [m.folder ? 'Thư mục: ' + m.folder : 'Không thư mục', fmtDate(m.createdAt), m.products ? m.products + ' sản phẩm' : '', chText(m.changes)].filter(Boolean).join(' · ')));
      const row = el('div', 'row');
      const bo = el('button', 'ghost', 'Mở'); bo.type = 'button'; bo.addEventListener('click', () => openEntry(m));
      const bd = el('button', 'ghost', hDelArm === m.id ? 'Bấm lần nữa để xoá' : 'Xoá'); bd.type = 'button';
      bd.addEventListener('click', async () => { if (hDelArm !== m.id) { hDelArm = m.id; return refreshHistory(); } hDelArm = ''; await H.remove(m.id); refreshHistory(); });
      row.append(bo, bd); it.append(row); box.append(it);
    }
    // ô chọn thư mục khi lưu
    const last = (() => { try { return localStorage.getItem('bgd-folder') || ''; } catch (e) { return ''; } })();
    const sel = $('hFolder'), keep = sel.value; sel.textContent = '';
    sel.append(new Option('Không thư mục', ''));
    fl.forEach(f => sel.append(new Option(f, f)));
    sel.append(new Option('+ Tạo thư mục mới…', '__new'));
    sel.value = keep && [...sel.options].some(o => o.value === keep) ? keep : (fl.includes(last) ? last : '');
    show('hNewFolder', sel.value === '__new');
    // ô chọn bản để cập nhật
    const bs = $('hBase'), bk = bs.value; bs.textContent = '';
    if (!ls.length) bs.append(new Option('Chưa có bản nào được lưu', ''));
    ls.forEach(m => bs.append(new Option(`${m.name}${m.folder ? ' · ' + m.folder : ''} · ${fmtDate(m.createdAt)}`, m.id)));
    if (bk && [...bs.options].some(o => o.value === bk)) bs.value = bk;
    $('hUpd').disabled = !ls.length;
  }
  async function openEntry(m) {
    const e = await H.get(m.id); if (!e) return;
    data = e.data; fileData = e.data; fileName = m.name;
    const o = e.opts || {};
    const map = { oTitle: 'title', oSub: 'subtitle', oNote: 'note', oDate: 'date', oPhone: 'phone', oZalo: 'zalo', oContact: 'contact' };
    for (const k in map) if (o[map[k]] != null) $(k).value = o[map[k]];
    if (o.npp) { nppFill(o.npp); nppSaveText(); }
    nSig = '';
    $('dropT').textContent = m.name; $('dropS').textContent = 'Mở từ lịch sử · bấm để chọn file khác';
    show('work', true); show('prog', false); show('done', true); show('addBtn', true); renderImgEdit();
    fillSections(); $('hName').value = m.name; show('hSum', false);
    await rebuild();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('hFolder').addEventListener('change', () => show('hNewFolder', $('hFolder').value === '__new'));
  $('hMkBtn').addEventListener('click', async () => {
    const n = $('hMk').value.trim(); if (!n) return;
    await H.addFolder(n); $('hMk').value = ''; hSel = n; await refreshHistory();
  });
  $('hSave').addEventListener('click', async () => {
    if (!data || !out) return;
    const msg = $('hSaveMsg'); msg.classList.remove('err');
    let folder = $('hFolder').value;
    if (folder === '__new') { folder = $('hNewFolder').value.trim(); if (!folder) { msg.textContent = 'Anh gõ tên thư mục mới trước nhé.'; msg.classList.add('err'); return; } }
    const name = $('hName').value.trim() || fileName;
    try {
      await H.save({ name, folder, data, opts: opts(), products: out.products, changes: data.changes });
      try { localStorage.setItem('bgd-folder', folder); } catch (e) {}
      $('hNewFolder').value = ''; $('hFolder').value = folder;
      msg.textContent = 'Đã lưu "' + name + '"' + (folder ? ' vào thư mục ' + folder : '') + '.';
      await refreshHistory(); $('hFolder').value = folder;
    } catch (e) { console.error(e); msg.textContent = 'Chưa lưu được. Máy có thể đã hết chỗ trống.'; msg.classList.add('err'); }
  });
  $('hUpd').addEventListener('click', async () => {
    const id = $('hBase').value; if (!id || !fileData) return;
    const e = await H.get(id); if (!e) return;
    const meta = (await H.list()).find(x => x.id === id) || {};
    const { data: nd, sum } = H.update(e.data, fileData);
    data = nd; fillSections(); await rebuild();
    // tóm tắt thay đổi
    const box = $('hSum'); box.textContent = ''; show('hSum', true);
    const total = sum.added.length + sum.up.length + sum.down.length + sum.out.length + sum.back.length;
    box.append(el('b', null, total ? `So với "${meta.name || 'bản đã lưu'}": ${chText(data.changes)}${sum.back.length ? ', ' + sum.back.length + ' có hàng lại' : ''}.` : `Không có thay đổi so với "${meta.name || 'bản đã lưu'}".`));
    [['Hàng mới', sum.added, ''], ['Tăng giá', sum.up, 'up'], ['Giảm giá', sum.down, 'down'], ['Mới hết hàng', sum.out, 'up'], ['Có hàng lại', sum.back, 'down']].forEach(([t, arr, c]) => {
      if (!arr.length) return;
      box.append(el('div', c, t + ' (' + arr.length + ')'));
      const ul = el('ul'); arr.slice(0, 8).forEach(n => ul.append(el('li', null, n)));
      if (arr.length > 8) ul.append(el('li', null, 'và ' + (arr.length - 8) + ' sản phẩm khác'));
      box.append(ul);
    });
    box.append(el('p', 'msg', 'Trong PDF, sản phẩm thay đổi có nhãn "Hàng mới", "Tăng giá", "Giảm giá", "Mới hết hàng", kèm giá cũ gạch ngang. Bấm "Lưu vào lịch sử" để lưu bản đã cập nhật.'));
    const d = new Date(); $('hName').value = (meta.name || fileName).replace(/\s*\(cập nhật.*\)$/, '') + ` (cập nhật ${d.getDate()}/${d.getMonth() + 1})`;
    if (meta.folder != null) $('hFolder').value = meta.folder;
  });
  refreshHistory();

  $('save').addEventListener('click', save);
  $('jpg').addEventListener('click', makeJpg);
  $('zaloPdf').addEventListener('click', zaloPdf);
  $('share').addEventListener('click', makeLink);
  $('again').addEventListener('click', () => $('file').click());
  $('addBtn').addEventListener('click', () => $('fileAdd').click());
  $('fileAdd').addEventListener('change', e => { handle([...e.target.files], true); e.target.value = ''; });
  const remember = () => { try { const sv = {}; ['oSub', 'oNote', 'oDate', 'oContact', 'oPhone', 'oZalo'].forEach(k => sv[k] = $(k).value); localStorage.setItem('bgd-text', JSON.stringify(sv)); } catch (e) {} };
  ['oSub', 'oNote', 'oDate', 'oContact', 'oPhone', 'oZalo'].forEach(id => $(id).addEventListener('input', remember));
  ['oTitle', 'oSub', 'oNote', 'oDate', 'oContact', 'oPhone', 'oZalo', 'oNew', 'oWm', 'fQ', 'fAll', 'fIn', 'fOut', 'zPhone', 'zA4'].forEach(id => $(id).addEventListener('input', changed));
  $('fReset').addEventListener('click', () => {
    $('fQ').value = ''; $('fAll').checked = true;
    document.querySelectorAll('#fSec input').forEach(x => x.checked = true); changed();
  });
  $('tabStd').addEventListener('click', () => setMode('std'));
  $('tabNpp').addEventListener('click', () => setMode('npp'));
  NPP_KEYS.forEach(id => $(id).addEventListener('input', nppChanged));
  ['nV1', 'nV2'].forEach(id => $(id).addEventListener('change', nppChanged));
  $('nSame').addEventListener('change', () => { show('nZaloBox', !$('nSame').checked); nppChanged(); });
  $('nReset').addEventListener('click', () => {
    if (!data) return;
    const m = NppBuilder.model(data, {});
    for (const g of m.groups) for (const p of g.items) { delete nEdits[p.key]; if (data.npp) delete data.npp[p.key]; }
    try { localStorage.setItem('bgd-npp-items', JSON.stringify(nEdits)); } catch (e) {}
    renderNpp(true); changed();
  });
  setMode(mode);
  window.__handle = handle;
}
