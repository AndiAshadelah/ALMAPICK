(() => {
'use strict';

/* ---------- util ---------- */
const ICONS = {
  pin: '<path d="M12 21s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z"/><path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-7 8-7s8 3 8 7"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6M16 4.5a3.5 3.5 0 010 7M22 20c0-3-2-5-5-5.7"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  scan: '<path d="M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2M4 12h16"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  bell: '<path d="M6 9a6 6 0 0112 0c0 6 2 7 2 7H4s2-1 2-7zM10 20a2 2 0 004 0"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 018 0v3"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 21h16"/>',
  history: '<path d="M3 12a9 9 0 109-9 9 9 0 00-7 3.5L3 9"/><path d="M3 4v5h5M12 8v4l3 2"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
  logout: '<path d="M9 4H6a2 2 0 00-2 2v12a2 2 0 002 2h3M16 8l4 4-4 4M20 12H9"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.5-4.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 5.1A9.7 9.7 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-3.2 4M6.6 6.6A16.6 16.6 0 002 12s3.5 7 10 7a9.6 9.6 0 004.2-1M9.9 9.9a3 3 0 004.2 4.2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
};
function ico(name) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  return t.content.firstChild;
}
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const $ = (s, r = document) => r.querySelector(s);
const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
const mount = (el, ...kids) => { clear(el).append(...kids.flat(Infinity).filter(Boolean)); };

async function api(method, path, body) {
  const res = await fetch('api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'almamater' },
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = {};
  try { data = await res.json(); } catch (_) { /* kosong */ }
  if (!res.ok) { const e = new Error(data.error || 'Terjadi kesalahan.'); e.status = res.status; e.code = data.code; throw e; }
  return data;
}
let toastT;
function toast(msg, isBad) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast show' + (isBad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = 'toast'; }, 3400);
}
const fail = (e) => toast(e.message || 'Gagal.', true);
const fmtDate = (d) => new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
const dayParts = (d) => { const x = new Date(d + 'T00:00:00Z'); return { dd: x.getUTCDate(), mon: new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' }).format(x) }; };
const fmtTs = (iso) => iso ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Makassar' }).format(new Date(iso)) + ' WITA' : '';
const initials = (n) => (n || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

let me = null;

/* ---------- modal ---------- */
function openModal(content, { dismissible = true } = {}) {
  closeModal();
  const ov = h('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true' });
  const box = h('div', { class: 'modal' }, content);
  ov.append(box);
  if (dismissible) {
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) closeModal(); });
    ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
  }
  $('#modal-root').append(ov);
  const f = box.querySelector('input,select,button'); if (f) f.focus();
  return box;
}
function closeModal() { clear($('#modal-root')); }
const closeBtn = () => h('button', { class: 'close', 'aria-label': 'Tutup', onclick: closeModal }, ico('x'));
const searchBox = (inp) => h('label', { class: 'search' }, ico('search'), inp);
function field(label, input, hint) {
  return h('div', { class: 'field' }, h('label', {}, label), input, hint && h('small', {}, hint));
}
function pinField(label, input, hint) {
  const btn = h('button', { type: 'button', class: 'pin-eye', 'aria-label': 'Lihat PIN', 'aria-pressed': 'false', title: 'Lihat PIN' }, ico('eye'));
  btn.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Sembunyikan PIN' : 'Lihat PIN');
    btn.title = show ? 'Sembunyikan PIN' : 'Lihat PIN';
    btn.replaceChildren(ico(show ? 'eyeoff' : 'eye'));
  });
  return h('div', { class: 'field' }, h('label', {}, label), h('div', { class: 'pin-wrap' }, input, btn), hint && h('small', {}, hint));
}
function errBox() { return h('div', { class: 'err', role: 'alert', hidden: true }); }
function showErr(box, msg) { box.textContent = msg; box.hidden = false; }
function busy(btn, on, label) { btn.disabled = on; if (label) btn.firstChild && (btn.lastChild.textContent = on ? 'Memproses…' : label); }

/* ---------- berkas & isian identitas (diisi sendiri oleh mahasiswa) ---------- */
const MAX_DOC = 2 * 1024 * 1024;
function fileToBase64(file) {
  return new Promise((res, rej) => {
    if (file.size > MAX_DOC) return rej(new Error('Berkas maksimal 2 MB.'));
    if (file.type && !/^(image\/(jpeg|png)|application\/pdf)$/.test(file.type)) return rej(new Error('Format berkas harus JPG, PNG, atau PDF.'));
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = () => rej(new Error('Berkas tidak dapat dibaca.'));
    r.readAsDataURL(file);
  });
}
function identityFields(v = {}, forStaff = false) {
  const name = h('input', { required: true, maxlength: 120, autocomplete: 'name', value: v.name || '' });
  const prodi = h('input', { required: true, maxlength: 120, value: v.prodi || '', placeholder: 'mis. Pendidikan Matematika' });
  const grad = h('input', { required: true, maxlength: 40, autocomplete: 'off', value: v.gradNumber || '' });
  return {
    name, prodi, grad,
    values: () => ({ name: name.value.trim(), prodi: prodi.value.trim(), gradNumber: grad.value.trim() }),
    nodes: [field('Nama lengkap', name, forStaff ? null : 'Tulis sesuai yang tertera di berkas bukti kelulusan Anda.'), field('Program studi', prodi), field('Nomor kelulusan', grad, forStaff ? null : 'Sesuai yang tertera di berkas bukti kelulusan.')],
  };
}
const docInput = () => h('input', { type: 'file', accept: '.jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf' });
const DOC_HINT = 'Bukti kelulusan (mis. surat keterangan lulus/yudisium) yang memuat nama, NIM, dan nomor kelulusan. JPG, PNG, atau PDF, maks. 2 MB.';

