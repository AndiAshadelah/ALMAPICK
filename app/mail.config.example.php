<?php
// Salin file ini menjadi  app/mail.config.php  lalu isi sesuai akun email pengirim.
// Selama mail.config.php belum ada, email hanya dicatat di data/outbox.log (tidak dikirim).
//
// Contoh Gmail: aktifkan "Verifikasi 2 langkah", lalu buat "Sandi aplikasi" (App Password, 16 karakter)
// di https://myaccount.google.com/apppasswords. Pakai sandi aplikasi itu, BUKAN sandi Gmail biasa.
return [
    'host'      => 'smtp.gmail.com',
    'port'      => 587,
    'secure'    => 'tls',               // 'tls' = STARTTLS (port 587), 'ssl' = port 465, 'none' = tanpa enkripsi
    'user'      => 'emailkamu@gmail.com',
    'pass'      => 'abcdefghijklmnop',  // sandi aplikasi, tanpa spasi
    'from'      => 'emailkamu@gmail.com',
    'fromName'  => 'AlmaPick UNM',
    'baseUrl'   => 'http://localhost/uasweb-revisi/', // alamat web, dipakai untuk tautan di email
    'verifyTls' => true,                // set false jika muncul error sertifikat TLS di komputer lokal
];
