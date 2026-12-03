<?php
declare(strict_types=1);

// AlmaPick UNM — bootstrap: konfigurasi, database SQLite (PDO), dan helper bersama.
// Membutuhkan PHP 8.1+ dengan ekstensi pdo_sqlite, mbstring, dan json.

const TZ = 'Asia/Makassar';
const SESSION_MS = 12 * 60 * 60 * 1000;
const MAX_DOC = 2 * 1024 * 1024;
const SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'XXXL'];

mb_internal_encoding('UTF-8');

define('DATA_DIR', rtrim(getenv('DATA_DIR') ?: dirname(__DIR__) . '/data', '/'));
define('UPLOAD_DIR', DATA_DIR . '/uploads');
if (!is_dir(DATA_DIR)) mkdir(DATA_DIR, 0700, true);
if (!is_dir(UPLOAD_DIR)) mkdir(UPLOAD_DIR, 0700, true);
require_once __DIR__ . '/mail.php';

class HttpError extends Exception
{
    public int $status;
    public ?string $errCode;

    public function __construct(int $status, string $message, ?string $errCode = null)
    {
        parent::__construct($message);
        $this->status = $status;
        $this->errCode = $errCode;
    }
}

function bad(string $m): HttpError
{
    return new HttpError(400, $m);
}

// ---------- waktu ----------
function tzWita(): DateTimeZone
{
    static $z = null;
    return $z ??= new DateTimeZone(TZ);
}
function todayWita(): string
{
    return (new DateTimeImmutable('now', tzWita()))->format('Y-m-d');
}
function nowMs(): int
{
    return (int) floor(microtime(true) * 1000);
}
function isoFromMs(int $ms): string
{
    return (new DateTimeImmutable('@' . intdiv($ms, 1000), new DateTimeZone('UTC')))
        ->format('Y-m-d\TH:i:s') . '.' . str_pad((string) ($ms % 1000), 3, '0', STR_PAD_LEFT) . 'Z';
}
function nowIso(): string
{
    return isoFromMs(nowMs());
}
function endOfDay(string $d): int
{
    return (new DateTimeImmutable($d . ' 23:59:59', tzWita()))->getTimestamp() * 1000;
}

// ---------- database ----------
function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $pdo = new PDO('sqlite:' . DATA_DIR . '/almamater.db', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $pdo->exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
    // Skema dibuat sekali saja (ditandai user_version) agar tiap permintaan tidak menulis ke database.
    $ver = (int) $pdo->query('PRAGMA user_version')->fetchColumn();
    if ($ver < 1) {
        $pdo->exec('PRAGMA journal_mode = DELETE;'); // DELETE (bukan WAL) agar aman di hosting dengan penyimpanan jaringan
        initSchema($pdo);
        $pdo->exec('PRAGMA user_version = 1;');
        $ver = 1;
    }
    // Versi 2: kolom email untuk akun mahasiswa (masuk memakai NIM atau email).
    if ($ver < 2) {
        $cols = array_column($pdo->query('PRAGMA table_info(users)')->fetchAll(), 'name');
        if (!in_array('email', $cols, true)) $pdo->exec('ALTER TABLE users ADD COLUMN email TEXT');
        $pdo->exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email IS NOT NULL');
        $pdo->exec('PRAGMA user_version = 2;');
        $ver = 2;
    }
    // Versi 3: token reset PIN lewat email.
    if ($ver < 3) {
        $pdo->exec('CREATE TABLE IF NOT EXISTS password_resets (
          token_hash TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at INTEGER NOT NULL
        )');
        $pdo->exec('PRAGMA user_version = 3;');
        $ver = 3;
    }
    // Versi 4: kode verifikasi email untuk pendaftaran.
    if ($ver < 4) {
        $pdo->exec('CREATE TABLE IF NOT EXISTS email_verifications (
          email TEXT PRIMARY KEY,
          code_hash TEXT NOT NULL,
          expires_at INTEGER NOT NULL,
          tries INTEGER NOT NULL DEFAULT 0,
          sent_at INTEGER NOT NULL
        )');
        $pdo->exec('PRAGMA user_version = 4;');
    }
    return $pdo;
}