/* ---------- auth ---------- */
function authModal(tab = 'masuk') {
  const body = h('div');
  const tabs = [['masuk', 'Masuk'], ['daftar', 'Daftar'], ['staf', 'Staf']];
  function draw(active) {
    const tb = h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(k === active), onclick: () => draw(k) }, t)));
    mount(body, closeBtn(),
      h('h3', {}, active === 'masuk' ? 'Selamat datang' : active === 'daftar' ? 'Buat akun mahasiswa' : 'Masuk staf'),
      h('p', { class: 'sub' }, active === 'masuk' ? 'Masuk dengan NIM atau email dan PIN Anda.' : active === 'daftar' ? 'Isi data diri Anda sendiri dan unggah berkas bukti kelulusan untuk diverifikasi petugas.' : 'Khusus petugas dan admin pengambilan almamater.'),
      tb, active === 'masuk' ? loginForm() : active === 'daftar' ? registerForm() : staffForm());
    const i = body.querySelector('input'); if (i) i.focus();
  }
  openModal(body); draw(tab);
}
function loginForm() {
  const err = errBox(), nim = h('input', { name: 'id', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: 120, required: true });
  const pin = h('input', { name: 'pin', type: 'password', autocomplete: 'current-password', required: true });
  const btn = h('button', { class: 'btn block', type: 'submit' }, 'Masuk');
  return h('form', { onsubmit: async (e) => {
    e.preventDefault(); err.hidden = true; btn.disabled = true;
    try { await api('POST', '/auth/login', { id: nim.value.trim(), pin: pin.value }); closeModal(); await boot('#/akun'); }
    catch (x) { showErr(err, x.message); } finally { btn.disabled = false; }
  } }, err, field('NIM atau Email', nim), pinField('PIN', pin),
  h('div', { class: 'forgot' }, h('button', { type: 'button', class: 'lnk-forgot', onclick: forgotPinModal }, ico('key'), 'Lupa PIN?')), btn);
}
function forgotPinModal() {
  const err = errBox();
  const id = h('input', { type: 'email', required: true, maxlength: 120, autocapitalize: 'none', spellcheck: 'false', autocomplete: 'email', placeholder: 'nama@email.com' });
  const btn = h('button', { class: 'btn block', type: 'submit' }, 'Kirim tautan reset');
  const body = h('div');
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault(); err.hidden = true; btn.disabled = true;
    try {
      await api('POST', '/auth/forgot', { email: id.value.trim() });
      mount(body, closeBtn(), h('h3', {}, 'Cek email Anda'),
        h('p', { class: 'sub' }, 'Jika email itu terdaftar, tautan untuk membuat PIN baru sudah dikirim ke email akun tersebut. Tautan berlaku 30 menit dan hanya bisa dipakai sekali. Periksa juga folder spam.'),
        h('button', { class: 'btn block', onclick: () => authModal('masuk') }, 'Kembali ke Masuk'));
    } catch (x) { showErr(err, x.message); btn.disabled = false; }
  } }, err, field('Email', id, 'Gunakan email yang Anda daftarkan.'), btn);
  mount(body, closeBtn(), h('h3', {}, 'Lupa PIN?'),
    h('p', { class: 'sub' }, 'Masukkan email akun Anda. Kami mengirim tautan untuk membuat PIN baru ke email yang terdaftar.'),
    form,
    h('div', { class: 'note', style: 'margin-top:14px' }, 'Akun belum punya email, atau email tidak masuk? Datang ke loket dan minta admin mereset PIN Anda (menu Mahasiswa, tombol Reset PIN).'));
  openModal(body);
}
function resetPinModal(token) {
  const err = errBox();
  const n1 = h('input', { type: 'password', required: true, minlength: 6, maxlength: 32, autocomplete: 'new-password' });
  const n2 = h('input', { type: 'password', required: true, minlength: 6, maxlength: 32, autocomplete: 'new-password' });
  const btn = h('button', { class: 'btn block', type: 'submit' }, 'Simpan PIN baru');
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault(); err.hidden = true;
    if (n1.value !== n2.value) return showErr(err, 'Konfirmasi PIN tidak sama dengan PIN baru.');
    btn.disabled = true;
    try {
      await api('POST', '/auth/reset', { token, pin: n1.value });
      history.replaceState(null, '', location.pathname + location.search); // buang token dari alamat
      toast('PIN berhasil diubah. Silakan masuk dengan PIN baru.');
      authModal('masuk');
    } catch (x) { showErr(err, x.message); btn.disabled = false; }
  } }, err,
  pinField('PIN baru', n1, '6–32 karakter, jangan berupa angka berurutan atau berulang.'),
  pinField('Konfirmasi PIN baru', n2), btn);
  openModal(h('div', {}, closeBtn(), h('h3', {}, 'Buat PIN baru'), h('p', { class: 'sub' }, 'Masukkan PIN baru untuk akun Anda.'), form));
}
function registerForm() {
  const err = errBox();
  const nim = h('input', { required: true, inputmode: 'numeric', autocomplete: 'off', maxlength: 20 });
  const email = h('input', { type: 'email', required: true, maxlength: 120, autocomplete: 'email', autocapitalize: 'none', placeholder: 'nama@email.com' });
  const idf = identityFields();
  const file = docInput(); file.required = true;
  const pin = h('input', { type: 'password', required: true, minlength: 6, maxlength: 32, autocomplete: 'new-password' });
  const pin2 = h('input', { type: 'password', required: true, minlength: 6, maxlength: 32, autocomplete: 'new-password' });
  const code = h('input', { required: true, inputmode: 'numeric', pattern: '[0-9]{6}', maxlength: 6, autocomplete: 'one-time-code', placeholder: '6 digit' });
  const sendBtn = h('button', { type: 'button', class: 'btn soft sm send-code' }, 'Kirim kode');
  const codeHint = h('small', {}, 'Klik "Kirim kode", lalu ketik kode 6 digit dari email Anda (berlaku 10 menit).');
  let cd = 0, cdT = null;
  const tick = () => {
    if (cd <= 0) { clearInterval(cdT); sendBtn.disabled = false; sendBtn.textContent = 'Kirim ulang'; return; }
    sendBtn.textContent = `Kirim ulang (${cd--}s)`;
  };
  sendBtn.addEventListener('click', async () => {
    err.hidden = true;
    if (!email.value.trim() || !email.checkValidity()) { email.reportValidity(); return; }
    sendBtn.disabled = true; sendBtn.textContent = 'Mengirim…';
    try {
      await api('POST', '/auth/email-code', { email: email.value.trim() });
      codeHint.textContent = `Kode dikirim ke ${email.value.trim()}. Periksa inbox atau folder spam.`;
      code.focus();
      cd = 60; tick(); cdT = setInterval(tick, 1000);
    } catch (x) { showErr(err, x.message); sendBtn.disabled = false; sendBtn.textContent = 'Kirim kode'; }
  });
  const btn = h('button', { class: 'btn block', type: 'submit' }, 'Daftar & Masuk');
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault(); err.hidden = true;
    if (pin.value !== pin2.value) return showErr(err, 'Konfirmasi PIN tidak sama dengan PIN.');
    btn.disabled = true;
    try {
      const docBase64 = await fileToBase64(file.files[0]);
      await api('POST', '/auth/register', { nim: nim.value.trim(), email: email.value.trim(), ...idf.values(), pin: pin.value, emailCode: code.value.trim(), docBase64 });
      closeModal(); await boot('#/akun'); toast('Pendaftaran terkirim. Menunggu verifikasi petugas.');
    } catch (x) { showErr(err, x.message); } finally { btn.disabled = false; }
  } }, err,
  field('NIM', nim), h('div', { class: 'field' }, h('label', {}, 'Email'), h('div', { class: 'email-row' }, email, sendBtn), h('small', {}, 'Bisa dipakai untuk masuk ke akun Anda, selain NIM.')),
  h('div', { class: 'field' }, h('label', {}, 'Kode verifikasi email'), code, codeHint), idf.nodes, field('Berkas bukti kelulusan', file, DOC_HINT),
  pinField('Buat PIN', pin, '6–32 karakter, jangan berupa angka berurutan atau berulang.'), pinField('Konfirmasi PIN', pin2), btn,
  h('p', { class: 'sub', style: 'margin:12px 0 0;font-size:12px' }, 'Lupa PIN? Datang ke loket dan minta admin mereset PIN Anda.'));
  // Tanda bintang merah pada setiap isian wajib (semua isian di form daftar wajib).
  form.querySelectorAll('.field').forEach((f) => {
    const lb = f.querySelector('label');
    if (lb && f.querySelector('[required]')) lb.append(h('span', { class: 'req', 'aria-hidden': 'true', title: 'Wajib diisi' }, '*'));
  });
  form.prepend(h('p', { class: 'req-note' }, h('span', { class: 'req', 'aria-hidden': 'true' }, '*'), ' wajib diisi'));
  return form;
}
function staffForm() {
  const err = errBox();
  const u = h('input', { autocomplete: 'username', required: true, autocapitalize: 'none' });
  const p = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const btn = h('button', { class: 'btn block', type: 'submit' }, 'Masuk sebagai Staf');
  return h('form', { onsubmit: async (e) => {
    e.preventDefault(); err.hidden = true; btn.disabled = true;
    try { await api('POST', '/auth/staff-login', { username: u.value.trim(), password: p.value }); closeModal(); await boot('#/akun'); }
    catch (x) { showErr(err, x.message); } finally { btn.disabled = false; }
  } }, err, field('Nama pengguna', u), field('Kata sandi', p), btn,
  h('p', { class: 'sub', style: 'margin:12px 0 0;font-size:12px' }, 'Akun staf dibuat oleh admin. Tidak ada kode umum untuk masuk.'));
}
async function logout() { try { await api('POST', '/auth/logout'); } catch (_) { /* abaikan */ } me = null; stopScanner(); location.hash = '#/'; await boot('#/'); }

function changePinView(forced) {
  const isStaff = me.role !== 'mahasiswa';
  const err = errBox();
  const o = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
  const n = h('input', { type: 'password', required: true, minlength: isStaff ? 10 : 6, autocomplete: 'new-password' });
  const btn = h('button', { class: 'btn block', type: 'submit' }, 'Simpan');
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault(); err.hidden = true; btn.disabled = true;
    try { await api('POST', '/me/pin', { oldPin: o.value, newPin: n.value }); closeModal(); toast('Berhasil disimpan.'); await boot(location.hash || '#/akun'); }
    catch (x) { showErr(err, x.message); } finally { btn.disabled = false; }
  } },
  forced && h('div', { class: 'note warn', style: 'margin-bottom:14px' }, 'Anda memakai kredensial sementara. Ganti dahulu sebelum melanjutkan.'),
  err, field(isStaff ? 'Kata sandi lama' : 'PIN lama', o), field(isStaff ? 'Kata sandi baru' : 'PIN baru', n, isStaff ? 'Minimal 10 karakter.' : '6–32 karakter.'), btn);
  return h('div', {}, !forced && closeBtn(), h('h3', {}, isStaff ? 'Ganti kata sandi' : 'Ganti PIN'), h('p', { class: 'sub' }, 'Sesi di perangkat lain akan otomatis keluar.'), form);
}

/* ---------- topbar / footer ---------- */
function drawChrome() {
  const brand = () => h('a', { class: 'brand', href: '#/', 'aria-label': 'AlmaPick UNM' }, h('span', { class: 'logo' }, ico('pin')), h('span', {}, 'AlmaPick', h('small', {}, 'Universitas Negeri Makassar')));
  mount($('#topbar'), h('div', { class: 'wrap' }, brand(),
    h('nav', { class: 'nav', 'aria-label': 'Utama' },
      h('a', { href: '#/', onclick: () => jump('cara') }, 'Cara Kerja'),
      h('a', { href: '#/', onclick: () => jump('stok') }, 'Stok'),
      h('a', { href: '#/', onclick: () => jump('jadwal') }, 'Jadwal')),
    h('div', { class: 'spacer' }),
    me ? h('div', { class: 'userchip' },
      h('span', { class: 'avatar' }, initials(me.name)), h('span', { class: 'nm' }, me.name),
      location.hash === '#/akun' ? null : h('a', { class: 'btn sm soft', href: '#/akun' }, 'Dasbor'),
      h('button', { class: 'btn sm ghost', onclick: logout }, ico('logout'), 'Keluar'))
      : h('div', { class: 'userchip' }, h('button', { class: 'btn sm ghost', onclick: () => authModal('staf') }, 'Staf'), h('button', { class: 'btn sm', onclick: () => authModal('masuk') }, 'Masuk'))));
  const lk = (label, fn) => h('li', {}, h('button', { class: 'lnk', onclick: fn }, label));
  mount($('#footer'), h('div', { class: 'wrap' },
    h('div', { class: 'cols' },
      h('div', {}, brand(), h('p', {}, 'Sistem pengambilan almamater Universitas Negeri Makassar: jadwalkan, cadangkan ukuran, ambil dengan QR Code.')),
      h('div', {}, h('h4', {}, 'Menu'), h('ul', {}, lk('Cara Kerja', () => jump('cara')), lk('Stok', () => jump('stok')), lk('Jadwal', () => jump('jadwal')))),
      h('div', {}, h('h4', {}, 'Akun'), h('ul', {}, lk('Masuk mahasiswa', () => authModal('masuk')), lk('Daftar', () => authModal('daftar')), lk('Masuk staf', () => authModal('staf')))),
      h('div', {}, h('h4', {}, 'Catatan'), h('p', { style: 'margin-top:0' }, 'Proyek mahasiswa, bukan situs resmi kampus.'))),
    h('div', { class: 'copy' }, h('span', {}, '© 2026 AlmaPick'), h('span', {}, 'Universitas Negeri Makassar'))));
}

