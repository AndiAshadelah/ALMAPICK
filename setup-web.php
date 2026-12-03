<?php
if (($_GET['token'] ?? '') !== '9f8e7d6c5b4a3f2e1d0c') { http_response_code(404); exit; }
require __DIR__ . '/app/bootstrap.php';
db();
$pass = ensureAdmin();
header('Content-Type: text/plain; charset=utf-8');
echo $pass ? "admin / $pass\n(catat sekarang, hanya tampil sekali)" : "Admin sudah ada.";