function initSchema(PDO $pdo): void
{
    $pdo->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS roster (
  nim TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  prodi TEXT NOT NULL DEFAULT '',
  grad_hash TEXT NOT NULL DEFAULT '',
  registered INTEGER NOT NULL DEFAULT 0,
  grad_number TEXT NOT NULL DEFAULT '',
  verify_status TEXT NOT NULL DEFAULT 'pending' CHECK (verify_status IN ('pending','verified','rejected')),
  doc_file TEXT,
  doc_mime TEXT,
  reject_reason TEXT,
  submitted_at TEXT,
  verified_by INTEGER REFERENCES users(id),
  verified_at TEXT
);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL CHECK (role IN ('mahasiswa','petugas','admin')),
  nim TEXT UNIQUE REFERENCES roster(nim),
  username TEXT UNIQUE,
  name TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  must_change INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS stock (
  size TEXT PRIMARY KEY,
  qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0)
);
CREATE TABLE IF NOT EXISTS stock_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  size TEXT NOT NULL,
  delta INTEGER NOT NULL,
  qty_after INTEGER NOT NULL,
  reason TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  start TEXT NOT NULL,
  "end" TEXT NOT NULL,
  quota INTEGER NOT NULL CHECK (quota > 0),
  open INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS pickups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  slot_id INTEGER NOT NULL REFERENCES slots(id),
  size TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','done')),
  created_at TEXT NOT NULL,
  done_at TEXT,
  done_by INTEGER REFERENCES users(id),
  method TEXT
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER REFERENCES users(id),
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attempts (
  k TEXT PRIMARY KEY,
  cnt INTEGER NOT NULL,
  first_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pickups_slot ON pickups(slot_id, status);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, is_read);
SQL);
    $ins = $pdo->prepare('INSERT OR IGNORE INTO stock(size, qty) VALUES (?, 0)');
    foreach (SIZES as $s) $ins->execute([$s]);
}

/** Jalankan query, kembalikan statement. */
function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}
/** Satu baris (atau null). */
function one(string $sql, array $params = []): ?array
{
    $r = q($sql, $params)->fetch();
    return $r === false ? null : $r;
}
function all(string $sql, array $params = []): array
{
    return q($sql, $params)->fetchAll();
}
function lastId(): int
{
    return (int) db()->lastInsertId();
}

/** Transaksi BEGIN IMMEDIATE (mencegah dua penulis bersamaan membuat stok/kuota salah). */
function tx(callable $fn)
{
    $pdo = db();
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        $r = $fn();
        $pdo->exec('COMMIT');
        return $r;
    } catch (Throwable $e) {
        try { $pdo->exec('ROLLBACK'); } catch (Throwable $_) { /* abaikan */ }
        throw $e;
    }
}

// ---------- kriptografi ----------
// Pra-hash SHA-256 agar panjang kata sandi tidak terpotong (bcrypt membatasi 72 byte).
function preHash(string $s): string
{
    return base64_encode(hash('sha256', $s, true));
}
function hashSecret(string $secret): string
{
    return password_hash(preHash($secret), PASSWORD_DEFAULT);
}
function verifySecret($secret, $stored): bool
{
    if (!is_string($secret)) return false;
    return password_verify(preHash($secret), (string) $stored);
}
function secretKey(): string
{
    $env = getenv('APP_SECRET');
    if ($env) return $env;
    $f = DATA_DIR . '/app.secret';
    if (!file_exists($f)) {
        file_put_contents($f, bin2hex(random_bytes(32)), LOCK_EX);
        @chmod($f, 0600);
    }
    return trim((string) file_get_contents($f));
}
function randomPassword(int $len = 10): string
{
    $a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    $s = '';
    for ($i = 0; $i < $len; $i++) $s .= $a[random_int(0, strlen($a) - 1)];
    return $s;
}
function randomPin(int $len = 8): string
{
    $s = '';
    for ($i = 0; $i < $len; $i++) $s .= (string) random_int(0, 9);
    return $s;
}
function b64u(string $bin): string
{
    return rtrim(strtr(base64_encode($bin), '+/', '-_'), '=');
}
function b64uDecode(string $s): string|false
{
    return base64_decode(strtr($s, '-_', '+/'), true);
}

