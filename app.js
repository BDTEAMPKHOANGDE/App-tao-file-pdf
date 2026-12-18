{
  const $ = id => document.getElementById(id);
  let data = null, out = null, fileName = 'bang-gia', dl = null, timer = null, busy = false;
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
    contact: $('oContact').value.trim(), newPage: $('oNew').checked,
    size: $('zA4').checked ? 'a4' : 'phone',
    q: $('fQ').value, status: (document.querySelector('input[name=fSt]:checked') || {}).value || 'all',
    only: (() => { const b = [...document.querySelectorAll('#fSec input')]; return b.every(x => x.checked) ? null : b.filter(x => x.checked).map(x => x.value); })()
  });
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

  async function handle(file) {
    if (!file || busy) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') { $('dropS').textContent = 'File này không phải PDF. Hãy chọn file .pdf'; return; }
    busy = true;
    fileName = file.name.replace(/\.pdf$/i, '');
    $('dropT').textContent = file.name; $('dropS').textContent = 'Bấm để chọn file khác';
    show('work', true); show('prog', true); show('done', false);
    $('progT').textContent = 'Đang đọc file…'; $('progB').style.width = '0%'; $('progS').classList.remove('err');
    $('pages').innerHTML = ''; show('empty', true); $('empty').textContent = 'Đang sắp xếp…';
    try {
      data = await QuoteParser.parse(file, (i, n) => {
        $('progT').textContent = `Đang đọc trang ${i} / ${n}`;
        $('progB').style.width = Math.round((i - 1) / n * 100) + '%';
      });
      if (!data.sections.length) throw new Error('empty');
      fillSections();
      $('oTitle').value = data.title || ''; $('oSub').value = data.notes[0] || '';
      // dùng lại chữ anh đã gõ lần trước (lưu trên máy này)
      try { const sv = JSON.parse(localStorage.getItem('bgd-text') || '{}'); for (const k in sv) if (sv[k] && $(k)) $(k).value = sv[k]; } catch (e) {}
      $('progB').style.width = '100%'; $('progT').textContent = 'Đang tạo bản PDF mới…';
      await rebuild();
      show('prog', false); show('done', true);
    } catch (e) {
      console.error(e);
      $('progT').textContent = 'Không đọc được file này';
      $('progS').textContent = e.message === 'empty' ? 'Không tìm thấy bảng giá trong file. File cần là bảng có cột tên, ảnh, giá.' : 'File có thể bị khoá mật khẩu hoặc bị lỗi. Hãy thử file khác.';
      $('progS').classList.add('err');
      $('empty').textContent = 'Chưa có bản xem trước.';
    }
    busy = false;
  }

  async function rebuild() {
    const o = opts();
    out = QuoteBuilder.build(data, o);
    const nf = !out.products && !out.sections;
    $('save').disabled = nf;
    if (nf) { $('sP').textContent = 0; $('sS').textContent = 0; $('sG').textContent = 0; $('pages').innerHTML = ''; show('empty', true); $('empty').textContent = 'Không có sản phẩm nào khớp bộ lọc.'; $('pvH').textContent = 'Xem trước'; return; }
    window.__out = out; window.__data = data;
    $('sP').textContent = out.products; $('sS').textContent = out.sections; $('sG').textContent = out.pages;
    $('saveMsg').textContent = ''; show('openWrap', false);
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
      const w = Math.min(640, box.clientWidth || 640) * Math.min(2, window.devicePixelRatio || 1);
      const vp = page.getViewport({ scale: w / page.getViewport({ scale: 1 }).width });
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    }
  }

  // Cách 2: đưa file PDF lên kho của trang rồi cho một liên kết để mở. iPhone mở PDF ở ngoài, có nút Chia sẻ.
  let openUrl = '', openFor = null, openId = '';
  const pdfName = () => { const o = opts(); return fileName + (o.q || o.status !== 'all' || o.only ? ' - da loc' : '') + ' - ban dep.pdf'; };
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

  $('file').addEventListener('change', e => { handle(e.target.files[0]); e.target.value = ''; });
  const drop = $('drop');
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } });
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('on'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('on'); }));
  drop.addEventListener('drop', e => handle(e.dataTransfer.files[0]));
  $('save').addEventListener('click', save);
  $('share').addEventListener('click', makeLink);
  $('again').addEventListener('click', () => $('file').click());
  const remember = () => { try { const sv = {}; ['oSub', 'oNote', 'oDate', 'oContact', 'oPhone', 'oZalo'].forEach(k => sv[k] = $(k).value); localStorage.setItem('bgd-text', JSON.stringify(sv)); } catch (e) {} };
  ['oSub', 'oNote', 'oDate', 'oContact', 'oPhone', 'oZalo'].forEach(id => $(id).addEventListener('input', remember));
  ['oTitle', 'oSub', 'oNote', 'oDate', 'oContact', 'oPhone', 'oZalo', 'oNew', 'fQ', 'fAll', 'fIn', 'fOut', 'zPhone', 'zA4'].forEach(id => $(id).addEventListener('input', changed));
  $('fReset').addEventListener('click', () => {
    $('fQ').value = ''; $('fAll').checked = true;
    document.querySelectorAll('#fSec input').forEach(x => x.checked = true); changed();
  });
  window.__handle = handle;
}