/* ---------- landing ---------- */
const jump = (id) => { if (location.hash && location.hash !== '#/') location.hash = '#/'; setTimeout(() => $('#' + id)?.scrollIntoView({ behavior: 'smooth' }), 60); };
const dayLong = (d) => new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
async function landing() {
  const app = $('#app');
  let ov = { stock: [], stats: { total: 0, registered: 0, done: 0 }, slots: [] };
  try { ov = await api('GET', '/public/overview'); } catch (_) { /* tampilkan kosong */ }
  const next = ov.slots[0];
  const stockTxt = ov.stock.length && ov.stock.every((s) => s.status === 'habis') ? 'Habis' : ov.stock.some((s) => s.status === 'terbatas') ? 'Sebagian terbatas' : 'Tersedia';
  const go = () => (me ? (location.hash = '#/akun') : authModal('masuk'));
  const cta = (label) => h('button', { class: 'btn lg', onclick: go }, label, ico('arrow'));

  const hero = h('section', { class: 'hero' }, h('div', { class: 'hero-img', role: 'img', 'aria-label': 'Gedung Universitas Negeri Makassar' }), h('div', { class: 'wrap' },
    h('div', {},
      h('span', { class: 'eyebrow' }, ico('star'), 'Mudah. Cepat. Tanpa antre.'),
      h('h1', {}, 'Ambil Almamater ', h('em', {}, 'UNM'), ' Tanpa Antre Panjang'),
      h('p', { class: 'lead' }, 'Pilih jadwal dan ukuran dari rumah, tunjukkan QR Code ke petugas, selesai. Tidak ada lagi antre panjang dan cek stok manual.'),
      h('div', { class: 'quick' },
        h('div', { class: 'q' }, h('span', { class: 'ic' }, ico('cal')), h('div', {}, h('small', {}, 'Jadwal terdekat'), h('b', {}, next ? `${dayParts(next.date).dd} ${dayParts(next.date).mon}, ${next.start}–${next.end}` : 'Belum dibuka'))),
        h('div', { class: 'q' }, h('span', { class: 'ic' }, ico('box')), h('div', {}, h('small', {}, 'Stok almamater'), h('b', {}, stockTxt))),
        h('div', { class: 'q' }, h('span', { class: 'ic' }, ico('users')), h('div', {}, h('small', {}, 'Sudah mengambil'), h('b', {}, `${ov.stats.done} dari ${ov.stats.total}`))),
        h('button', { class: 'btn', onclick: go }, me ? 'Buka Dasbor' : 'Masuk / Daftar', ico('arrow'))))));

  const about = h('section', { class: 's' }, h('div', { class: 'wrap' },
    h('div', { class: 'about' },
      h('div', { class: 'cutout' }, h('img', { src: 'img/gedung-cutout.png', alt: 'Gedung Universitas Negeri Makassar', width: 315, height: 444 })),
      h('div', {},
        h('span', { class: 'kicker' }, 'Dibuat untuk mahasiswa baru'),
        h('h2', {}, 'Pengambilan Almamater yang Rapi dan Terjadwal'),
        h('p', { class: 't' }, 'Dibuat untuk memangkas proses manual: pengecekan stok, pencocokan data kelulusan, dan pencatatan siapa yang sudah mengambil. Cukup datang saat giliran Anda.'),
        h('div', { class: 'stats' },
          h('div', { class: 'stat' }, h('b', {}, ov.stats.total), h('span', {}, 'Mahasiswa terverifikasi')),
          h('div', { class: 'stat' }, h('b', {}, ov.stats.registered), h('span', {}, 'Akun terdaftar')),
          h('div', { class: 'stat' }, h('b', {}, ov.stats.done), h('span', {}, 'Almamater diserahkan'))))),
    h('div', { class: 'perks' },
      [['shield', 'Data terverifikasi', 'Dicocokkan dengan berkas Anda'], ['qr', 'QR bertanda tangan', 'Aman dan sekali pakai'], ['box', 'Stok real-time', 'Ukuran dicadangkan untuk Anda'], ['history', 'Semua tercatat', 'Riwayat petugas dan stok']]
        .map(([ic, t, d]) => h('div', { class: 'perk' }, h('div', { class: 'ic' }, ico(ic)), h('div', {}, h('b', {}, t), h('span', {}, d)))))));

  /* jadwal dengan chip filter */
  let filter = 'all';
  const grid = h('div', { class: 'dest' });
  const chipBox = h('div', { class: 'chips', role: 'group', 'aria-label': 'Saring jadwal' });
  const cnt = { all: ov.slots.length, open: ov.slots.filter((s) => s.remaining > 0).length, full: ov.slots.filter((s) => s.remaining <= 0).length };
  const drawSlots = () => {
    mount(chipBox, [['all', 'Semua jadwal', 'cal'], ['open', 'Masih ada kuota', 'check'], ['full', 'Penuh', 'lock']].map(([k, l, ic]) =>
      h('button', { class: 'chip', 'aria-pressed': String(filter === k), onclick: () => { filter = k; drawSlots(); } }, ico(ic), `${l} (${cnt[k]})`)));
    const list = ov.slots.filter((s) => filter === 'all' || (filter === 'open' ? s.remaining > 0 : s.remaining <= 0));
    mount(grid, list.length ? list.map((s) => {
      const p = dayParts(s.date);
      return h('button', { class: 'dcard' + (s.remaining > 0 ? '' : ' full'), onclick: go, 'aria-label': `${dayLong(s.date)}, ${s.start}–${s.end} WITA` },
        h('div', { class: 'dt' }, h('small', {}, p.mon), h('span', {}, p.dd)),
        h('div', { class: 'meta' }, h('b', {}, dayLong(s.date)), h('small', {}, `${s.start}–${s.end} WITA`)),
        h('div', { class: 'qt' }, s.remaining > 0 ? s.remaining : 'Penuh', h('small', {}, s.remaining > 0 ? 'kuota' : 'habis')));
    }) : h('div', { class: 'empty', style: 'grid-column:1/-1' }, ov.slots.length ? 'Tidak ada jadwal pada kategori ini.' : 'Belum ada jadwal yang dibuka. Anda akan mendapat notifikasi di akun begitu jadwal tersedia.'));
  };
  drawSlots();
  const jad = h('section', { class: 's', id: 'jadwal' }, h('div', { class: 'wrap' }, h('div', { class: 'explore' },
    h('div', { class: 'center' }, h('span', { class: 'kicker' }, 'Jadwal pengambilan'), h('h2', { class: 'sec-title' }, 'Pilih Jadwal yang Paling Cocok untuk Anda')),
    chipBox, grid,
    h('div', { class: 'more' }, cta(me ? 'Buka Dasbor' : 'Masuk untuk memesan')))));

  const stk = h('section', { class: 's', id: 'stok' }, h('div', { class: 'wrap' },
    h('div', { class: 'center', style: 'margin-bottom:28px' }, h('span', { class: 'kicker' }, 'Ketersediaan'), h('h2', { class: 'sec-title' }, 'Stok per Ukuran'), h('p', { class: 'sec-sub' }, 'Status diperbarui langsung. Jumlah pasti hanya terlihat oleh admin.')),
    h('div', { class: 'stockgrid' }, ov.stock.map((s) => h('div', { class: 'stk' }, h('b', {}, s.size),
      h('span', { class: 'badge ' + (s.status === 'tersedia' ? 'ok' : s.status === 'terbatas' ? 'warn' : 'no') }, s.status[0].toUpperCase() + s.status.slice(1)))))));

  const steps = [
    ['Daftar & unggah berkas', 'Isi data diri sendiri dan unggah bukti kelulusan. Petugas mencocokkannya dengan berkas Anda.'],
    ['Pilih jadwal & ukuran', 'Pilih hari dan jam yang cocok. Ukuran Anda langsung dicadangkan.'],
    ['Tunjukkan QR Code', 'Buka QR di ponsel dan perlihatkan ke petugas di loket.'],
    ['Terima almamater', 'Petugas memindai QR, status berubah menjadi selesai. Tanpa antre.'],
  ];
  const mosaic = h('div', { class: 'mosaic', role: 'img', 'aria-label': 'Gedung Universitas Negeri Makassar' });
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) {
    const corner = (x === 0 || x === 5) && (y === 0 || y === 3);
    mosaic.append(h('i', { class: corner ? 'gap' : '', style: `background-position:${x * 20}% ${y * 33.333}%` }));
  }
  const how = h('section', { class: 's', id: 'cara' }, h('div', { class: 'wrap' }, h('div', { class: 'how' },
    h('div', {}, h('span', { class: 'kicker' }, 'Cara kerja'), h('h2', { class: 'sec-title' }, 'Empat Langkah, Selesai'),
      h('ol', { class: 'hsteps' }, steps.map(([t, d], i) => h('li', {}, h('span', { class: 'n' }, i + 1), h('div', {}, h('h3', {}, t), h('p', {}, d)))))),
    mosaic)));

  const band = h('section', { class: 's' }, h('div', { class: 'wrap' }, h('div', { class: 'cta-band', style: 'margin-top:0' },
    h('div', { class: 'tag' }, ico('cal')),
    h('h2', {}, 'Siap Ambil Almamater Anda Tanpa Antre?'),
    h('p', {}, 'Daftar sekali, pilih jadwal, dan datang hanya saat giliran Anda.'),
    cta(me ? 'Buka Dasbor' : 'Masuk / Daftar'))));

  mount(app, hero, about, jad, stk, how, band);
}
function slotLine(s) {
  const p = dayParts(s.date);
  return h('div', { class: 'slotline' }, h('div', { class: 'd' }, h('small', {}, p.mon), h('span', {}, p.dd)),
    h('div', { class: 'm' }, h('b', {}, fmtDate(s.date)), h('small', {}, `${s.start}–${s.end} WITA`)),
    h('span', { class: 'badge ' + (s.remaining > 0 ? 'info' : 'no') }, s.remaining > 0 ? `${s.remaining} kuota` : 'Penuh'));
}