// ---------- audit & notifikasi ----------
function audit(?int $actorId, string $action, string $detail = ''): void
{
    q('INSERT INTO audit(actor_id, action, detail, created_at) VALUES (?,?,?,?)',
        [$actorId, $action, mb_substr($detail, 0, 500), nowIso()]);
}
function notify(int $userId, string $message, ?string $subject = null, ?string $next = null): void
{
    q('INSERT INTO notifications(user_id, message, created_at) VALUES (?,?,?)', [$userId, $message, nowIso()]);
    // Salinan ke email mahasiswa (jika ada). Dikirim setelah respons selesai, lihat flushMailQueue().
    $u = one("SELECT name, email FROM users WHERE id = ? AND role = 'mahasiswa'", [$userId]);
    if ($u && !empty($u['email'])) {
        $link = $next ?? 'Buka dasbor Anda';
        queueMail($u['email'], (string) $u['name'], $subject ?? 'AlmaPick UNM: pemberitahuan pengambilan almamater',
            "Halo {$u['name']},\n\n$message\n\n$link: " . appBaseUrl() . "#/akun\n\nSalam,\nAlmaPick UNM\n(Email otomatis, mohon tidak membalas.)");
    }
}

/** Admin pertama dibuat dengan kata sandi acak (dikembalikan sekali). Dipanggil dari scripts/setup.php. */
function ensureAdmin(): ?string
{
    if (one("SELECT 1 FROM users WHERE role='admin' LIMIT 1")) return null;
    $pass = getenv('ADMIN_PASSWORD') ?: randomPassword(14);
    q("INSERT INTO users(role, username, name, pin_hash, must_change, created_at) VALUES ('admin','admin','Administrator',?,1,?)",
        [hashSecret($pass), nowIso()]);
    return $pass;
}

// ---------- validasi ----------
function str($v, int $max, string $name): string
{
    if (!is_string($v)) throw bad("$name wajib diisi.");
    $s = preg_replace('/^\s+|\s+$/u', '', $v) ?? '';
    if ($s === '') throw bad("$name wajib diisi.");
    if (mb_strlen($s) > $max) throw bad("$name terlalu panjang.");
    return $s;
}
/** Bilangan bulat dari nilai JSON, atau null jika bukan bilangan bulat. */
function toInt($v): ?int
{
    if (is_int($v)) return $v;
    if (is_float($v) && floor($v) === $v && abs($v) < 9e15) return (int) $v;
    if (is_string($v) && preg_match('/^-?\d{1,15}$/D', trim($v))) return (int) trim($v);
    return null;
}
function validNim(string $v): bool
{
    return (bool) preg_match('/^[0-9A-Za-z]{5,20}$/D', $v);
}
/** Email dinormalkan ke huruf kecil dan divalidasi formatnya. */
function cleanEmail($v): string
{
    $e = mb_strtolower(str($v, 120, 'Email'));
    if (!filter_var($e, FILTER_VALIDATE_EMAIL)) throw bad('Format email tidak valid.');
    return $e;
}
function checkPin($pin, ?string $nim = null): void
{
    if (!is_string($pin) || mb_strlen($pin) < 6 || mb_strlen($pin) > 32) throw bad('PIN harus 6–32 karakter.');
    if (preg_match('/^(.)\1+$/suD', $pin)) throw bad('PIN terlalu mudah ditebak.');
    if (str_contains('01234567890123456789', $pin) || str_contains('98765432109876543210', $pin)) throw bad('PIN terlalu mudah ditebak.');
    if ($nim && $pin === $nim) throw bad('PIN tidak boleh sama dengan NIM.');
}
/** Data identitas yang diisi sendiri oleh mahasiswa (dan dikoreksi petugas sesuai berkas). */
function cleanIdentity(array $b): array
{
    $name = preg_replace('/\s+/u', ' ', str($b['name'] ?? null, 120, 'Nama lengkap'));
    if (mb_strlen($name) < 3 || !preg_match('/^[\p{L}\p{M}.,\'’\-\s]+$/uD', $name)) {
        throw bad('Nama hanya boleh berisi huruf, spasi, titik, koma, apostrof, dan tanda hubung (min. 3 karakter).');
    }
    $prodi = preg_replace('/\s+/u', ' ', str($b['prodi'] ?? null, 120, 'Program studi'));
    if (mb_strlen($prodi) < 2 || preg_match('/[<>]/', $prodi)) throw bad('Program studi tidak valid.');
    $grad = preg_replace('/\s+/u', ' ', str($b['gradNumber'] ?? null, 40, 'Nomor kelulusan'));
    if (mb_strlen($grad) < 3 || !preg_match('/^[A-Za-z0-9\/.\- ]+$/D', $grad)) {
        throw bad('Nomor kelulusan hanya boleh huruf, angka, spasi, garis miring, titik, atau tanda hubung (min. 3 karakter).');
    }
    return ['name' => $name, 'prodi' => $prodi, 'grad' => $grad];
}

