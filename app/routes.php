<?php
declare(strict_types=1);

// Semua endpoint /api/*. Alur dan pesan galat sengaja sama dengan versi Node.js
// agar frontend (public/app.js) tidak perlu berubah selain cara menggambar QR.

const PICKUP_SQL = 'SELECT p.*, s.date, s.start, s."end", u.name, u.nim, r.prodi, st.name AS staff_name
  FROM pickups p JOIN slots s ON s.id = p.slot_id JOIN users u ON u.id = p.user_id
  JOIN roster r ON r.nim = u.nim LEFT JOIN users st ON st.id = p.done_by';

// ---------- query bersama ----------
function availability(int $excludeUserId = -1): array
{
    $res = [];
    foreach (all("SELECT size, COUNT(*) c FROM pickups WHERE status='booked' AND user_id != ? GROUP BY size", [$excludeUserId]) as $r) {
        $res[$r['size']] = (int) $r['c'];
    }
    $out = [];
    foreach (all('SELECT size, qty FROM stock') as $s) {
        $out[] = ['size' => $s['size'], 'qty' => (int) $s['qty'], 'available' => max(0, (int) $s['qty'] - ($res[$s['size']] ?? 0))];
    }
    usort($out, fn($a, $b) => array_search($a['size'], SIZES, true) <=> array_search($b['size'], SIZES, true));
    return $out;
}
function slotRows(bool $onlyOpenFuture): array
{
    $sql = 'SELECT s.id, s.date, s.start, s."end", s.quota, s.open,
      (SELECT COUNT(*) FROM pickups p WHERE p.slot_id = s.id) AS booked,
      (SELECT COUNT(*) FROM pickups p WHERE p.slot_id = s.id AND p.status=\'done\') AS done
      FROM slots s ' . ($onlyOpenFuture ? 'WHERE s.open = 1 AND s.date >= ?' : '') . ' ORDER BY s.date, s.start';
    $rows = all($sql, $onlyOpenFuture ? [todayWita()] : []);
    foreach ($rows as $i => $r) $rows[$i]['remaining'] = max(0, (int) $r['quota'] - (int) $r['booked']);
    return $rows;
}
function pickupView(?array $p): ?array
{
    return $p ? [
        'id' => $p['id'], 'status' => $p['status'], 'size' => $p['size'], 'doneAt' => $p['done_at'], 'slotId' => $p['slot_id'],
        'date' => $p['date'], 'start' => $p['start'], 'end' => $p['end'],
    ] : null;
}
function previewOf(array $p): array
{
    return [
        'pickupId' => $p['id'], 'name' => $p['name'], 'nim' => $p['nim'], 'prodi' => $p['prodi'], 'size' => $p['size'], 'status' => $p['status'],
        'date' => $p['date'], 'start' => $p['start'], 'end' => $p['end'], 'doneAt' => $p['done_at'], 'doneBy' => $p['staff_name'],
        'isToday' => $p['date'] === todayWita(),
    ];
}
function publicUser(array $u): array
{
    return ['id' => $u['id'], 'role' => $u['role'], 'name' => $u['name'], 'nim' => $u['nim'], 'username' => $u['username'], 'mustChange' => (bool) $u['must_change']];
}
function likeOf($q, int $max = 60): string
{
    $q = mb_substr(trim((string) $q), 0, $max);
    return '%' . preg_replace('/[%_\\\\]/', '', $q) . '%';
}
function handover(array $actor, int $pickupId, string $method): array
{
    return tx(function () use ($actor, $pickupId, $method) {
        $p = one(PICKUP_SQL . ' WHERE p.id = ?', [$pickupId]);
        if (!$p) throw new HttpError(404, 'Data pengambilan tidak ditemukan.');
        if ($p['status'] === 'done') throw new HttpError(409, 'Sudah diambil pada ' . $p['done_at'] . '.');
        if ($p['date'] !== todayWita()) throw new HttpError(409, 'Jadwal mahasiswa ini ' . $p['date'] . ', bukan hari ini.');
        $r = q('UPDATE stock SET qty = qty - 1 WHERE size = ? AND qty > 0', [$p['size']]);
        if ($r->rowCount() === 0) throw new HttpError(409, 'Stok ukuran ' . $p['size'] . ' habis.');
        $u = q("UPDATE pickups SET status='done', done_at=?, done_by=?, method=? WHERE id=? AND status='booked'",
            [nowIso(), $actor['id'], $method, $p['id']]);
        if ($u->rowCount() === 0) throw new HttpError(409, 'Sudah diproses petugas lain.');
        $after = (int) one('SELECT qty FROM stock WHERE size = ?', [$p['size']])['qty'];
        q('INSERT INTO stock_log(size, delta, qty_after, reason, user_id, created_at) VALUES (?,?,?,?,?,?)',
            [$p['size'], -1, $after, 'Pengambilan ' . $p['nim'], $actor['id'], nowIso()]);
        audit($actor['id'], 'handover', $p['nim'] . ' ' . $p['size'] . ' via ' . $method);
        notify((int) $p['user_id'], 'Almamater ukuran ' . $p['size'] . ' telah diambil. Terima kasih!');
        return ['ok' => true, 'name' => $p['name'], 'nim' => $p['nim'], 'size' => $p['size']];
    });
}
function csvCell($v): string
{
    $s = $v === null ? '' : (string) $v;
    if (preg_match('/^[=+\-@\t\r]/', $s)) $s = "'" . $s; // cegah formula injection di Excel
    return '"' . str_replace('"', '""', $s) . '"';
}

// ---------- tabel rute ----------
$ROUTES = [];
/** $roles: null = publik, 'login' = cukup masuk, array = daftar peran yang diizinkan. */
function route(string $method, string $pattern, $roles, callable $fn): void
{
    global $ROUTES;
    $ROUTES[] = [$method, '#^' . $pattern . '$#D', $roles, $fn];
}
function guardRoles($roles, ?array $user): void
{
    if ($roles === null) return;
    if (!$user) throw new HttpError(401, 'Silakan masuk terlebih dahulu.');
    if ($roles === 'login') return;
    if (!in_array($user['role'], $roles, true)) throw new HttpError(403, 'Anda tidak memiliki akses ke fitur ini.');
    if ($user['must_change']) throw new HttpError(403, 'Ganti PIN/kata sandi sementara Anda dahulu.', 'must_change');
}

const STAFF = ['petugas', 'admin'];
const ADMIN = ['admin'];
const STUDENT = ['mahasiswa'];

// ---------- PUBLIC ----------
route('GET', '/public/overview', null, function (array $c) {
    $av = availability();
    $stock = array_map(fn($a) => ['size' => $a['size'], 'status' => $a['available'] === 0 ? 'habis' : ($a['available'] <= 10 ? 'terbatas' : 'tersedia')], $av);
    $total = (int) one("SELECT COUNT(*) c FROM roster WHERE verify_status = 'verified'")['c'];
    $registered = (int) one('SELECT COUNT(*) c FROM roster WHERE registered = 1')['c'];
    $done = (int) one("SELECT COUNT(*) c FROM pickups WHERE status='done'")['c'];
    $slots = array_map(fn($s) => ['date' => $s['date'], 'start' => $s['start'], 'end' => $s['end'], 'remaining' => $s['remaining']], slotRows(true));
    return ['stock' => $stock, 'stats' => ['total' => $total, 'registered' => $registered, 'done' => $done], 'slots' => $slots];
});

// ---------- AUTH ----------
// Verifikasi email sebelum mendaftar: kirim kode 6 digit ke alamat yang diisi.
route('POST', '/auth/email-code', null, function (array $c) {
    $email = cleanEmail($c['body']['email'] ?? null);
    $key = 'ev:' . $c['ip'];
    guard($key, 6);
    if (one('SELECT 1 FROM users WHERE email = ?', [$email])) {
        throw new HttpError(409, 'Email ini sudah dipakai akun lain. Gunakan email yang berbeda.');
    }
    $prev = one('SELECT sent_at FROM email_verifications WHERE email = ?', [$email]);
    if ($prev && nowMs() - (int) $prev['sent_at'] < EMAIL_CODE_COOLDOWN_MS) {
        throw new HttpError(429, 'Kode baru saja dikirim. Tunggu 1 menit sebelum meminta lagi.');
    }
    failAttempt($key); // maks. 6 permintaan per 10 menit per alamat IP
    $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    q('INSERT INTO email_verifications(email, code_hash, expires_at, tries, sent_at) VALUES (?,?,?,0,?)
       ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, tries = 0, sent_at = excluded.sent_at',
        [$email, hash('sha256', $code . '|' . $email), nowMs() + EMAIL_CODE_MS, nowMs()]);
    queueMail($email, '', 'AlmaPick UNM: kode verifikasi email',
        "Halo,\n\nKode verifikasi email untuk pendaftaran AlmaPick UNM Anda:\n\n    $code\n\n"
        . "Kode berlaku 10 menit. Jangan bagikan kode ini kepada siapa pun.\n"
        . "Jika Anda tidak merasa mendaftar, abaikan email ini.\n\nSalam,\nAlmaPick UNM");
    return ['ok' => true];
});

route('POST', '/auth/register', null, function (array $c) {
    $b = $c['body'];
    $nim = str($b['nim'] ?? null, 20, 'NIM');
    $pin = $b['pin'] ?? null;
    $key = 'reg:' . $c['ip'];
    guard($key, 20);
    if (!validNim($nim)) throw bad('Format NIM tidak valid.');
    $id = cleanIdentity($b);
    $email = cleanEmail($b['email'] ?? null);
    checkPin($pin, $nim);
    $doc = parseDoc($b['docBase64'] ?? null);
    if (one('SELECT 1 FROM roster WHERE nim = ?', [$nim])) {
        failAttempt($key);
        throw new HttpError(409, 'NIM ini sudah terdaftar. Silakan masuk. Jika bukan Anda yang mendaftar, hubungi admin untuk menghapus pendaftaran tersebut.');
    }
    if (one('SELECT 1 FROM users WHERE email = ?', [$email])) {
        failAttempt($key);
        throw new HttpError(409, 'Email ini sudah dipakai akun lain. Gunakan email yang berbeda.');
    }
    // Email harus terverifikasi: kode 6 digit yang dikirim ke alamat ini.
    $code = preg_replace('/\s+/', '', (string) ($b['emailCode'] ?? ''));
    if (!preg_match('/^[0-9]{6}$/D', $code)) throw bad('Masukkan kode verifikasi 6 digit yang dikirim ke email Anda.');
    $ev = one('SELECT * FROM email_verifications WHERE email = ?', [$email]);
    if (!$ev || (int) $ev['expires_at'] < nowMs()) throw bad('Kode verifikasi belum diminta atau sudah kedaluwarsa. Klik "Kirim kode" untuk meminta kode baru.');
    if ((int) $ev['tries'] >= EMAIL_CODE_MAX_TRIES) throw new HttpError(429, 'Terlalu banyak salah memasukkan kode. Minta kode baru.');
    if (!hash_equals((string) $ev['code_hash'], hash('sha256', $code . '|' . $email))) {
        q('UPDATE email_verifications SET tries = tries + 1 WHERE email = ?', [$email]);
        throw bad('Kode verifikasi salah.');
    }
    failAttempt($key); // setiap pendaftaran dihitung agar tidak bisa dipakai untuk membanjiri server
    $file = writeDoc($doc);
    try {
        $uid = tx(function () use ($nim, $email, $id, $file, $doc, $pin) {
            q("INSERT INTO roster(nim, name, prodi, grad_hash, grad_number, registered, verify_status, doc_file, doc_mime, submitted_at)
               VALUES (?,?,?,'',?,1,'pending',?,?,?)", [$nim, $id['name'], $id['prodi'], $id['grad'], $file, $doc['mime'], nowIso()]);
            q("INSERT INTO users(role, nim, email, name, pin_hash, created_at) VALUES ('mahasiswa',?,?,?,?,?)", [$nim, $email, $id['name'], hashSecret($pin), nowIso()]);
            $uid = lastId();
            audit(null, 'register', $nim);
            return $uid;
        });
    } catch (Throwable $e) {
        deleteDoc($file);
        throw $e;
    }
    q('DELETE FROM email_verifications WHERE email = ?', [$email]);
    notify($uid, 'Pendaftaran diterima. Petugas akan mencocokkan data Anda dengan berkas yang diunggah. Anda bisa memilih jadwal setelah data diverifikasi.');
    startSession($uid);
    return ['ok' => true];
});

route('POST', '/auth/login', null, function (array $c) {
    // Pengenal bisa NIM atau email (field lama 'nim' tetap diterima).
    $ident = str($c['body']['id'] ?? ($c['body']['nim'] ?? null), 120, 'NIM atau email');
    $pin = str($c['body']['pin'] ?? null, 64, 'PIN');
    $isEmail = str_contains($ident, '@');
    if ($isEmail) $ident = mb_strtolower($ident);
    $key = 's:' . $c['ip'] . ':' . $ident;
    guard($key);
    $u = $isEmail
        ? one("SELECT * FROM users WHERE email = ? AND role = 'mahasiswa'", [$ident])
        : one("SELECT * FROM users WHERE nim = ? AND role = 'mahasiswa'", [$ident]);
    if (!$u || !$u['active'] || !verifySecret($pin, $u['pin_hash'])) {
        failAttempt($key);
        throw new HttpError(401, 'NIM/email atau PIN salah.');
    }
    clearAttempts($key);
    startSession((int) $u['id']);
    return ['ok' => true, 'mustChange' => (bool) $u['must_change']];
});

// Lupa PIN: kirim tautan reset ke email terdaftar. Jawaban selalu sama agar akun tidak bisa ditebak.
route('POST', '/auth/forgot', null, function (array $c) {
    $ident = str($c['body']['id'] ?? null, 120, 'NIM atau email');
    $isEmail = str_contains($ident, '@');
    if ($isEmail) $ident = mb_strtolower($ident);
    $key = 'f:' . $c['ip'];
    guard($key, 5);
    failAttempt($key); // setiap permintaan dihitung (maks. 5 per 10 menit per alamat)
    $u = $isEmail
        ? one("SELECT * FROM users WHERE email = ? AND role = 'mahasiswa'", [$ident])
        : one("SELECT * FROM users WHERE nim = ? AND role = 'mahasiswa'", [$ident]);
    if ($u && $u['active'] && !empty($u['email'])) {
        $token = bin2hex(random_bytes(32));
        q('DELETE FROM password_resets WHERE user_id = ? OR expires_at < ?', [$u['id'], nowMs()]);
        q('INSERT INTO password_resets(token_hash, user_id, expires_at) VALUES (?,?,?)', [hash('sha256', $token), $u['id'], nowMs() + RESET_MS]);
        audit((int) $u['id'], 'forgot_pin', (string) $u['nim']);
        queueMail($u['email'], (string) $u['name'], 'AlmaPick UNM: reset PIN Anda',
            "Halo {$u['name']},\n\nKami menerima permintaan reset PIN untuk akun AlmaPick UNM Anda.\n"
            . "Klik tautan berikut untuk membuat PIN baru (berlaku 30 menit, sekali pakai):\n\n"
            . appBaseUrl() . '#/reset/' . $token
            . "\n\nJika Anda tidak meminta reset PIN, abaikan email ini. PIN Anda tidak berubah.\n\nSalam,\nAlmaPick UNM");
    }
    return ['ok' => true];
});

route('POST', '/auth/reset', null, function (array $c) {
    $token = str($c['body']['token'] ?? null, 100, 'Tautan reset');
    $pin = $c['body']['pin'] ?? null;
    $key = 'r:' . $c['ip'];
    guard($key, 10);
    $invalid = new HttpError(400, 'Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan baru lewat "Lupa PIN?".');
    if (!preg_match('/^[0-9a-f]{64}$/D', $token)) { failAttempt($key); throw $invalid; }
    $r = one('SELECT * FROM password_resets WHERE token_hash = ?', [hash('sha256', $token)]);
    if (!$r || (int) $r['expires_at'] < nowMs()) { failAttempt($key); throw $invalid; }
    $u = one("SELECT * FROM users WHERE id = ? AND role = 'mahasiswa' AND active = 1", [$r['user_id']]);
    if (!$u) { failAttempt($key); throw $invalid; }
    checkPin($pin, $u['nim']); // PIN tidak valid: tautan tetap berlaku agar bisa dicoba lagi
    tx(function () use ($u, $pin) {
        q('UPDATE users SET pin_hash = ?, must_change = 0 WHERE id = ?', [hashSecret((string) $pin), $u['id']]);
        q('DELETE FROM sessions WHERE user_id = ?', [$u['id']]);
        q('DELETE FROM password_resets WHERE user_id = ?', [$u['id']]);
        audit((int) $u['id'], 'reset_pin_email', (string) $u['nim']);
    });
    queueMail($u['email'], (string) $u['name'], 'AlmaPick UNM: PIN Anda telah diubah',
        "Halo {$u['name']},\n\nPIN akun AlmaPick UNM Anda baru saja diubah lewat tautan reset.\n"
        . "Jika ini bukan Anda, segera hubungi admin di loket.\n\nSalam,\nAlmaPick UNM");
    return ['ok' => true];
});

route('POST', '/auth/staff-login', null, function (array $c) {
    $username = mb_strtolower(str($c['body']['username'] ?? null, 40, 'Nama pengguna'));
    $pass = str($c['body']['password'] ?? null, 128, 'Kata sandi');
    $key = 't:' . $c['ip'] . ':' . $username;
    guard($key);
    $u = one("SELECT * FROM users WHERE username = ? AND role IN ('petugas','admin')", [$username]);
    if (!$u || !$u['active'] || !verifySecret($pass, $u['pin_hash'])) {
        failAttempt($key);
        throw new HttpError(401, 'Nama pengguna atau kata sandi salah.');
    }
    clearAttempts($key);
    startSession((int) $u['id']);
    audit((int) $u['id'], 'login', (string) $u['username']);
    return ['ok' => true, 'mustChange' => (bool) $u['must_change']];
});

route('POST', '/auth/logout', null, function (array $c) {
    if ($c['sessionHash']) q('DELETE FROM sessions WHERE token_hash = ?', [$c['sessionHash']]);
    endSessionCookie();
    return ['ok' => true];
});

route('GET', '/me', null, fn(array $c) => ['user' => $c['user'] ? publicUser($c['user']) : null]);

route('POST', '/me/pin', 'login', function (array $c) {
    $u = $c['user'];
    $oldPin = $c['body']['oldPin'] ?? null;
    $newPin = $c['body']['newPin'] ?? null;
    if (!is_string($oldPin) || !verifySecret($oldPin, $u['pin_hash'])) throw bad('PIN/kata sandi lama salah.');
    if ($u['role'] === 'mahasiswa') checkPin($newPin, $u['nim']);
    elseif (!is_string($newPin) || mb_strlen($newPin) < 10 || mb_strlen($newPin) > 128) throw bad('Kata sandi staf minimal 10 karakter.');
    if ($newPin === $oldPin) throw bad('Kata sandi baru harus berbeda.');
    tx(function () use ($u, $newPin, $c) {
        q('UPDATE users SET pin_hash = ?, must_change = 0 WHERE id = ?', [hashSecret($newPin), $u['id']]);
        q('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?', [$u['id'], $c['sessionHash']]);
        audit((int) $u['id'], 'change_pin', (string) ($u['nim'] ?: $u['username']));
    });
    return ['ok' => true];
});

// ---------- MAHASISWA ----------
route('GET', '/student/state', STUDENT, function (array $c) {
    $u = $c['user'];
    $p = one(PICKUP_SQL . ' WHERE p.user_id = ?', [$u['id']]);
    $rs = one('SELECT * FROM roster WHERE nim = ?', [$u['nim']]);
    $verified = $rs['verify_status'] === 'verified';
    $notifs = all('SELECT id, message, created_at, is_read FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30', [$u['id']]);
    $slots = [];
    if ($verified) {
        $slots = array_values(array_filter(slotRows(true), fn($s) => $s['remaining'] > 0 || ($p && (int) $p['slot_id'] === (int) $s['id'])));
    }
    return [
        'profile' => ['name' => $rs['name'], 'nim' => $u['nim'], 'prodi' => $rs['prodi']],
        'verification' => [
            'status' => $rs['verify_status'], 'rejectReason' => $rs['reject_reason'], 'gradNumber' => $rs['grad_number'],
            'docMime' => $rs['doc_file'] ? $rs['doc_mime'] : null, 'submittedAt' => $rs['submitted_at'],
        ],
        'pickup' => pickupView($p),
        'pickedBy' => $p && $p['status'] === 'done' ? $p['staff_name'] : null,
        'slots' => array_map(fn($s) => ['id' => $s['id'], 'date' => $s['date'], 'start' => $s['start'], 'end' => $s['end'], 'remaining' => $s['remaining']], $slots),
        'sizes' => $verified ? array_map(fn($a) => ['size' => $a['size'], 'available' => $a['available']], availability((int) $u['id'])) : [],
        'notifications' => $notifs,
        'today' => todayWita(),
    ];
});

route('POST', '/student/book', STUDENT, function (array $c) {
    $u = $c['user'];
    $slotId = toInt($c['body']['slotId'] ?? null);
    $size = (string) ($c['body']['size'] ?? '');
    if ($slotId === null) throw bad('Pilih jadwal.');
    if (!in_array($size, SIZES, true)) throw bad('Pilih ukuran yang valid.');
    return tx(function () use ($u, $slotId, $size) {
        $vs = one('SELECT verify_status FROM roster WHERE nim = ?', [$u['nim']])['verify_status'] ?? null;
        if ($vs !== 'verified') throw new HttpError(403, 'Data Anda belum diverifikasi petugas, jadwal belum bisa dipilih.');
        $cur = one('SELECT * FROM pickups WHERE user_id = ?', [$u['id']]);
        if ($cur && $cur['status'] === 'done') throw new HttpError(409, 'Anda sudah mengambil almamater.');
        $slot = one('SELECT * FROM slots WHERE id = ? AND open = 1', [$slotId]);
        if (!$slot || $slot['date'] < todayWita()) throw bad('Jadwal tidak tersedia.');
        $booked = (int) one('SELECT COUNT(*) c FROM pickups WHERE slot_id = ? AND user_id != ?', [$slotId, $u['id']])['c'];
        if ($booked >= (int) $slot['quota']) throw new HttpError(409, 'Kuota jadwal ini sudah penuh.');
        $st = one('SELECT qty FROM stock WHERE size = ?', [$size]);
        $reserved = (int) one("SELECT COUNT(*) c FROM pickups WHERE size = ? AND status='booked' AND user_id != ?", [$size, $u['id']])['c'];
        if (!$st || (int) $st['qty'] - $reserved <= 0) throw new HttpError(409, "Stok ukuran $size habis.");
        if ($cur) q('UPDATE pickups SET slot_id = ?, size = ? WHERE id = ?', [$slotId, $size, $cur['id']]);
        else q('INSERT INTO pickups(user_id, slot_id, size, created_at) VALUES (?,?,?,?)', [$u['id'], $slotId, $size, nowIso()]);
        notify((int) $u['id'], "Jadwal dikonfirmasi: {$slot['date']}, {$slot['start']}–{$slot['end']} WITA, ukuran $size. Tunjukkan QR Anda ke petugas.");
        audit((int) $u['id'], $cur ? 'rebook' : 'book', "{$u['nim']} slot $slotId $size");
        return ['ok' => true];
    });
});

// Perbaiki data / unggah ulang berkas (hanya selama belum terverifikasi).
route('POST', '/student/resubmit', STUDENT, function (array $c) {
    $u = $c['user'];
    $id = cleanIdentity($c['body']);
    $doc = !empty($c['body']['docBase64']) ? parseDoc($c['body']['docBase64']) : null;
    $cur = one('SELECT * FROM roster WHERE nim = ?', [$u['nim']]);
    if ($cur['verify_status'] === 'verified') throw new HttpError(409, 'Data Anda sudah terverifikasi dan tidak dapat diubah. Hubungi admin jika ada kesalahan.');
    if (!$doc && !$cur['doc_file']) throw bad('Unggah berkas bukti kelulusan (JPG, PNG, atau PDF).');
    $file = $doc ? writeDoc($doc) : $cur['doc_file'];
    try {
        tx(function () use ($u, $id, $file, $doc, $cur) {
            $fresh = one('SELECT verify_status FROM roster WHERE nim = ?', [$u['nim']]);
            if ($fresh['verify_status'] === 'verified') throw new HttpError(409, 'Data Anda baru saja diverifikasi.');
            q("UPDATE roster SET name=?, prodi=?, grad_number=?, doc_file=?, doc_mime=?, verify_status='pending', reject_reason=NULL, submitted_at=? WHERE nim=?",
                [$id['name'], $id['prodi'], $id['grad'], $file, $doc ? $doc['mime'] : $cur['doc_mime'], nowIso(), $u['nim']]);
            q('UPDATE users SET name = ? WHERE id = ?', [$id['name'], $u['id']]);
            audit((int) $u['id'], 'resubmit', (string) $u['nim']);
        });
    } catch (Throwable $e) {
        if ($doc) deleteDoc($file);
        throw $e;
    }
    if ($doc && $cur['doc_file'] !== $file) deleteDoc($cur['doc_file']);
    notify((int) $u['id'], 'Data Anda telah dikirim ulang dan menunggu verifikasi petugas.');
    return ['ok' => true];
});

// Mahasiswa menghapus pendaftarannya sendiri (mis. salah ketik NIM) lalu mendaftar ulang.
route('POST', '/student/withdraw', STUDENT, function (array $c) {
    $file = removeRegistration((string) $c['user']['nim'], null, 'dihapus mahasiswa sendiri');
    deleteDoc($file);
    endSessionCookie();
    return ['ok' => true];
});

route('GET', '/student/doc', STUDENT, function (array $c) {
    sendDoc(one('SELECT nim, doc_file, doc_mime FROM roster WHERE nim = ?', [$c['user']['nim']]));
});

route('POST', '/student/cancel', STUDENT, function (array $c) {
    $u = $c['user'];
    return tx(function () use ($u) {
        $cur = one('SELECT * FROM pickups WHERE user_id = ?', [$u['id']]);
        if (!$cur) throw bad('Belum ada jadwal.');
        if ($cur['status'] === 'done') throw new HttpError(409, 'Almamater sudah diambil.');
        q('DELETE FROM pickups WHERE id = ?', [$cur['id']]);
        audit((int) $u['id'], 'cancel_booking', (string) $u['nim']);
        return ['ok' => true];
    });
});

// Token QR bertanda tangan; gambar QR dibuat di browser (public/qr.js).
route('GET', '/student/qr', STUDENT, function (array $c) {
    $p = one(PICKUP_SQL . ' WHERE p.user_id = ?', [$c['user']['id']]);
    if (!$p || $p['status'] !== 'booked') throw bad('QR hanya tersedia untuk jadwal yang aktif.');
    $exp = endOfDay($p['date']);
    return ['token' => signQr((int) $p['id'], $exp), 'expiresAt' => isoFromMs($exp), 'date' => $p['date']];
});

route('POST', '/student/notifications/read', STUDENT, function (array $c) {
    q('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [$c['user']['id']]);
    return ['ok' => true];
});

// ---------- STAF (petugas + admin) ----------
route('POST', '/staff/scan', STAFF, function (array $c) {
    $id = verifyQr($c['body']['token'] ?? null);
    $p = one(PICKUP_SQL . ' WHERE p.id = ?', [$id]);
    if (!$p) throw new HttpError(404, 'Data tidak ditemukan.');
    return previewOf($p);
});

route('POST', '/staff/lookup', STAFF, function (array $c) {
    $q = str($c['body']['q'] ?? null, 60, 'Kata kunci');
    $like = likeOf($q);
    return array_map('previewOf', all(PICKUP_SQL . ' WHERE u.nim LIKE ? OR u.name LIKE ? ORDER BY u.name LIMIT 20', [$like, $like]));
});

route('POST', '/staff/handover', STAFF, function (array $c) {
    if (!empty($c['body']['token'])) return handover($c['user'], verifyQr($c['body']['token']), 'qr');
    $id = toInt($c['body']['pickupId'] ?? null);
    if ($id === null) throw bad('Data tidak valid.');
    return handover($c['user'], $id, 'manual');
});

route('GET', '/staff/today', STAFF, function (array $c) {
    $rows = array_map('previewOf', all(PICKUP_SQL . ' WHERE s.date = ? ORDER BY s.start, u.name', [todayWita()]));
    $done = count(array_filter($rows, fn($r) => $r['status'] === 'done'));
    return ['date' => todayWita(), 'items' => $rows, 'done' => $done, 'total' => count($rows)];
});

// --- verifikasi data mahasiswa terhadap berkas yang diunggah ---
route('GET', '/staff/verifications', STAFF, function (array $c) {
    $status = in_array($c['query']['status'] ?? '', ['pending', 'rejected', 'verified'], true) ? $c['query']['status'] : 'pending';
    $like = likeOf($c['query']['q'] ?? '');
    $order = $status === 'pending' ? 'r.submitted_at ASC' : 'COALESCE(r.verified_at, r.submitted_at) DESC';
    $items = all("SELECT r.nim, r.name, r.prodi, r.grad_number, r.verify_status AS status, r.reject_reason, r.submitted_at,
        r.verified_at, r.doc_mime, (r.doc_file IS NOT NULL) AS has_doc, vb.name AS verified_by_name,
        (SELECT COUNT(*) FROM roster x WHERE x.nim != r.nim AND r.grad_number != '' AND UPPER(x.grad_number) = UPPER(r.grad_number)) AS dup_grad
      FROM roster r LEFT JOIN users vb ON vb.id = r.verified_by
      WHERE r.verify_status = ? AND (r.nim LIKE ? OR r.name LIKE ?)
      ORDER BY $order LIMIT 100", [$status, $like, $like]);
    $counts = ['pending' => 0, 'rejected' => 0, 'verified' => 0];
    foreach (all('SELECT verify_status s, COUNT(*) c FROM roster GROUP BY verify_status') as $r) $counts[$r['s']] = (int) $r['c'];
    return ['items' => $items, 'counts' => $counts];
});

route('GET', '/staff/doc/(?P<nim>[^/]+)', STAFF, function (array $c) {
    sendDoc(one('SELECT nim, doc_file, doc_mime FROM roster WHERE nim = ?', [$c['params']['nim']]));
});

route('POST', '/staff/verifications/(?P<nim>[^/]+)/approve', STAFF, function (array $c) {
    $nim = $c['params']['nim'];
    $id = cleanIdentity($c['body']); // petugas boleh menyesuaikan isian agar sama dengan berkas
    $actor = $c['user'];
    $submittedAt = $c['body']['submittedAt'] ?? null;
    return tx(function () use ($nim, $id, $actor, $submittedAt) {
        $r = one('SELECT * FROM roster WHERE nim = ?', [$nim]);
        if (!$r) throw new HttpError(404, 'Pendaftar tidak ditemukan.');
        if ($r['verify_status'] !== 'pending') throw new HttpError(409, 'Pendaftaran ini sudah diproses.');
        if ($r['submitted_at'] !== $submittedAt) throw new HttpError(409, 'Mahasiswa baru saja memperbarui datanya. Muat ulang lalu periksa kembali.');
        if (!$r['doc_file']) throw new HttpError(409, 'Tidak ada berkas bukti. Tolak agar mahasiswa mengunggah ulang.');
        $diff = [];
        if ($r['name'] !== $id['name']) $diff[] = "nama \"{$r['name']}\"->\"{$id['name']}\"";
        if ($r['prodi'] !== $id['prodi']) $diff[] = "prodi \"{$r['prodi']}\"->\"{$id['prodi']}\"";
        if ($r['grad_number'] !== $id['grad']) $diff[] = "no.lulus \"{$r['grad_number']}\"->\"{$id['grad']}\"";
        q("UPDATE roster SET name=?, prodi=?, grad_number=?, verify_status='verified', reject_reason=NULL, verified_by=?, verified_at=? WHERE nim=?",
            [$id['name'], $id['prodi'], $id['grad'], $actor['id'], nowIso(), $nim]);
        $u = one('SELECT id FROM users WHERE nim = ?', [$nim]);
        q('UPDATE users SET name = ? WHERE nim = ?', [$id['name'], $nim]);
        audit((int) $actor['id'], 'verify_approve', $nim . ($diff ? ' | disesuaikan: ' . implode('; ', $diff) : ''));
        if ($u) notify((int) $u['id'], $diff
            ? 'Data Anda terverifikasi (petugas menyesuaikan sebagian isian dengan berkas Anda). Silakan pilih jadwal dan ukuran.'
            : 'Data Anda terverifikasi. Silakan pilih jadwal dan ukuran almamater.',
            'AlmaPick UNM: data Anda sudah diverifikasi', 'Masuk lalu pilih jadwal dan ukuran almamater di sini');
        return ['ok' => true];
    });
});

route('POST', '/staff/verifications/(?P<nim>[^/]+)/reject', STAFF, function (array $c) {
    $nim = $c['params']['nim'];
    $reason = str($c['body']['reason'] ?? null, 200, 'Alasan penolakan');
    if (mb_strlen($reason) < 5) throw bad('Alasan penolakan minimal 5 karakter.');
    $actor = $c['user'];
    $submittedAt = $c['body']['submittedAt'] ?? null;
    return tx(function () use ($nim, $reason, $actor, $submittedAt) {
        $r = one('SELECT * FROM roster WHERE nim = ?', [$nim]);
        if (!$r) throw new HttpError(404, 'Pendaftar tidak ditemukan.');
        if ($r['verify_status'] !== 'pending') throw new HttpError(409, 'Pendaftaran ini sudah diproses.');
        if ($r['submitted_at'] !== $submittedAt) throw new HttpError(409, 'Mahasiswa baru saja memperbarui datanya. Muat ulang lalu periksa kembali.');
        q("UPDATE roster SET verify_status='rejected', reject_reason=?, verified_by=?, verified_at=? WHERE nim=?", [$reason, $actor['id'], nowIso(), $nim]);
        $u = one('SELECT id FROM users WHERE nim = ?', [$nim]);
        audit((int) $actor['id'], 'verify_reject', "$nim: $reason");
        if ($u) notify((int) $u['id'], "Data Anda ditolak: $reason. Perbaiki data atau unggah ulang berkas di dasbor.",
            'AlmaPick UNM: data Anda perlu diperbaiki', 'Masuk untuk memperbaiki data atau mengunggah ulang berkas di sini');
        return ['ok' => true];
    });
});

// ---------- ADMIN ----------
route('GET', '/admin/stock', ADMIN, function (array $c) {
    return [
        'items' => availability(),
        'log' => all('SELECT l.*, u.name AS actor FROM stock_log l LEFT JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT 100'),
    ];
});

route('POST', '/admin/stock', ADMIN, function (array $c) {
    $size = (string) ($c['body']['size'] ?? '');
    if (!in_array($size, SIZES, true)) throw bad('Ukuran tidak valid.');
    $mode = ($c['body']['mode'] ?? '') === 'set' ? 'set' : 'add';
    $value = toInt($c['body']['value'] ?? null);
    if ($value === null || abs($value) > 100000) throw bad('Jumlah harus bilangan bulat.');
    $reason = str($c['body']['reason'] ?? null, 200, 'Alasan');
    if (mb_strlen($reason) < 3) throw bad('Alasan terlalu pendek.');
    $actor = $c['user'];
    return tx(function () use ($size, $mode, $value, $reason, $actor) {
        $cur = (int) one('SELECT qty FROM stock WHERE size = ?', [$size])['qty'];
        $next = $mode === 'set' ? $value : $cur + $value;
        if ($next < 0) throw bad('Stok tidak boleh negatif.');
        q('UPDATE stock SET qty = ? WHERE size = ?', [$next, $size]);
        q('INSERT INTO stock_log(size, delta, qty_after, reason, user_id, created_at) VALUES (?,?,?,?,?,?)',
            [$size, $next - $cur, $next, $reason, $actor['id'], nowIso()]);
        audit((int) $actor['id'], 'stock', "$size: $cur -> $next ($reason)");
        return ['ok' => true, 'qty' => $next];
    });
});

route('GET', '/admin/slots', ADMIN, fn(array $c) => ['items' => slotRows(false)]);

route('POST', '/admin/slots', ADMIN, function (array $c) {
    $date = $c['body']['date'] ?? '';
    $start = $c['body']['start'] ?? '';
    $end = $c['body']['end'] ?? '';
    $quota = toInt($c['body']['quota'] ?? null);
    if (!is_string($date) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $date) || $date < todayWita()) throw bad('Tanggal tidak valid atau sudah lewat.');
    if (!is_string($start) || !is_string($end) || !preg_match('/^\d{2}:\d{2}$/D', $start) || !preg_match('/^\d{2}:\d{2}$/D', $end) || $start >= $end) {
        throw bad('Jam mulai harus sebelum jam selesai.');
    }
    if ($quota === null || $quota < 1 || $quota > 5000) throw bad('Kuota harus 1–5000.');
    $actor = $c['user'];
    return tx(function () use ($date, $start, $end, $quota, $actor) {
        q('INSERT INTO slots(date, start, "end", quota, open) VALUES (?,?,?,?,1)', [$date, $start, $end, $quota]);
        $slotId = lastId();
        $msg = "Jadwal pengambilan almamater dibuka: {$date}, {$start}–{$end} WITA. Pilih jadwal Anda sekarang.";
        $n = q("INSERT INTO notifications(user_id, message, created_at)
          SELECT id, ?, ? FROM users WHERE role='mahasiswa' AND active=1 AND id NOT IN (SELECT user_id FROM pickups WHERE status='done')",
            [$msg, nowIso()])->rowCount();
        audit((int) $actor['id'], 'slot_create', "$date $start-$end kuota $quota, notifikasi $n");
        return ['ok' => true, 'id' => $slotId, 'notified' => $n];
    });
});

route('POST', '/admin/slots/(?P<id>\d+)/toggle', ADMIN, function (array $c) {
    $id = (int) $c['params']['id'];
    $s = one('SELECT * FROM slots WHERE id = ?', [$id]);
    if (!$s) throw new HttpError(404, 'Jadwal tidak ditemukan.');
    q('UPDATE slots SET open = ? WHERE id = ?', [$s['open'] ? 0 : 1, $id]);
    audit((int) $c['user']['id'], 'slot_toggle', "$id -> " . ($s['open'] ? 'tutup' : 'buka'));
    return ['ok' => true, 'open' => !$s['open']];
});

route('DELETE', '/admin/slots/(?P<id>\d+)', ADMIN, function (array $c) {
    $id = (int) $c['params']['id'];
    if ((int) one('SELECT COUNT(*) c FROM pickups WHERE slot_id = ?', [$id])['c'] > 0) {
        throw new HttpError(409, 'Jadwal sudah punya pendaftar. Tutup saja, jangan hapus.');
    }
    q('DELETE FROM slots WHERE id = ?', [$id]);
    audit((int) $c['user']['id'], 'slot_delete', (string) $id);
    return ['ok' => true];
});

route('GET', '/admin/roster', ADMIN, function (array $c) {
    $like = likeOf($c['query']['q'] ?? '');
    $items = all('SELECT r.nim, r.name, r.prodi, r.registered, r.verify_status, p.status, p.size FROM roster r
       LEFT JOIN users u ON u.nim = r.nim LEFT JOIN pickups p ON p.user_id = u.id
       WHERE r.nim LIKE ? OR r.name LIKE ? ORDER BY r.name LIMIT 50', [$like, $like]);
    return ['items' => $items, 'total' => (int) one('SELECT COUNT(*) c FROM roster')['c']];
});

// Hapus mahasiswa (admin): termasuk yang sudah terverifikasi / sudah mengambil. Jadwal dan reservasi ikut terhapus.
route('POST', '/admin/students/(?P<nim>[^/]+)/remove', ADMIN, function (array $c) {
    $reason = str($c['body']['reason'] ?? null, 200, 'Alasan');
    if (mb_strlen($reason) < 5) throw bad('Alasan minimal 5 karakter.');
    deleteDoc(removeRegistration($c['params']['nim'], (int) $c['user']['id'], "dihapus admin: $reason", true));
    return ['ok' => true];
});

route('POST', '/admin/students/(?P<nim>[^/]+)/reset-pin', ADMIN, function (array $c) {
    $u = one("SELECT * FROM users WHERE nim = ? AND role='mahasiswa'", [$c['params']['nim']]);
    if (!$u) throw new HttpError(404, 'Mahasiswa belum mendaftar akun.');
    $temp = randomPin(8);
    $actor = $c['user'];
    tx(function () use ($u, $temp, $actor) {
        q('UPDATE users SET pin_hash = ?, must_change = 1 WHERE id = ?', [hashSecret($temp), $u['id']]);
        q('DELETE FROM sessions WHERE user_id = ?', [$u['id']]);
        audit((int) $actor['id'], 'reset_pin', (string) $u['nim']);
    });
    return ['ok' => true, 'tempPin' => $temp];
});

route('GET', '/admin/export\.csv', ADMIN, function (array $c) {
    $rows = all(PICKUP_SQL . ' ORDER BY s.date, s.start, u.name');
    $head = ['NIM', 'Nama', 'Prodi', 'Ukuran', 'Tanggal Jadwal', 'Mulai', 'Selesai', 'Status', 'Waktu Pengambilan', 'Petugas', 'Metode'];
    $lines = [implode(',', array_map('csvCell', $head))];
    foreach ($rows as $r) {
        $lines[] = implode(',', array_map('csvCell', [
            $r['nim'], $r['name'], $r['prodi'], $r['size'], $r['date'], $r['start'], $r['end'],
            $r['status'] === 'done' ? 'Sudah diambil' : 'Terjadwal', $r['done_at'], $r['staff_name'], $r['method'],
        ]));
    }
    audit((int) $c['user']['id'], 'export', count($rows) . ' baris');
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="rekap-almamater-' . todayWita() . '.csv"');
    echo "\xEF\xBB\xBF" . implode("\r\n", $lines);
    exit;
});

route('POST', '/admin/pickups/(?P<id>\d+)/undo', ADMIN, function (array $c) {
    $reason = str($c['body']['reason'] ?? null, 200, 'Alasan koreksi');
    if (mb_strlen($reason) < 5) throw bad('Alasan koreksi minimal 5 karakter.');
    $pid = (int) $c['params']['id'];
    $actor = $c['user'];
    return tx(function () use ($pid, $reason, $actor) {
        $p = one(PICKUP_SQL . ' WHERE p.id = ?', [$pid]);
        if (!$p) throw new HttpError(404, 'Data tidak ditemukan.');
        if ($p['status'] !== 'done') throw new HttpError(409, 'Data ini belum berstatus selesai.');
        q("UPDATE pickups SET status='booked', done_at=NULL, done_by=NULL, method=NULL WHERE id=?", [$p['id']]);
        q('UPDATE stock SET qty = qty + 1 WHERE size = ?', [$p['size']]);
        $after = (int) one('SELECT qty FROM stock WHERE size = ?', [$p['size']])['qty'];
        q('INSERT INTO stock_log(size, delta, qty_after, reason, user_id, created_at) VALUES (?,?,?,?,?,?)',
            [$p['size'], 1, $after, 'Koreksi ' . $p['nim'] . ': ' . $reason, $actor['id'], nowIso()]);
        audit((int) $actor['id'], 'undo_handover', $p['nim'] . ' ' . $p['size'] . ': ' . $reason);
        notify((int) $p['user_id'], 'Status pengambilan Anda dikoreksi oleh admin menjadi "terjadwal". Hubungi petugas jika ada pertanyaan.');
        return ['ok' => true];
    });
});

route('POST', '/admin/pickups/(?P<id>\d+)/cancel', ADMIN, function (array $c) {
    $reason = str($c['body']['reason'] ?? null, 200, 'Alasan');
    $pid = (int) $c['params']['id'];
    $actor = $c['user'];
    return tx(function () use ($pid, $reason, $actor) {
        $p = one(PICKUP_SQL . ' WHERE p.id = ?', [$pid]);
        if (!$p) throw new HttpError(404, 'Data tidak ditemukan.');
        if ($p['status'] === 'done') throw new HttpError(409, 'Sudah diambil. Gunakan koreksi.');
        q('DELETE FROM pickups WHERE id = ?', [$p['id']]);
        audit((int) $actor['id'], 'cancel_booking_admin', $p['nim'] . ': ' . $reason);
        notify((int) $p['user_id'], 'Jadwal pengambilan Anda dibatalkan oleh admin. Silakan pilih jadwal baru.');
        return ['ok' => true];
    });
});

route('GET', '/admin/audit', ADMIN, function (array $c) {
    return ['items' => all('SELECT a.*, u.name AS actor FROM audit a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.id DESC LIMIT 150')];
});

route('GET', '/admin/staff', ADMIN, function (array $c) {
    return ['items' => all("SELECT id, role, username, name, active, created_at FROM users WHERE role IN ('petugas','admin') ORDER BY role, name")];
});

route('POST', '/admin/staff', ADMIN, function (array $c) {
    $username = mb_strtolower(str($c['body']['username'] ?? null, 30, 'Nama pengguna'));
    if (!preg_match('/^[a-z0-9._-]{3,30}$/D', $username)) throw bad('Nama pengguna: huruf kecil/angka/._- (3–30).');
    $name = str($c['body']['name'] ?? null, 80, 'Nama');
    $role = ($c['body']['role'] ?? '') === 'admin' ? 'admin' : 'petugas';
    if (one('SELECT 1 FROM users WHERE username = ?', [$username])) throw new HttpError(409, 'Nama pengguna sudah dipakai.');
    $temp = randomPassword(12);
    q('INSERT INTO users(role, username, name, pin_hash, must_change, created_at) VALUES (?,?,?,?,1,?)', [$role, $username, $name, hashSecret($temp), nowIso()]);
    audit((int) $c['user']['id'], 'staff_create', "$username ($role)");
    return ['ok' => true, 'tempPassword' => $temp];
});

route('POST', '/admin/staff/(?P<id>\d+)/reset', ADMIN, function (array $c) {
    $id = (int) $c['params']['id'];
    $u = one("SELECT * FROM users WHERE id = ? AND role IN ('petugas','admin')", [$id]);
    if (!$u) throw new HttpError(404, 'Akun tidak ditemukan.');
    $temp = randomPassword(12);
    q('UPDATE users SET pin_hash = ?, must_change = 1 WHERE id = ?', [hashSecret($temp), $id]);
    q('DELETE FROM sessions WHERE user_id = ?', [$id]);
    audit((int) $c['user']['id'], 'staff_reset', (string) $u['username']);
    return ['ok' => true, 'tempPassword' => $temp];
});

route('POST', '/admin/staff/(?P<id>\d+)/toggle', ADMIN, function (array $c) {
    $id = (int) $c['params']['id'];
    if ($id === (int) $c['user']['id']) throw bad('Tidak dapat menonaktifkan akun sendiri.');
    $u = one("SELECT * FROM users WHERE id = ? AND role IN ('petugas','admin')", [$id]);
    if (!$u) throw new HttpError(404, 'Akun tidak ditemukan.');
    q('UPDATE users SET active = ? WHERE id = ?', [$u['active'] ? 0 : 1, $id]);
    if ($u['active']) q('DELETE FROM sessions WHERE user_id = ?', [$id]);
    audit((int) $c['user']['id'], 'staff_toggle', $u['username'] . ' -> ' . ($u['active'] ? 'nonaktif' : 'aktif'));
    return ['ok' => true];
});
