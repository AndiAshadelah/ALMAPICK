<?php
declare(strict_types=1);

// Front controller untuk semua permintaan /api/*.
ini_set('display_errors', '0');
require __DIR__ . '/app/bootstrap.php';
require __DIR__ . '/app/routes.php';

sendSecurityHeaders();
header('Cache-Control: no-store');

function jsonOut($data, int $status = 200): never
{
    $json = (string) json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    if ($status >= 400) clearMailQueue(); // permintaan gagal: jangan kirim email apa pun
    if (mailQueue()) {
        // Selesaikan respons ke browser lebih dulu, baru kirim email (SMTP bisa lambat).
        ignore_user_abort(true);
        header('Content-Length: ' . strlen($json));
        header('Connection: close');
        echo $json;
        while (ob_get_level() > 0) @ob_end_flush();
        flush();
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        flushMailQueue();
        exit;
    }
    echo $json;
    exit;
}

try {
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    $path = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));
    $pos = strpos($path, '/api/');
    $sub = $pos === false ? '' : substr($path, $pos + 4); // mulai dari '/...'

    // Anti-CSRF: semua permintaan pengubah data wajib membawa header khusus.
    if ($method !== 'GET' && $method !== 'HEAD' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'almamater') {
        jsonOut(['error' => 'Permintaan tidak valid.'], 403);
    }

    // Muat pengguna dari cookie sesi.
    $user = null;
    $sessionHash = null;
    $tok = $_COOKIE['sid'] ?? '';
    if (is_string($tok) && $tok !== '') {
        $h = hash('sha256', $tok);
        $row = one('SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?', [$h]);
        if ($row && (int) $row['expires_at'] > nowMs() && $row['active']) {
            $user = $row;
            $sessionHash = $h;
        } elseif ($row) {
            q('DELETE FROM sessions WHERE token_hash = ?', [$h]);
        }
    }

    // Isi permintaan (JSON; berkas bukti dikirim sebagai base64, maks ±4 MB).
    $body = [];
    if ($method !== 'GET' && $method !== 'HEAD') {
        $raw = (string) file_get_contents('php://input', false, null, 0, 4 * 1024 * 1024 + 1);
        if (strlen($raw) > 4 * 1024 * 1024) jsonOut(['error' => 'Berkas terlalu besar.'], 413);
        if (trim($raw) !== '') {
            $decoded = json_decode($raw, true);
            if (!is_array($decoded)) jsonOut(['error' => 'Format permintaan tidak valid.'], 400);
            $body = $decoded;
        }
    }

    foreach ($ROUTES as [$m, $re, $roles, $fn]) {
        if ($m !== $method || !preg_match($re, $sub, $mm)) continue;
        guardRoles($roles, $user);
        $params = [];
        foreach ($mm as $k => $v) if (is_string($k)) $params[$k] = rawurldecode($v);
        $result = $fn([
            'user' => $user, 'sessionHash' => $sessionHash, 'body' => $body, 'params' => $params,
            'query' => $_GET, 'ip' => clientIp(),
        ]);
        jsonOut($result ?? ['ok' => true]);
    }
    throw new HttpError(404, 'Endpoint tidak ditemukan.');
} catch (HttpError $e) {
    jsonOut(['error' => $e->getMessage(), 'code' => $e->errCode], $e->status);
} catch (Throwable $e) {
    error_log('[almamater] ' . $e);
    jsonOut(['error' => 'Terjadi kesalahan pada server.'], 500);
}