// ---------- berkas bukti kelulusan ----------
const DOC_TYPES = [
    ['mime' => 'image/jpeg', 'ext' => 'jpg', 'magic' => [0xff, 0xd8, 0xff]],
    ['mime' => 'image/png', 'ext' => 'png', 'magic' => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
    ['mime' => 'application/pdf', 'ext' => 'pdf', 'magic' => [0x25, 0x50, 0x44, 0x46, 0x2d]],
];
/** JPG/PNG/PDF maks 2 MB; jenis dicek dari isi berkas, bukan dari klaim klien. */
function parseDoc($b64): array
{
    if (!is_string($b64) || $b64 === '') throw bad('Unggah berkas bukti kelulusan (JPG, PNG, atau PDF).');
    if (strlen($b64) > (int) ceil(MAX_DOC * 4 / 3) + 16 || !preg_match('/^[A-Za-z0-9+\/=\s]+$/D', $b64)) {
        throw bad('Berkas tidak valid atau lebih dari 2 MB.');
    }
    $buf = base64_decode($b64, true);
    if ($buf === false || strlen($buf) < 200 || strlen($buf) > MAX_DOC) throw bad('Berkas tidak valid atau lebih dari 2 MB.');
    foreach (DOC_TYPES as $t) {
        $ok = true;
        foreach ($t['magic'] as $i => $byte) {
            if (ord($buf[$i]) !== $byte) { $ok = false; break; }
        }
        if ($ok) return ['buf' => $buf, 'mime' => $t['mime'], 'ext' => $t['ext']];
    }
    throw bad('Format berkas harus JPG, PNG, atau PDF.');
}
function writeDoc(array $doc): string
{
    $file = bin2hex(random_bytes(16)) . '.' . $doc['ext'];
    $path = UPLOAD_DIR . '/' . $file;
    if (file_put_contents($path, $doc['buf']) === false) throw new RuntimeException('Gagal menyimpan berkas.');
    @chmod($path, 0600);
    return $file;
}
function validDocName(?string $file): bool
{
    return $file !== null && (bool) preg_match('/^[a-f0-9]{32}\.(jpg|png|pdf)$/D', $file);
}
function deleteDoc(?string $file): void
{
    if (validDocName($file)) @unlink(UPLOAD_DIR . '/' . $file);
}
function sendDoc(?array $row): never
{
    if (!$row || !validDocName($row['doc_file'] ?? null) || !is_file(UPLOAD_DIR . '/' . $row['doc_file'])) {
        throw new HttpError(404, 'Berkas tidak ditemukan.');
    }
    $ext = explode('.', $row['doc_file'])[1];
    $nim = preg_replace('/[^A-Za-z0-9]/', '', (string) $row['nim']);
    header('Content-Type: ' . $row['doc_mime']);
    header('Content-Disposition: inline; filename="bukti-kelulusan-' . $nim . '.' . $ext . '"');
    header('Cache-Control: no-store');
    header('Content-Length: ' . filesize(UPLOAD_DIR . '/' . $row['doc_file']));
    readfile(UPLOAD_DIR . '/' . $row['doc_file']);
    exit;
}
/** Hapus pendaftaran yang belum terverifikasi (salah NIM, atau NIM dipakai orang lain). Mengembalikan nama berkas. */
function removeRegistration(string $nim, ?int $actorId, string $why, bool $force = false): ?string
{
    return tx(function () use ($nim, $actorId, $why, $force) {
        $r = one('SELECT * FROM roster WHERE nim = ?', [$nim]);
        if (!$r) throw new HttpError(404, 'Pendaftaran tidak ditemukan.');
        if (!$force && $r['verify_status'] === 'verified') throw new HttpError(409, 'Data yang sudah terverifikasi tidak dapat dihapus.');
        $u = one('SELECT id FROM users WHERE nim = ?', [$nim]);
        if ($u) {
            q('UPDATE audit SET actor_id = NULL WHERE actor_id = ?', [$u['id']]);
            q('DELETE FROM pickups WHERE user_id = ?', [$u['id']]);
            q('DELETE FROM users WHERE id = ?', [$u['id']]);
        }
        q('DELETE FROM roster WHERE nim = ?', [$nim]);
        audit($actorId, 'registration_removed', "$nim: $why" . ($r['verify_status'] === 'verified' ? ' [terverifikasi]' : ''));
        return $r['doc_file'];
    });
}

// ---------- pembatasan percobaan (disimpan di SQLite karena PHP tidak berbagi memori antar-permintaan) ----------
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
function guard(string $key, int $max = 8): void
{
    $a = one('SELECT cnt, first_ms FROM attempts WHERE k = ?', [$key]);
    if (!$a) return;
    if (nowMs() - $a['first_ms'] >= ATTEMPT_WINDOW_MS) {
        q('DELETE FROM attempts WHERE k = ?', [$key]);
        return;
    }
    if ($a['cnt'] >= $max) throw new HttpError(429, 'Terlalu banyak percobaan. Coba lagi dalam 10 menit.');
}
function failAttempt(string $key): void
{
    q('DELETE FROM attempts WHERE first_ms < ?', [nowMs() - ATTEMPT_WINDOW_MS]);
    q('INSERT INTO attempts(k, cnt, first_ms) VALUES (?,1,?) ON CONFLICT(k) DO UPDATE SET cnt = cnt + 1', [$key, nowMs()]);
}
function clearAttempts(string $key): void
{
    q('DELETE FROM attempts WHERE k = ?', [$key]);
}
function clientIp(): string
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    if (getenv('TRUST_PROXY') && !empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $parts = array_map('trim', explode(',', $_SERVER['HTTP_X_FORWARDED_FOR']));
        $cand = end($parts); // entri terakhir ditambahkan oleh proxy tepercaya
        if (filter_var($cand, FILTER_VALIDATE_IP)) $ip = $cand;
    }
    return $ip;
}

