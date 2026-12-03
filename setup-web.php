<?php
if (($_GET['token'] ?? '') !== 'daab7394b0965591edf9') { http_response_code(404); exit; }
require __DIR__ . '/app/bootstrap.php';
db();
$pass = ensureAdmin();
header('Content-Type: text/plain; charset=utf-8');
echo $pass ? "admin / $pass\n(catat sekarang, hanya tampil sekali)" : "Admin sudah ada.";