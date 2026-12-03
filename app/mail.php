<?php
declare(strict_types=1);

// Pengiriman email lewat SMTP (tanpa pustaka tambahan).
// Tanpa konfigurasi (app/mail.config.php), email TIDAK dikirim tetapi dicatat di data/outbox.log
// sehingga fitur tetap bisa diuji/didemokan di localhost.

const RESET_MS = 30 * 60 * 1000;
const EMAIL_CODE_MS = 10 * 60 * 1000;   // masa berlaku kode verifikasi email
const EMAIL_CODE_COOLDOWN_MS = 60 * 1000; // jeda minimal kirim ulang
const EMAIL_CODE_MAX_TRIES = 5;

function mailConfig(): array
{
    static $cfg = null;
    if ($cfg !== null) return $cfg;
    $cfg = [];
    $f = __DIR__ . '/mail.config.php';
    if (is_file($f)) {
        $x = require $f;
        if (is_array($x)) $cfg = $x;
    }
    return $cfg;
}

function appBaseUrl(): string
{
    $cfg = mailConfig();
    if (!empty($cfg['baseUrl'])) return rtrim((string) $cfg['baseUrl'], '/') . '/';
    $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    $host = (string) ($_SERVER['HTTP_HOST'] ?? 'localhost');
    if (!preg_match('/^[A-Za-z0-9.\-:\[\]]+$/D', $host)) $host = 'localhost';
    $dir = rtrim(str_replace('\\', '/', dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/'))), '/');
    return ($https ? 'https' : 'http') . '://' . $host . $dir . '/';
}

/** Antrean email: dikirim SETELAH respons dikirim ke browser, dan dibuang jika permintaan gagal. */
function mailQueue(?array $add = null, bool $clear = false): array
{
    static $q = [];
    if ($clear) $q = [];
    if ($add) $q[] = $add;
    return $q;
}
function queueMail(?string $to, string $name, string $subject, string $body): void
{
    if (!$to || !filter_var($to, FILTER_VALIDATE_EMAIL)) return;
    mailQueue(['to' => $to, 'name' => $name, 'subject' => $subject, 'body' => $body]);
}
function clearMailQueue(): void
{
    mailQueue(null, true);
}
function flushMailQueue(): void
{
    $items = mailQueue();
    clearMailQueue();
    if (!$items) return;
    @set_time_limit(60);
    foreach ($items as $m) {
        try {
            sendMailNow($m['to'], $m['name'], $m['subject'], $m['body']);
        } catch (Throwable $e) {
            error_log('[almamater] gagal kirim email: ' . $e->getMessage());
        }
    }
}

function mailLog(string $status, string $to, string $subject, string $body): void
{
    $line = '=== ' . date('Y-m-d H:i:s') . " [$status] ===\nTo: $to\nSubject: $subject\n\n$body\n\n";
    @file_put_contents(DATA_DIR . '/outbox.log', $line, FILE_APPEND | LOCK_EX);
}

/** Kirim lewat API HTTP Brevo (port 443; tidak butuh SMTP). */
function brevoSend(string $apiKey, array $cfg, string $to, string $name, string $subject, string $body): void
{
    $from = (string) (getenv('MAIL_FROM') ?: ($cfg['from'] ?? ''));
    $fromName = (string) (getenv('MAIL_FROM_NAME') ?: ($cfg['fromName'] ?? 'AlmaPick UNM'));
    if ($from === '') throw new RuntimeException('MAIL_FROM belum diatur.');
    $payload = json_encode([
        'sender' => ['name' => $fromName, 'email' => $from],
        'to' => [['email' => $to, 'name' => $name !== '' ? $name : $to]],
        'subject' => $subject,
        'textContent' => $body,
    ], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    $ch = curl_init('https://api.brevo.com/v3/smtp/email');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $payload,
        CURLOPT_HTTPHEADER => ['accept: application/json', 'content-type: application/json', 'api-key: ' . $apiKey],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 20,
    ]);
    $res = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    if ($res === false) throw new RuntimeException('Brevo tidak terjangkau: ' . $err);
    if ($code < 200 || $code >= 300) throw new RuntimeException("Brevo menolak (HTTP $code): " . substr((string) $res, 0, 300));
}

function sendMailNow(string $to, string $name, string $subject, string $body): bool
{
    $cfg = mailConfig();
    $subject = str_replace(["\r", "\n"], ' ', $subject);
        $apiKey = (string) getenv('BREVO_API_KEY');
    if ($apiKey !== '') {
        try {
            brevoSend($apiKey, $cfg, $to, $name, $subject, $body);
            return true;
        } catch (Throwable $e) {
            error_log('[almamater] Brevo: ' . $e->getMessage());
            mailLog('GAGAL KIRIM: ' . $e->getMessage(), $to, $subject, $body);
            return false;
        }
    }
    if (empty($cfg['host'])) { // mode log
        mailLog('LOG - SMTP belum diatur', $to, $subject, $body);
        return true;
    }
    try {
        smtpSend($cfg, $to, $name, $subject, $body);
        return true;
    } catch (Throwable $e) {
        error_log('[almamater] SMTP: ' . $e->getMessage());
        mailLog('GAGAL KIRIM: ' . $e->getMessage(), $to, $subject, $body);
        return false;
    }
}

function smtpRead($fp): array
{
    $text = '';
    while (($line = fgets($fp, 1024)) !== false) {
        $text .= $line;
        if (strlen($line) >= 4 && $line[3] === ' ') break;
    }
    if ($text === '') throw new RuntimeException('Server SMTP tidak merespons (timeout).');
    return [(int) substr($text, 0, 3), $text];
}
function smtpCmd($fp, string $cmd, array $ok, string $label = ''): string
{
    if ($cmd !== '') fwrite($fp, $cmd . "\r\n");
    [$code, $text] = smtpRead($fp);
    if (!in_array($code, $ok, true)) {
        $what = $label !== '' ? $label : ($cmd === '' ? 'sambutan' : strtok($cmd, ' '));
        throw new RuntimeException("SMTP $code pada $what: " . trim($text));
    }
    return $text;
}
function mimeWord(string $s): string
{
    return '=?UTF-8?B?' . base64_encode($s) . '?=';
}

function smtpSend(array $cfg, string $to, string $name, string $subject, string $body): void
{
    $host = (string) $cfg['host'];
    $port = (int) ($cfg['port'] ?? 587);
    $secure = (string) ($cfg['secure'] ?? 'tls'); // tls = STARTTLS (587), ssl = langsung TLS (465), none
    $verify = ($cfg['verifyTls'] ?? true) !== false;
    $from = (string) ($cfg['from'] ?? $cfg['user'] ?? '');
    if (!filter_var($from, FILTER_VALIDATE_EMAIL)) throw new RuntimeException('Alamat pengirim (from) pada mail.config.php tidak valid.');
    $fromName = str_replace(["\r", "\n"], ' ', (string) ($cfg['fromName'] ?? 'AlmaPick UNM'));
    $name = str_replace(["\r", "\n", '"', '<', '>'], ' ', $name);

    $ctx = stream_context_create(['ssl' => ['verify_peer' => $verify, 'verify_peer_name' => $verify, 'peer_name' => $host]]);
    $fp = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port, $en, $es, 10, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) throw new RuntimeException("Tidak bisa terhubung ke $host:$port ($es)");
    stream_set_timeout($fp, 12);
    try {
        smtpCmd($fp, '', [220]);
        smtpCmd($fp, 'EHLO localhost', [250]);
        if ($secure === 'tls') {
            smtpCmd($fp, 'STARTTLS', [220]);
            if (!@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                throw new RuntimeException('Gagal membuka koneksi TLS. Jika di komputer lokal, coba set \'verifyTls\' => false pada mail.config.php.');
            }
            smtpCmd($fp, 'EHLO localhost', [250]);
        }
        if (!empty($cfg['user'])) {
            smtpCmd($fp, 'AUTH LOGIN', [334], 'AUTH');
            smtpCmd($fp, base64_encode((string) $cfg['user']), [334], 'AUTH (user)');
            smtpCmd($fp, base64_encode((string) ($cfg['pass'] ?? '')), [235], 'AUTH (kata sandi/App Password salah?)');
        }
        smtpCmd($fp, 'MAIL FROM:<' . $from . '>', [250]);
        smtpCmd($fp, 'RCPT TO:<' . $to . '>', [250, 251]);
        smtpCmd($fp, 'DATA', [354]);
        $headers = [
            'Date: ' . date('r'),
            'From: ' . mimeWord($fromName) . ' <' . $from . '>',
            'To: ' . ($name !== '' ? mimeWord($name) . ' ' : '') . '<' . $to . '>',
            'Subject: ' . mimeWord($subject),
            'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . preg_replace('/[^A-Za-z0-9.\-]/', '', $host) . '>',
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
        ];
        fwrite($fp, implode("\r\n", $headers) . "\r\n\r\n" . chunk_split(base64_encode($body), 76, "\r\n") . "\r\n.\r\n");
        smtpCmd($fp, '', [250], 'pengiriman pesan');
        @fwrite($fp, "QUIT\r\n");
    } finally {
        fclose($fp);
    }
}
