<?php
// Pemeriksaan hosting sekali pakai. HAPUS file ini setelah selesai.
if (($_GET['token'] ?? '') !== 'daab7394b0965591edf9') { http_response_code(404); exit; }
ini_set('display_errors', '1'); error_reporting(E_ALL);
header('Content-Type: text/plain; charset=utf-8');
function row($k, $v) { echo str_pad($k, 26) . ': ' . (is_bool($v) ? ($v ? 'YA' : 'TIDAK') : $v) . "\n"; }
echo "=== LINGKUNGAN ===\n";
row('Versi PHP', PHP_VERSION); row('SAPI', PHP_SAPI);
foreach (['pdo', 'pdo_sqlite', 'sqlite3', 'mbstring', 'json', 'openssl'] as $e) row("ekstensi $e", extension_loaded($e));
row('port 587 (SMTP Gmail)', (function () { $f = @fsockopen('smtp.gmail.com', 587, $en, $es, 6); if ($f) { fclose($f); return 'terbuka'; } return "TERTUTUP ($es)"; })());
echo "\n=== FOLDER ===\n";
$d = __DIR__ . '/data'; row('data/ ada', is_dir($d)); row('data/ bisa ditulis', is_writable($d)); row('app/mail.config.php ada', is_file(__DIR__ . '/app/mail.config.php'));
echo "\n=== DATABASE ===\n";
try {
    require __DIR__ . '/app/bootstrap.php';
    db(); row('database terbuka', true);
    row('journal_mode', (string) one('PRAGMA journal_mode')['journal_mode']);
    row('versi skema', (string) one('PRAGMA user_version')['user_version']);
    row('akun admin ada', (bool) one("SELECT 1 FROM users WHERE role='admin' LIMIT 1"));
} catch (Throwable $e) { echo "\n!!! ERROR: " . get_class($e) . ': ' . $e->getMessage() . "\n"; }
echo "\nSelesai. Hapus cek-hosting.php dan setup-web.php dari server.\n";