/* ---------- mahasiswa ---------- */
/* Unduh QR sebagai gambar PNG agar bisa ditunjukkan ke petugas tanpa kuota internet. */
function downloadQrPng(token, st, p) {
  const m = window.QRLite.encode(token), n = m.length, quiet = 4;
  const mod = Math.max(4, Math.floor(480 / (n + quiet * 2))), qr = (n + quiet * 2) * mod;
  const W = 640, pad = 40, H = 112 + qr + 190;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const font = (w, px) => `${w} ${px}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f26a1b'; g.fillRect(0, 0, W, 10);
  g.textAlign = 'center'; g.fillStyle = '#0e1a2b';
  g.font = font(800, 28); g.fillText('AlmaPick UNM', W / 2, 62);
  g.font = font(600, 17); g.fillStyle = '#6b7686'; g.fillText('QR Code Pengambilan Almamater', W / 2, 90);
  const x0 = (W - qr) / 2, y0 = 112;
  g.fillStyle = '#ffffff'; g.fillRect(x0, y0, qr, qr);
  g.fillStyle = '#0b1b3f';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x]) g.fillRect(x0 + (x + quiet) * mod, y0 + (y + quiet) * mod, mod, mod);
  let y = y0 + qr + 40;
  g.fillStyle = '#0e1a2b'; g.font = font(800, 24); g.fillText(st.profile.name, W / 2, y);
  y += 28; g.fillStyle = '#6b7686'; g.font = font(600, 17); g.fillText(`NIM ${st.profile.nim}  ·  Ukuran ${p.size}`, W / 2, y);
  y += 28; g.fillText(`${fmtDate(p.date)}  ·  ${p.start}–${p.end} WITA`, W / 2, y);
  y += 36; g.font = font(500, 14); g.fillText('Tunjukkan QR ini ke petugas. Berlaku sampai akhir hari jadwal (WITA).', W / 2, y);
  cv.toBlob((b) => {
    if (!b) return toast('Gagal membuat gambar QR.', true);
    const url = URL.createObjectURL(b), a = document.createElement('a');
    a.href = url; a.download = `QR-Almamater-${st.profile.nim}.png`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, 'image/png');
}
async function studentDash() {
  const app = $('#app');
  mount(app, h('div', { class: 'dash' }, h('div', { class: 'wrap' }, h('p', {}, 'Memuat…'))));
  let st;
  try { st = await api('GET', '/student/state'); } catch (e) { return fail(e); }
  const p = st.pickup;
  const verified = st.verification.status === 'verified';
  const stage = !verified ? 1 : !p ? 2 : p.status === 'done' ? 5 : 3; // 5 = semua langkah selesai (hijau)
  const stepper = h('div', { class: 'stepper' },
    [['Verifikasi data', 1], ['Pilih jadwal', 2], ['Ambil di loket', 3], ['Selesai', 4]].map(([t, n], i) => [
      i ? h('div', { class: 'bar ' + (stage > n - 1 ? 'on' : '') }) : null,
      h('div', { class: 'st ' + (stage > n ? 'done' : stage === n ? 'on' : '') }, h('span', { class: 'c' }, stage > n ? ico('check') : n), h('span', {}, t))]));

  let main;
  if (!verified) {
    main = verifyCard(st);
  } else if (p && p.status === 'done') {
    main = h('div', { class: 'card pad-lg success' }, h('div', { class: 'ok' }, ico('check')),
      h('h3', { style: 'justify-content:center' }, 'Almamater sudah diambil'),
      h('p', { style: 'color:var(--muted)' }, `Ukuran ${p.size} · ${fmtTs(p.doneAt)}`), st.pickedBy && h('p', { style: 'color:var(--muted);font-size:13px' }, `Dilayani oleh ${st.pickedBy}`));
  } else if (p) {
    const qrImg = h('img', { alt: 'QR Code pengambilan', width: 280, height: 280 });
    const qrNote = h('p', { style: 'color:var(--muted);font-size:13px' }, 'Memuat QR…');
    let qrToken = null;
    const dlBtn = h('button', { class: 'btn soft', disabled: true, onclick: () => { try { downloadQrPng(qrToken, st, p); toast('QR diunduh. Cek folder Unduhan atau galeri.'); } catch (e) { fail(e); } } }, ico('download'), 'Unduh QR (tanpa kuota)');
    api('GET', '/student/qr').then((q) => { qrToken = q.token; dlBtn.disabled = false; qrImg.src = window.QRLite.dataUrl(q.token); qrNote.textContent = `QR berlaku sampai akhir hari ${fmtDate(q.date)} (WITA).`; }).catch((e) => { qrNote.textContent = e.message; });
    main = h('div', { class: 'card pad-lg qrcard' }, h('h3', { style: 'justify-content:center' }, ico('qr'), 'QR Code Pengambilan'),
      h('div', { class: 'qrbox' }, qrImg), qrNote,
      h('div', { style: 'margin:2px 0 6px' }, dlBtn), h('p', { class: 'dlhint' }, 'Unduh sekarang selagi ada internet. QR tersimpan sebagai gambar dan bisa dibuka dari galeri saat di loket, tanpa kuota.'),
      h('div', { class: 'ticket' }, h('div', {}, h('small', {}, 'Jadwal'), h('b', {}, fmtDate(p.date)), h('small', {}, `${p.start}–${p.end} WITA`)), h('div', { style: 'text-align:right' }, h('small', {}, 'Ukuran'), h('b', {}, p.size))),
      st.today === p.date ? h('div', { class: 'note', style: 'margin-top:14px' }, 'Hari ini jadwal Anda. Tunjukkan QR ke petugas.') : null,
      h('div', { style: 'margin-top:16px' }, h('button', { class: 'btn soft', onclick: async () => {
        if (!confirm('Batalkan jadwal ini? Anda bisa memilih jadwal baru.')) return;
        try { await api('POST', '/student/cancel'); toast('Jadwal dibatalkan.'); studentDash(); } catch (e) { fail(e); } } }, 'Ubah / batalkan jadwal')));
  } else {
    main = bookingCard(st);
  }

  const unread = st.notifications.filter((n) => !n.is_read).length;
  const notif = h('div', { class: 'card' }, h('h3', {}, ico('bell'), 'Notifikasi', unread ? h('span', { class: 'badge info' }, `${unread} baru`) : null),
    st.notifications.length ? st.notifications.map((n) => h('div', { class: 'notif' }, h('span', { class: 'dot' + (n.is_read ? ' read' : '') }), h('div', {}, n.message, h('small', {}, fmtTs(n.created_at))))) : h('p', { style: 'color:var(--muted)' }, 'Belum ada notifikasi.'));
  if (unread) api('POST', '/student/notifications/read').catch(() => {});

  mount(app, h('div', { class: 'dash' }, h('div', { class: 'wrap' },
    h('h1', {}, `Halo, ${st.profile.name.split(' ')[0]}`), h('p', { class: 'hello' }, `${st.profile.nim} · ${st.profile.prodi || 'Mahasiswa UNM'}`),
    h('div', { class: 'card', style: 'margin-bottom:20px' }, stepper),
    h('div', { class: 'grid2' }, main, h('div', { class: 'stack' }, notif,
      h('div', { class: 'card' }, h('h3', {}, ico('lock'), 'Keamanan akun'), h('p', { style: 'color:var(--muted);font-size:14px;margin-bottom:12px' }, 'Ganti PIN secara berkala. Jangan bagikan PIN dan QR Anda.'),
        h('button', { class: 'btn soft sm', onclick: () => openModal(changePinView(false)) }, ico('key'), 'Ganti PIN')))))));
}
function verifyCard(st) {
  const v = st.verification, pr = st.profile, rejected = v.status === 'rejected';
  return h('div', { class: 'card pad-lg' },
    h('h3', {}, ico('shield'), 'Verifikasi data'),
    h('span', { class: 'badge ' + (rejected ? 'no' : 'warn') }, rejected ? 'Ditolak, perlu diperbaiki' : 'Menunggu verifikasi petugas'),
    rejected && h('div', { class: 'err', style: 'margin-top:12px' }, `Alasan: ${v.rejectReason || '-'}`),
    h('p', { style: 'color:var(--muted);font-size:14px;margin:12px 0' }, rejected
      ? 'Perbaiki data atau unggah ulang berkas, lalu kirim kembali.'
      : 'Petugas akan mencocokkan data di bawah dengan berkas yang Anda unggah. Anda bisa memilih jadwal dan ukuran setelah data terverifikasi.'),
    !rejected && h('div', { class: 'note', style: 'margin-bottom:12px' }, 'Proses verifikasi maksimal 1×24 jam sejak data dikirim.'),
    h('dl', { class: 'kv' }, h('dt', {}, 'Nama'), h('dd', {}, pr.name), h('dt', {}, 'NIM'), h('dd', {}, pr.nim), h('dt', {}, 'Prodi'), h('dd', {}, pr.prodi || '-'),
      h('dt', {}, 'No. kelulusan'), h('dd', {}, v.gradNumber || '-'), h('dt', {}, 'Dikirim'), h('dd', {}, fmtTs(v.submittedAt) || '-')),
    v.docMime && h('p', { style: 'font-size:13px;margin-bottom:14px' }, h('a', { href: 'api/student/doc', target: '_blank', rel: 'noopener', style: 'color:var(--blue-d);font-weight:700' }, 'Lihat berkas yang Anda unggah')),
    h('div', { class: 'row', style: 'flex-wrap:wrap' },
      h('button', { class: 'btn', onclick: () => resubmitModal(st) }, ico('upload'), rejected ? 'Perbaiki & kirim ulang' : 'Ubah data / ganti berkas'),
      h('button', { class: 'btn danger', onclick: async () => {
        if (!confirm('Hapus pendaftaran ini? Berkas dan akun Anda akan dihapus. Anda bisa mendaftar ulang (mis. jika NIM salah ketik).')) return;
        try { await api('POST', '/student/withdraw'); me = null; toast('Pendaftaran dihapus.'); location.hash = '#/'; await boot('#/'); } catch (e) { fail(e); }
      } }, 'Hapus pendaftaran')));
}
function resubmitModal(st) {
  const err = errBox();
  const idf = identityFields({ name: st.profile.name, prodi: st.profile.prodi, gradNumber: st.verification.gradNumber });
  const file = docInput();
  const btn = h('button', { class: 'btn block', type: 'submit' }, 'Kirim ulang untuk diverifikasi');
  openModal(h('div', {}, closeBtn(), h('h3', {}, 'Perbarui data'), h('p', { class: 'sub' }, `NIM ${st.profile.nim}. Salah NIM? Tutup ini lalu pilih “Hapus pendaftaran” dan daftar ulang.`),
    h('form', { onsubmit: async (e) => {
      e.preventDefault(); err.hidden = true; btn.disabled = true;
      try {
        const body = idf.values();
        if (file.files[0]) body.docBase64 = await fileToBase64(file.files[0]);
        await api('POST', '/student/resubmit', body); closeModal(); toast('Data dikirim ulang.'); studentDash();
      } catch (x) { showErr(err, x.message); } finally { btn.disabled = false; }
    } }, err, idf.nodes, field('Ganti berkas (opsional)', file, 'Kosongkan jika tetap memakai berkas yang sudah diunggah. ' + DOC_HINT), btn)));
}
const SIZE_CHART = {
  S:   { 'Lingkar dada': 90,  'Lingkar pinggang': 80,  'Lingkar panggul': 92,  'Lebar punggung': 40, 'Panjang lengan': 55, 'Panjang baju': 65 },
  M:   { 'Lingkar dada': 95,  'Lingkar pinggang': 85,  'Lingkar panggul': 97,  'Lebar punggung': 42, 'Panjang lengan': 56, 'Panjang baju': 67 },
  L:   { 'Lingkar dada': 100, 'Lingkar pinggang': 90,  'Lingkar panggul': 102, 'Lebar punggung': 44, 'Panjang lengan': 57, 'Panjang baju': 70 },
  XL:  { 'Lingkar dada': 105, 'Lingkar pinggang': 95,  'Lingkar panggul': 107, 'Lebar punggung': 46, 'Panjang lengan': 58, 'Panjang baju': 72 },
  XXL: { 'Lingkar dada': 110, 'Lingkar pinggang': 100, 'Lingkar panggul': 112, 'Lebar punggung': 48, 'Panjang lengan': 59, 'Panjang baju': 74 },
  XXXL:{ 'Lingkar dada': 115, 'Lingkar pinggang': 105, 'Lingkar panggul': 117, 'Lebar punggung': 50, 'Panjang lengan': 60, 'Panjang baju': 76 },
};
const JACKET_SVG = '<svg viewBox="0 0 120 140" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M44 10l-6 4-22 12-4 74 14 3 4-58 6 76h40l6-76 4 58 14-3-4-74-22-12-6-4"/><path d="M44 10l16 30 16-30M60 40v90"/><circle cx="60" cy="62" r="2"/><circle cx="60" cy="78" r="2"/><circle cx="60" cy="94" r="2"/><path d="M82 52h12M30 100h14M76 100h14"/></svg>';
function sizeInfo(size) {
  if (!size) return h('div', { class: 'sizeinfo empty-s' }, 'Pilih ukuran di atas untuk melihat ukuran almamaternya.');
  const d = SIZE_CHART[size]; if (!d) return null;
  const t = document.createElement('template'); t.innerHTML = JACKET_SVG;
  return h('div', { class: 'sizeinfo', 'aria-live': 'polite' },
    h('div', { class: 'si-head' }, h('b', {}, `Ukuran almamater ${size}`), h('small', {}, 'Panjang (cm)')),
    h('div', { class: 'si-body' }, h('div', { class: 'si-art' }, t.content.firstChild),
      h('dl', { class: 'si-list' }, Object.entries(d).map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))));
}
function bookingCard(st) {
  let slotId = null, size = null;
  const btn = h('button', { class: 'btn lg block', disabled: true }, ico('check'), 'Konfirmasi jadwal');
  const upd = () => { btn.disabled = !(slotId && size); };
  const slotsEl = h('div', { class: 'choice' });
  const sizesEl = h('div', { class: 'sizes' });
  const infoEl = h('div', { class: 'sizeinfo-wrap' });
  const drawInfo = () => mount(infoEl, sizeInfo(size));
  const drawSlots = () => mount(slotsEl, st.slots.length ? st.slots.map((s) => h('button', { type: 'button', class: 'opt', role: 'radio', 'aria-checked': String(slotId === s.id), onclick: () => { slotId = s.id; drawSlots(); upd(); } },
    h('div', { class: 'slotline', style: 'border:0;padding:0;background:transparent' }, h('div', { class: 'd' }, h('small', {}, dayParts(s.date).mon), h('span', {}, dayParts(s.date).dd))),
    h('div', { class: 'm' }, h('b', {}, fmtDate(s.date)), h('small', {}, `${s.start}–${s.end} WITA`)), h('span', { class: 'badge info' }, `${s.remaining} kuota`)))
    : h('div', { class: 'empty' }, 'Belum ada jadwal yang dibuka. Kami akan mengirim notifikasi saat dibuka.'));
  const drawSizes = () => mount(sizesEl, st.sizes.map((z) => h('button', { type: 'button', class: 'sz', role: 'radio', 'aria-checked': String(size === z.size), disabled: z.available === 0, onclick: () => { size = z.size; drawSizes(); drawInfo(); upd(); } }, z.size, h('small', {}, z.available === 0 ? 'Habis' : z.available <= 10 ? 'Terbatas' : 'Tersedia'))));
  drawSlots(); drawSizes(); drawInfo();
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try { await api('POST', '/student/book', { slotId, size }); toast('Jadwal dikonfirmasi. QR Anda siap.'); studentDash(); }
    catch (e) { fail(e); studentDash(); }
  });
  return h('div', { class: 'card pad-lg' }, h('h3', {}, ico('cal'), '1. Pilih jadwal'), slotsEl,
    h('h3', { style: 'margin-top:26px' }, ico('box'), '2. Pilih ukuran'), sizesEl, infoEl,
    h('p', { style: 'color:var(--muted);font-size:12px;margin:10px 0 20px' }, 'Ukuran yang Anda pilih langsung dicadangkan setelah dikonfirmasi.'), btn);
}

/* ---------- staf ---------- */
let scanner = null;
function stopScanner() {
  if (!scanner) return;
  const s = scanner; scanner = null;
  try { Promise.resolve(s.stop()).then(() => s.clear()).catch(() => {}); } catch (_) { /* kamera belum berjalan */ }
}
function loadScript(src) {
  return new Promise((res, rej) => { if (window.Html5Qrcode) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Pemindai gagal dimuat.')); document.head.append(s); });
}
let staffTab = 'scan';
async function staffDash() {
  const app = $('#app');
  const isAdmin = me.role === 'admin';
  const tabs = [['scan', 'Pindai', 'scan'], ['today', 'Hari ini', 'list'], ['verify', 'Verifikasi', 'shield']];
  if (isAdmin) tabs.push(['stock', 'Stok', 'box'], ['slots', 'Jadwal', 'cal'], ['roster', 'Mahasiswa', 'users'], ['log', 'Riwayat', 'history'], ['staff', 'Petugas', 'gear']);
  if (!tabs.some((t) => t[0] === staffTab)) staffTab = 'scan';
  const content = h('div');
  const tb = h('div', { class: 'stabs', role: 'tablist' }, tabs.map(([k, t, ic]) => h('button', { role: 'tab', 'aria-selected': String(k === staffTab), onclick: () => { stopScanner(); staffTab = k; staffDash(); } }, ico(ic), t)));
  mount(app, h('div', { class: 'dash' }, h('div', { class: 'wrap' },
    h('h1', {}, isAdmin ? 'Panel Admin' : 'Panel Petugas'), h('p', { class: 'hello' }, `${me.name} · ${isAdmin ? 'Admin' : 'Petugas'}`), tb, content,
    h('div', { style: 'margin-top:24px' }, h('button', { class: 'btn soft sm', onclick: () => openModal(changePinView(false)) }, ico('key'), 'Ganti kata sandi')))));
  const views = { scan: tabScan, today: tabToday, verify: tabVerify, stock: tabStock, slots: tabSlots, roster: tabRoster, log: tabLog, staff: tabStaff };
  try { await views[staffTab](content); } catch (e) { mount(content, h('div', { class: 'err' }, e.message)); }
}

function resultCard(r, onConfirm, onDone) {
  const good = r.status === 'booked' && r.isToday;
  const cls = r.status === 'done' ? 'warnr' : good ? 'good' : 'badr';
  const msg = r.status === 'done' ? `Sudah diambil: ${fmtTs(r.doneAt)}${r.doneBy ? ' oleh ' + r.doneBy : ''}` : !r.isToday ? `Bukan jadwal hari ini (${fmtDate(r.date)})` : 'Siap diserahkan';
  const btn = h('button', { class: 'btn green lg block', disabled: !good }, ico('check'), 'Konfirmasi: almamater diserahkan');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try { const x = await onConfirm(); toast(`Selesai: ${x.name} (${x.size})`); onDone(true); } catch (e) { fail(e); onDone(false); }
  });
  return h('div', { class: 'result ' + cls }, h('span', { class: 'badge ' + (good ? 'ok' : r.status === 'done' ? 'warn' : 'no') }, msg),
    h('dl', { class: 'kv' }, h('dt', {}, 'Nama'), h('dd', {}, r.name), h('dt', {}, 'NIM'), h('dd', {}, r.nim), h('dt', {}, 'Prodi'), h('dd', {}, r.prodi || '-'),
      h('dt', {}, 'Ukuran'), h('dd', {}, r.size), h('dt', {}, 'Jadwal'), h('dd', {}, `${r.date} · ${r.start}–${r.end}`)), btn);
}
async function tabScan(root) {
  const out = h('div', { style: 'margin-top:16px' });
  const reader = h('div', { id: 'reader' });
  const status = h('p', { style: 'text-align:center;color:var(--muted);font-size:13px;margin-top:10px' }, 'Arahkan kamera ke QR mahasiswa.');
  const q = h('input', { placeholder: 'NIM atau nama mahasiswa', 'aria-label': 'Cari mahasiswa' });
  const list = h('div', { style: 'margin-top:12px;display:grid;gap:12px' });

  async function startScan() {
    mount(out);
    status.textContent = 'Menyalakan kamera…';
    try {
      await loadScript('vendor/html5-qrcode.min.js');
      scanner = new window.Html5Qrcode('reader');
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 230, height: 230 } }, async (text) => {
        if (!scanner) return; stopScanner(); status.textContent = 'Memeriksa QR…';
        try {
          const r = await api('POST', '/staff/scan', { token: text });
          status.textContent = '';
          mount(out, resultCard(r, () => api('POST', '/staff/handover', { token: text }), () => { mount(out, h('button', { class: 'btn block', onclick: startScan }, ico('scan'), 'Pindai berikutnya')); }));
        } catch (e) { status.textContent = ''; mount(out, h('div', { class: 'result badr' }, e.message), h('button', { class: 'btn block', style: 'margin-top:12px', onclick: startScan }, 'Pindai lagi')); }
      });
      status.textContent = 'Arahkan kamera ke QR mahasiswa.';
    } catch (e) { scanner = null; status.textContent = 'Kamera tidak dapat dipakai (butuh izin kamera dan HTTPS/localhost). Gunakan pencarian manual di bawah.'; }
  }
  const search = async (e) => {
    e.preventDefault();
    try {
      const rs = await api('POST', '/staff/lookup', { q: q.value });
      mount(list, rs.length ? rs.map((r) => r.status === 'booked' || r.status === 'done' ? resultCard(r, () => api('POST', '/staff/handover', { pickupId: r.pickupId }), () => search(e)) : null) : h('div', { class: 'empty' }, 'Tidak ada mahasiswa terjadwal dengan kata kunci itu.'));
    } catch (x) { fail(x); }
  };
  mount(root, h('div', { class: 'grid2' },
    h('div', { class: 'card pad-lg' }, h('h3', {}, ico('scan'), 'Pindai QR'), reader, status, out),
    h('div', { class: 'card pad-lg' }, h('h3', {}, ico('search'), 'Cari manual'), h('p', { style: 'color:var(--muted);font-size:13px;margin-bottom:12px' }, 'Jika QR/kamera bermasalah. Penyerahan manual tercatat sebagai "manual".'),
      h('form', { class: 'row', onsubmit: search }, searchBox(q), h('button', { class: 'btn', style: 'flex:none' }, 'Cari')), list)));
  startScan();
}
async function tabToday(root) {
  const d = await api('GET', '/staff/today');
  const pct = d.total ? Math.round((d.done / d.total) * 100) : 0;
  mount(root, h('div', { class: 'kpis' }, h('div', { class: 'kpi' }, h('b', {}, d.total), h('span', {}, 'Terjadwal hari ini')), h('div', { class: 'kpi' }, h('b', {}, d.done), h('span', {}, 'Sudah diambil')), h('div', { class: 'kpi' }, h('b', {}, d.total - d.done), h('span', {}, 'Belum datang'))),
    h('div', { class: 'card' }, h('div', { class: 'progress', style: 'margin-bottom:16px' }, h('i', { style: `width:${pct}%` })),
      d.items.length ? h('div', { class: 'tscroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Jam', 'NIM', 'Nama', 'Ukuran', 'Status'].map((x) => h('th', {}, x)))),
        h('tbody', {}, d.items.map((r) => h('tr', {}, h('td', {}, r.start), h('td', {}, r.nim), h('td', {}, r.name), h('td', {}, r.size), h('td', {}, h('span', { class: 'badge ' + (r.status === 'done' ? 'ok' : 'info') }, r.status === 'done' ? 'Selesai' : 'Menunggu'))))))) : h('div', { class: 'empty' }, 'Tidak ada jadwal untuk hari ini.')));
}
async function tabStock(root) {
  const d = await api('GET', '/admin/stock');
  const reason = h('input', { placeholder: 'Alasan (mis. barang masuk dari konveksi)', required: true });
  const act = (size, mode, input) => async () => {
    const v = Number(input.value);
    if (!Number.isInteger(v)) return toast('Isi jumlah bulat.', true);
    try { await api('POST', '/admin/stock', { size, mode, value: v, reason: reason.value }); toast('Stok diperbarui.'); staffDash(); } catch (e) { fail(e); }
  };
  mount(root, h('div', { class: 'note', style: 'margin-bottom:16px' }, 'Setiap perubahan stok wajib beralasan dan tercatat di Riwayat. "Tersedia" = stok dikurangi ukuran yang sudah dicadangkan mahasiswa.'),
    h('div', { class: 'card', style: 'margin-bottom:16px' }, field('Alasan perubahan', reason)),
    h('div', { class: 'stockadm' }, d.items.map((s) => { const inp = h('input', { type: 'number', step: 1, placeholder: 'jumlah', style: 'width:100%;border:1.5px solid var(--line);border-radius:12px;padding:9px 12px;font:inherit' });
      return h('div', { class: 'card' }, h('span', { class: 'badge info' }, `Ukuran ${s.size}`), h('b', { class: 'q', style: 'margin-top:8px' }, s.qty), h('small', { style: 'color:var(--muted)' }, `tersedia dipesan: ${s.available}`),
        h('div', { style: 'margin:12px 0 8px' }, inp), h('div', { class: 'row' }, h('button', { class: 'btn sm soft', onclick: act(s.size, 'add', inp) }, '± Tambah'), h('button', { class: 'btn sm ghost', onclick: act(s.size, 'set', inp) }, 'Set')));
    })));
}
async function tabSlots(root) {
  const d = await api('GET', '/admin/slots');
  const date = h('input', { type: 'date', required: true }), start = h('input', { type: 'time', required: true, value: '09:00' }), end = h('input', { type: 'time', required: true, value: '12:00' }), quota = h('input', { type: 'number', min: 1, max: 5000, value: 100, required: true });
  const form = h('form', { class: 'card', style: 'margin-bottom:18px', onsubmit: async (e) => {
    e.preventDefault();
    try { const r = await api('POST', '/admin/slots', { date: date.value, start: start.value, end: end.value, quota: Number(quota.value) }); toast(`Jadwal dibuat. ${r.notified} mahasiswa diberi notifikasi.`); staffDash(); } catch (x) { fail(x); } } },
  h('h3', {}, ico('cal'), 'Buat jadwal baru'), h('div', { class: 'row' }, field('Tanggal', date), field('Mulai', start), field('Selesai', end), field('Kuota', quota)), h('button', { class: 'btn' }, 'Buat & kirim notifikasi'));
  mount(root, form, h('div', { class: 'card' }, h('h3', {}, 'Daftar jadwal'), d.items.length ? h('div', { class: 'tscroll' }, h('table', { class: 't' },
    h('thead', {}, h('tr', {}, ['Tanggal', 'Jam', 'Terisi', 'Selesai', 'Status', ''].map((x) => h('th', {}, x)))),
    h('tbody', {}, d.items.map((s) => h('tr', {}, h('td', {}, s.date), h('td', {}, `${s.start}–${s.end}`), h('td', {}, `${s.booked}/${s.quota}`), h('td', {}, s.done),
      h('td', {}, h('span', { class: 'badge ' + (s.open ? 'ok' : 'no') }, s.open ? 'Dibuka' : 'Ditutup')),
      h('td', { style: 'white-space:nowrap' }, h('button', { class: 'btn sm soft', onclick: async () => { try { await api('POST', `/admin/slots/${s.id}/toggle`); staffDash(); } catch (e) { fail(e); } } }, s.open ? 'Tutup' : 'Buka'), ' ',
        h('button', { class: 'btn sm danger', onclick: async () => { if (!confirm('Hapus jadwal?')) return; try { await api('DELETE', `/admin/slots/${s.id}`); staffDash(); } catch (e) { fail(e); } } }, 'Hapus'))))))) : h('div', { class: 'empty' }, 'Belum ada jadwal.')));
}
let vStatus = 'pending';
const VBADGE = { pending: ['warn', 'Menunggu'], rejected: ['no', 'Ditolak'], verified: ['ok', 'Terverifikasi'] };
async function tabVerify(root) {
  const q = h('input', { placeholder: 'Cari NIM / nama', 'aria-label': 'Cari pendaftar' });
  const chips = h('div', { class: 'tabs', style: 'max-width:560px' });
  const body = h('div');
  const draw = async () => {
    const d = await api('GET', `/staff/verifications?status=${vStatus}&q=${encodeURIComponent(q.value)}`);
    mount(chips, [['pending', 'Menunggu'], ['rejected', 'Ditolak'], ['verified', 'Terverifikasi']].map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(k === vStatus), onclick: () => { vStatus = k; draw().catch(fail); } }, `${t} (${d.counts[k]})`)));
    mount(body, d.items.length ? h('div', { class: 'tscroll' }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, ['Dikirim', 'NIM', 'Nama', 'Prodi', 'No. kelulusan', 'Keterangan', ''].map((x) => h('th', {}, x)))),
      h('tbody', {}, d.items.map((r) => h('tr', {}, h('td', {}, fmtTs(r.submitted_at)), h('td', {}, r.nim), h('td', {}, r.name), h('td', {}, r.prodi), h('td', {}, r.grad_number || '-'),
        h('td', {}, r.dup_grad ? h('span', { class: 'badge warn', title: 'Ada pendaftar lain dengan nomor kelulusan yang sama' }, `No. kelulusan sama dg ${r.dup_grad} lain`) : null,
          r.status === 'rejected' ? h('small', { style: 'display:block;color:var(--muted)' }, r.reject_reason) : null,
          r.status === 'verified' ? h('small', { style: 'display:block;color:var(--muted)' }, `${r.verified_by_name || 'Sistem'} · ${fmtTs(r.verified_at)}`) : null),
        h('td', {}, h('button', { class: 'btn sm ' + (r.status === 'pending' ? '' : 'soft'), onclick: () => reviewModal(r, () => draw().catch(fail)) }, r.status === 'pending' ? 'Periksa' : 'Lihat')))))))
      : h('div', { class: 'empty' }, vStatus === 'pending' ? 'Tidak ada pendaftar yang menunggu verifikasi.' : 'Tidak ada data.'));
  };
  q.addEventListener('input', () => { clearTimeout(q._t); q._t = setTimeout(() => draw().catch(fail), 250); });
  mount(root, h('div', { class: 'note', style: 'margin-bottom:16px' }, 'Data diisi sendiri oleh mahasiswa. Cocokkan dengan berkas yang diunggah: jika hanya salah ketik kecil, betulkan isian lalu setujui; jika berkas tidak sah, tidak terbaca, atau tidak cocok, tolak dengan alasan.'),
    h('div', { class: 'card' }, chips, h('div', { style: 'margin-bottom:12px' }, searchBox(q)), body));
  await draw();
}
function reviewModal(r, onDone) {
  const pending = r.status === 'pending';
  const err = errBox();
  const idf = identityFields({ name: r.name, prodi: r.prodi, gradNumber: r.grad_number }, true);
  [idf.name, idf.prodi, idf.grad].forEach((i) => { i.readOnly = !pending; i.required = true; });
  const src = `api/staff/doc/${encodeURIComponent(r.nim)}`;
  const isPdf = r.doc_mime === 'application/pdf';
  const reason = h('input', { placeholder: 'mis. berkas buram / nama tidak sesuai', maxlength: 200 });
  const submittedAt = r.submitted_at;
  const send = async (kind) => {
    err.hidden = true;
    try {
      if (kind === 'approve') await api('POST', `/staff/verifications/${r.nim}/approve`, { ...idf.values(), submittedAt });
      else await api('POST', `/staff/verifications/${r.nim}/reject`, { reason: reason.value.trim(), submittedAt });
      closeModal(); toast(kind === 'approve' ? 'Data diverifikasi.' : 'Pendaftaran ditolak.'); onDone();
    } catch (x) { showErr(err, x.message); }
  };
  const doc = r.has_doc
    ? h('div', { class: 'docview' }, isPdf ? h('div', { style: 'text-align:center;padding:20px' }, h('p', { style: 'color:var(--muted);margin-bottom:12px' }, 'Berkas berformat PDF.'), h('a', { class: 'btn', href: src, target: '_blank', rel: 'noopener' }, 'Buka PDF di tab baru'))
        : h('img', { src, alt: `Berkas bukti kelulusan ${r.nim}` }))
    : h('div', { class: 'docview' }, h('p', { style: 'color:var(--muted)' }, 'Tidak ada berkas (akun lama).'));
  const box = openModal(h('div', {}, closeBtn(), h('h3', {}, pending ? 'Periksa data & berkas' : 'Data pendaftar'),
    h('p', { class: 'sub' }, `NIM ${r.nim} · ${VBADGE[r.status][1]}`),
    h('div', { class: 'review' }, h('div', {}, doc, r.has_doc && !isPdf ? h('p', { style: 'font-size:12px;margin-top:8px' }, h('a', { href: src, target: '_blank', rel: 'noopener', style: 'color:var(--blue-d);font-weight:700' }, 'Buka ukuran penuh')) : null),
      h('div', {}, err,
        r.dup_grad ? h('div', { class: 'note warn', style: 'margin-bottom:12px' }, `Nomor kelulusan ini juga dipakai ${r.dup_grad} pendaftar lain. Periksa dengan teliti.`) : null,
        pending ? h('p', { style: 'color:var(--muted);font-size:13px;margin-bottom:12px' }, 'Sesuaikan isian di bawah agar sama persis dengan berkas, lalu setujui.') : null,
        idf.nodes,
        pending ? [h('div', { class: 'row', style: 'margin-bottom:18px' }, h('button', { class: 'btn green', onclick: () => send('approve') }, ico('check'), 'Setujui')),
          field('Alasan penolakan (wajib jika menolak)', reason), h('button', { class: 'btn danger block', onclick: () => send('reject') }, 'Tolak pendaftaran')]
          : (r.status === 'rejected' ? h('div', { class: 'err' }, `Alasan penolakan: ${r.reject_reason || '-'}`) : null)))), );
  box.classList.add('wide');
}
function deleteStudentModal(r, onDone) {
  const reason = h('input', { placeholder: 'mis. data ganda / salah input', maxlength: 200, required: true });
  const err = errBox();
  const btn = h('button', { class: 'btn danger block', type: 'submit' }, ico('x'), 'Hapus mahasiswa');
  const extra = r.status === 'done' ? 'Almamater mahasiswa ini sudah tercatat diambil. Riwayat pengambilannya ikut hilang dari rekap, dan stok tidak dikembalikan.'
    : r.status === 'booked' ? 'Jadwal dan ukuran yang sudah dipesan akan dibatalkan.' : 'Akun dan berkas yang diunggah akan dihapus.';
  openModal(h('form', { onsubmit: async (e) => {
    e.preventDefault(); btn.disabled = true;
    try { await api('POST', `/admin/students/${r.nim}/remove`, { reason: reason.value.trim() }); closeModal(); toast('Mahasiswa dihapus.'); onDone(); }
    catch (x) { showErr(err, x.message); btn.disabled = false; }
  } }, closeBtn(), h('h3', {}, 'Hapus mahasiswa?'),
  h('p', { class: 'sub' }, `${r.name} (${r.nim}). Tindakan ini tidak bisa dibatalkan.`),
  h('div', { class: 'note warn', style: 'margin-bottom:14px' }, extra), err,
  field('Alasan (min. 5 karakter)', reason), btn));
  reason.focus();
}
async function tabRoster(root) {
  const q = h('input', { placeholder: 'Cari NIM / nama', 'aria-label': 'Cari' });
  const body = h('div');
  const draw = async () => {
    const d = await api('GET', '/admin/roster?q=' + encodeURIComponent(q.value));
    mount(body, h('div', { class: 'tscroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['NIM', 'Nama', 'Prodi', 'Verifikasi', 'Status', ''].map((x) => h('th', {}, x)))),
      h('tbody', {}, d.items.map((r) => h('tr', {}, h('td', {}, r.nim), h('td', {}, r.name), h('td', {}, r.prodi),
        h('td', {}, h('span', { class: 'badge ' + VBADGE[r.verify_status][0] }, VBADGE[r.verify_status][1])),
        h('td', {}, r.status === 'done' ? h('span', { class: 'badge ok' }, `Diambil (${r.size})`) : r.status === 'booked' ? h('span', { class: 'badge info' }, `Terjadwal (${r.size})`) : h('span', { class: 'badge warn' }, 'Belum')),
        h('td', { style: 'white-space:nowrap' }, r.registered ? h('button', { class: 'btn sm soft', onclick: async () => {
          if (!confirm(`Reset PIN ${r.name}? PIN lama tidak berlaku lagi.`)) return;
          try { const x = await api('POST', `/admin/students/${r.nim}/reset-pin`); openModal(h('div', {}, closeBtn(), h('h3', {}, 'PIN sementara'), h('p', { class: 'sub' }, `Berikan ke ${r.name} secara langsung. Hanya tampil sekali; mahasiswa wajib menggantinya.`), h('div', { class: 'tempbox' }, x.tempPin))); } catch (e) { fail(e); } } }, 'Reset PIN') : null, ' ',
          h('button', { class: 'btn sm danger', style: 'margin-left:6px', onclick: () => deleteStudentModal(r, draw) }, ico('x'), 'Hapus'))))))),
      h('p', { style: 'color:var(--muted);font-size:12px;margin-top:10px' }, `Menampilkan maks. 50 dari ${d.total} data.`));
  };
  q.addEventListener('input', () => { clearTimeout(q._t); q._t = setTimeout(draw, 250); });
  mount(root, h('div', { class: 'card', style: 'margin-bottom:20px' }, h('h3', {}, ico('download'), 'Ekspor rekap pengambilan'), h('p', { style: 'color:var(--muted);font-size:13px;margin-bottom:12px' }, 'Seluruh jadwal, ukuran, status, waktu, dan petugas dalam format CSV (bisa dibuka di Excel). Data mahasiswa tidak diimpor dari CSV; mahasiswa mengisi sendiri dan dicocokkan dengan berkas unggahan mereka.'), h('a', { class: 'btn', href: 'api/admin/export.csv', download: true }, ico('download'), 'Unduh CSV')),
    h('div', { class: 'card' }, h('div', { style: 'margin-bottom:12px' }, searchBox(q)), body));
  await draw();
}
async function tabLog(root) {
  const [a, s] = await Promise.all([api('GET', '/admin/audit'), api('GET', '/admin/stock')]);
  const undo = async (id) => { const reason = prompt('Alasan koreksi (min. 5 karakter):'); if (!reason) return; try { await api('POST', `/admin/pickups/${id}/undo`, { reason }); toast('Dikoreksi, stok dikembalikan.'); staffDash(); } catch (e) { fail(e); } };
  const lookup = h('input', { placeholder: 'Koreksi salah tandai: cari NIM…' });
  const res = h('div', { style: 'margin-top:12px' });
  lookup.addEventListener('input', () => { clearTimeout(lookup._t); lookup._t = setTimeout(async () => {
    if (lookup.value.trim().length < 3) return mount(res);
    try { const rs = (await api('POST', '/staff/lookup', { q: lookup.value })).filter((r) => r.status === 'done');
      mount(res, rs.length ? rs.map((r) => h('div', { class: 'slotline', style: 'margin-bottom:8px' }, h('div', { class: 'm' }, h('b', {}, r.name), h('small', {}, `${r.nim} · ${r.size} · ${fmtTs(r.doneAt)}`)), h('button', { class: 'btn sm danger', onclick: () => undo(r.pickupId) }, 'Koreksi'))) : h('div', { class: 'empty' }, 'Tidak ada data selesai yang cocok.')); } catch (e) { fail(e); } }, 300); });
  mount(root, h('div', { class: 'card', style: 'margin-bottom:18px' }, h('h3', {}, ico('history'), 'Koreksi penandaan "selesai"'), searchBox(lookup), res),
    h('div', { class: 'grid2' },
      h('div', { class: 'card' }, h('h3', {}, 'Riwayat stok'), h('div', { class: 'tscroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Waktu', 'Uk.', 'Δ', 'Sisa', 'Oleh', 'Alasan'].map((x) => h('th', {}, x)))),
        h('tbody', {}, s.log.map((l) => h('tr', {}, h('td', {}, fmtTs(l.created_at)), h('td', {}, l.size), h('td', {}, (l.delta > 0 ? '+' : '') + l.delta), h('td', {}, l.qty_after), h('td', {}, l.actor || '-'), h('td', {}, l.reason))))))),
      h('div', { class: 'card' }, h('h3', {}, 'Log aktivitas'), h('div', { class: 'tscroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Waktu', 'Pelaku', 'Aksi', 'Detail'].map((x) => h('th', {}, x)))),
        h('tbody', {}, a.items.map((l) => h('tr', {}, h('td', {}, fmtTs(l.created_at)), h('td', {}, l.actor || 'sistem/mhs'), h('td', {}, l.action), h('td', {}, l.detail)))))))));
}
async function tabStaff(root) {
  const d = await api('GET', '/admin/staff');
  const un = h('input', { required: true, autocapitalize: 'none', pattern: '[a-z0-9._-]{3,30}' }), nm = h('input', { required: true }), role = h('select', {}, h('option', { value: 'petugas' }, 'Petugas (hanya memindai)'), h('option', { value: 'admin' }, 'Admin (stok, jadwal, data)'));
  const showTemp = (title, t) => openModal(h('div', {}, closeBtn(), h('h3', {}, title), h('p', { class: 'sub' }, 'Berikan secara langsung. Hanya tampil sekali; wajib diganti saat login pertama.'), h('div', { class: 'tempbox' }, t)));
  mount(root, h('form', { class: 'card', style: 'margin-bottom:18px', onsubmit: async (e) => { e.preventDefault(); try { const r = await api('POST', '/admin/staff', { username: un.value, name: nm.value, role: role.value }); showTemp('Akun dibuat', r.tempPassword); staffDash(); } catch (x) { fail(x); } } },
    h('h3', {}, ico('gear'), 'Tambah akun staf'), h('div', { class: 'row' }, field('Nama pengguna', un), field('Nama lengkap', nm), field('Peran', role)), h('button', { class: 'btn' }, 'Buat akun')),
    h('div', { class: 'card' }, h('h3', {}, 'Akun staf'), h('div', { class: 'tscroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Pengguna', 'Nama', 'Peran', 'Status', ''].map((x) => h('th', {}, x)))),
      h('tbody', {}, d.items.map((u) => h('tr', {}, h('td', {}, u.username), h('td', {}, u.name), h('td', {}, u.role), h('td', {}, h('span', { class: 'badge ' + (u.active ? 'ok' : 'no') }, u.active ? 'Aktif' : 'Nonaktif')),
        h('td', { style: 'white-space:nowrap' }, h('button', { class: 'btn sm soft', onclick: async () => { try { const r = await api('POST', `/admin/staff/${u.id}/reset`); showTemp('Kata sandi sementara', r.tempPassword); } catch (e) { fail(e); } } }, 'Reset sandi'), ' ',
          u.id === me.id ? null : h('button', { class: 'btn sm danger', onclick: async () => { try { await api('POST', `/admin/staff/${u.id}/toggle`); staffDash(); } catch (e) { fail(e); } } }, u.active ? 'Nonaktifkan' : 'Aktifkan')))))))));
}

/* ---------- router ---------- */
async function render() {
  stopScanner(); drawChrome();
  const hash = location.hash || '#/';
  if (hash === '#/akun' && me) {
    if (me.mustChange) { mount($('#app'), h('div', { class: 'dash' }, h('div', { class: 'wrap' }, h('h1', {}, 'Satu langkah lagi'), h('p', { class: 'hello' }, 'Ganti kredensial sementara Anda untuk melanjutkan.')))); openModal(changePinView(true), { dismissible: false }); return; }
    return me.role === 'mahasiswa' ? studentDash() : staffDash();
  }
  if (hash === '#/akun' && !me) { location.hash = '#/'; return; }
  closeModalIfForced();
  await landing();
  window.scrollTo(0, 0);
  const rm = /^#\/reset\/([0-9a-f]{64})$/.exec(hash); // tautan dari email: #/reset/<token>
  if (rm) resetPinModal(rm[1]);
}
function closeModalIfForced() { /* modal paksa hanya muncul di #/akun */ }
async function boot(target) {
  try { me = (await api('GET', '/me')).user; } catch (_) { me = null; }
  if (target && location.hash !== target) location.hash = target; else await render();
}
window.addEventListener('hashchange', render);
boot();
})();