// ---------- QR bertanda tangan (HMAC) + masa berlaku ----------
function signQr(int $pickupId, int $exp): string
{
    $payload = $pickupId . '.' . $exp;
    $sig = b64u(hash_hmac('sha256', 'qr|' . $payload, secretKey(), true));
    return b64u($payload) . '.' . $sig;
}
function verifyQr($token): int
{
    $parts = explode('.', (string) $token);
    if (count($parts) !== 2 || $parts[0] === '' || $parts[1] === '') throw bad('QR tidak valid.');
    [$p, $sig] = $parts;
    $payload = b64uDecode($p);
    if ($payload === false) throw bad('QR tidak valid.');
    $expect = b64u(hash_hmac('sha256', 'qr|' . $payload, secretKey(), true));
    if (!hash_equals($expect, $sig)) throw bad('QR tidak valid atau telah dimanipulasi.');
    $pp = explode('.', $payload);
    if (count($pp) !== 2 || !ctype_digit($pp[0]) || !ctype_digit($pp[1])) throw bad('QR tidak valid.');
    if (nowMs() > (int) $pp[1]) throw new HttpError(410, 'QR sudah kedaluwarsa. Minta mahasiswa membuka QR terbaru.');
    return (int) $pp[0];
}

// ---------- sesi ----------
function cookieSecure(): bool
{
    return getenv('COOKIE_SECURE') === '1'
        || getenv('APP_ENV') === 'production'
        || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
}
function setSidCookie(string $value, int $expires): void
{
    setcookie('sid', $value, [
        'expires' => $expires, 'path' => '/', 'secure' => cookieSecure(),
        'httponly' => true, 'samesite' => 'Strict',
    ]);
}
function startSession(int $userId): void
{
    $token = bin2hex(random_bytes(32));
    q('DELETE FROM sessions WHERE expires_at < ?', [nowMs()]);
    q('INSERT INTO sessions(token_hash, user_id, expires_at) VALUES (?,?,?)',
        [hash('sha256', $token), $userId, nowMs() + SESSION_MS]);
    setSidCookie($token, time() + intdiv(SESSION_MS, 1000));
}
function endSessionCookie(): void
{
    setSidCookie('', time() - 3600);
}
function sendSecurityHeaders(): void
{
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
    header('Permissions-Policy: camera=(self), microphone=(), geolocation=()');
    header("Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        . "font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
}
