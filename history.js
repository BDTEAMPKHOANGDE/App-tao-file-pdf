// Lịch sử trên máy này (IndexedDB): lưu bản đã tạo theo thư mục, và cập nhật bản đã lưu từ file mới.
window.QuoteHistory = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((ok, no) => {
    const r = indexedDB.open('bgd-history', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('meta', { keyPath: 'id' });   // tên, thư mục, ngày, số sản phẩm
      d.createObjectStore('data', { keyPath: 'id' });   // nội dung đầy đủ (kèm ảnh) để mở lại
      d.createObjectStore('folders', { keyPath: 'name' });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { dbp = null; no(r.error); };
  }));
  const run = async (stores, mode, fn) => {
    const d = await open();
    return new Promise((ok, no) => {
      const t = d.transaction(stores, mode);
      let res; const q = fn(t);
      if (q) q.onsuccess = () => { res = q.result; };
      t.oncomplete = () => ok(res); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
    });
  };
  const list = async () => ((await run(['meta'], 'readonly', t => t.objectStore('meta').getAll())) || []).sort((a, b) => b.createdAt - a.createdAt);
  const folders = async () => ((await run(['folders'], 'readonly', t => t.objectStore('folders').getAll())) || []).map(f => f.name).sort((a, b) => a.localeCompare(b, 'vi'));
  const addFolder = name => run(['folders'], 'readwrite', t => t.objectStore('folders').put({ name, createdAt: Date.now() }));
  const get = id => run(['data'], 'readonly', t => t.objectStore('data').get(id));
  const remove = id => run(['meta', 'data'], 'readwrite', t => { t.objectStore('meta').delete(id); t.objectStore('data').delete(id); });
  async function save({ name, folder, data, opts, products, changes }) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const meta = { id, name, folder: folder || '', createdAt: Date.now(), products: products || 0, sections: data.sections.length, changes: changes || null };
    if (folder) await addFolder(folder);
    await run(['meta', 'data'], 'readwrite', t => { t.objectStore('meta').put(meta); t.objectStore('data').put({ id, data, opts }); });
    return meta;
  }

  // ---- Cập nhật bản đã lưu bằng file mới ----
  const fold = t => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const num = p => {
    const s = p || '';
    const m = s.match(/SALE\s*(?:C[ÒO]N\s*)?(\d[\d.,]*)/i) || s.match(/(\d{1,3}(?:[.,]\d{3})+|\d{4,})/);
    return m ? Number(m[1].replace(/[.,]/g, '')) : null;
  };
  const isOut = s => /H[ẾE]T/i.test(s || '');
  const clone = o => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

  function update(base, fresh) {
    const data = clone(base);
    const sum = { added: [], up: [], down: [], out: [], back: [] };
    // xoá dấu thay đổi của lần cập nhật trước
    for (const s of data.sections) for (const it of s.items) if (it.type === 'product') {
      delete it.chg; it.variants.forEach(v => { delete v.chg; delete v.old; delete v.nowOut; });
    }
    const allProducts = () => data.sections.flatMap(s => s.items.filter(i => i.type === 'product').map(i => ({ s, i })));
    for (const fs of fresh.sections) {
      let bs = data.sections.find(s => fold(s.name) === fold(fs.name));
      if (!bs) { bs = { name: fs.name, items: [] }; data.sections.push(bs); }
      const freshOther = fs.items.filter(i => i.type !== 'product');
      if (freshOther.length) bs.items = [...bs.items.filter(i => i.type === 'product'), ...clone(freshOther)];
      for (const p of fs.items.filter(i => i.type === 'product')) {
        const key = fold(p.name);
        const hit = bs.items.find(i => i.type === 'product' && fold(i.name) === key) || allProducts().find(x => fold(x.i.name) === key)?.i;
        if (!hit) { const np = clone(p); np.chg = 'new'; bs.items.push(np); sum.added.push(p.name); continue; }
        if (p.pics && p.pics.length) hit.pics = clone(p.pics);
        if (p.desc) hit.desc = p.desc;
        if (p.vat) hit.vat = p.vat;
        hit.no = p.no;
        const oldV = hit.variants;
        hit.variants = p.variants.map(v => {
          const r = { ...v };
          const ov = oldV.find(o => fold(o.label) === fold(v.label)) || (oldV.length === 1 && p.variants.length === 1 ? oldV[0] : null);
          const nm = p.name + (v.label ? ' (' + v.label + ')' : '');
          if (!ov) { r.chg = 'new'; return r; }
          const a = num(ov.price), b = num(v.price);
          if (a && b && b > a) { r.chg = 'up'; r.old = ov.price; sum.up.push(nm); }
          else if (a && b && b < a) { r.chg = 'down'; r.old = ov.price; sum.down.push(nm); }
          if (isOut(v.status) && !isOut(ov.status)) { r.nowOut = true; sum.out.push(nm); }
          else if (!isOut(v.status) && isOut(ov.status)) sum.back.push(nm);
          return r;
        });
        const ch = hit.variants.map(v => v.chg);
        hit.chg = ch.includes('up') ? 'up' : ch.includes('down') ? 'down' : hit.variants.some(v => v.nowOut) ? 'out' : undefined;
        if (!hit.chg) delete hit.chg;
      }
    }
    if (fresh.title) data.title = fresh.title;
    data.changes = { added: sum.added.length, up: sum.up.length, down: sum.down.length, out: sum.out.length, back: sum.back.length };
    return { data, sum };
  }

  return { list, folders, addFolder, get, save, remove, update };
})();
