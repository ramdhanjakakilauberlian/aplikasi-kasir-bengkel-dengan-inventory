<?php
/**
 * Pemasang: Website (Laravel + Filament) dan ERP Kilau Berlian dalam SATU alamat, SATU login.
 *
 *   kilauberlian.com/            website company profile (tidak berubah)
 *   kilauberlian.com/admin       form login (Filament)  -> login benar -> /erp
 *   kilauberlian.com/erp         aplikasi ERP bengkel (data di database website ini)
 *   tombol "Kelola Website"      di ERP -> backend website (/admin)
 *   membuka /admin langsung       -> diarahkan ke ERP dulu
 *
 * Cara pakai, di folder proyek Laravel (yang berisi file "artisan"):
 *   php /lokasi/pasang-erp/pasang-erp.php            memasang / memperbarui
 *   php /lokasi/pasang-erp/pasang-erp.php --hapus    melepas (data ERP di database TIDAK dihapus)
 *
 * Aman dijalankan berulang. Data yang sudah ada di database ERP tidak pernah ditimpa.
 */

const PROVIDER = 'App\\Providers\\ErpServiceProvider::class';

$paket = __DIR__;
$root = getcwd();
$hapus = in_array('--hapus', $argv, true);

function ok($m) { echo "  [OK] $m\n"; }
function info($m) { echo "  [--] $m\n"; }
function gagal($m) { fwrite(STDERR, "\n  [GAGAL] $m\n"); exit(1); }
function cadang($f) { if (is_file($f) && !is_file("$f.sebelum-erp")) copy($f, "$f.sebelum-erp"); }
function salin_folder($dari, $ke) {
    if (!is_dir($ke)) mkdir($ke, 0775, true);
    foreach (scandir($dari) as $n) {
        if ($n === '.' || $n === '..') continue;
        is_dir("$dari/$n") ? salin_folder("$dari/$n", "$ke/$n") : copy("$dari/$n", "$ke/$n");
    }
}
function hapus_folder($d) {
    if (!is_dir($d)) return;
    foreach (scandir($d) as $n) {
        if ($n === '.' || $n === '..') continue;
        is_dir("$d/$n") ? hapus_folder("$d/$n") : unlink("$d/$n");
    }
    rmdir($d);
}
function artisan($args) {
    passthru(escapeshellarg(PHP_BINARY) . ' artisan ' . $args, $rc);
    return $rc === 0;
}

echo "\nWebsite + ERP Kilau Berlian (satu alamat, satu login)\n";
echo "Folder proyek: $root\n\n";

if (!is_file("$root/artisan") || !is_file("$root/composer.json")) gagal('Jalankan perintah ini di folder proyek Laravel (yang berisi file "artisan").');
if (!is_dir("$paket/stub") || !is_dir("$paket/erp-app")) gagal('Isi paket pasang-erp tidak lengkap. Ekstrak ulang file zip-nya.');

$lock = is_file("$root/composer.lock") ? json_decode(file_get_contents("$root/composer.lock"), true) : [];
$filament = null;
foreach (($lock['packages'] ?? []) as $p) if ($p['name'] === 'filament/filament') $filament = $p['version'];
if (!$filament) gagal('Filament tidak ditemukan di composer.lock. Integrasi ini khusus website dengan panel Filament.');
info("Filament $filament terdeteksi");

/* ---------- which Filament panel holds the login form ---------- */
$panel = 'admin';
foreach (glob("$root/app/Providers/Filament/*.php") ?: [] as $f) {
    $s = file_get_contents($f);
    if (preg_match("/->id\\(\\s*['\"]([^'\"]+)['\"]\\s*\\)/", $s, $m) && str_contains($s, '->login(')) { $panel = $m[1]; break; }
}
info("Panel login: $panel");

$stubFiles = [];
$it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator("$paket/stub", FilesystemIterator::SKIP_DOTS));
foreach ($it as $f) $stubFiles[] = str_replace('\\', '/', substr($f->getPathname(), strlen("$paket/stub/")));
sort($stubFiles);

/* ---------- registration of the service provider ---------- */
$bootstrap = "$root/bootstrap/providers.php";   // Laravel 11+
$configApp = "$root/config/app.php";            // Laravel 10
$daftar = function (bool $pasang) use ($bootstrap, $configApp) {
    $target = is_file($bootstrap) ? $bootstrap : $configApp;
    $s = file_get_contents($target);
    if (!$pasang) { file_put_contents($target, preg_replace('/\n\s*' . preg_quote(PROVIDER, '/') . ',?/', '', $s)); return basename(dirname($target)) . '/' . basename($target); }
    if (str_contains($s, PROVIDER)) return basename(dirname($target)) . '/' . basename($target);
    cadang($target);
    if ($target === $bootstrap) {
        $s2 = preg_replace('/return\s*\[/', "return [\n    " . PROVIDER . ',', $s, 1, $n);
    } else {
        $s2 = preg_replace('/(App\\\\Providers\\\\RouteServiceProvider::class,)/', "$1\n        " . PROVIDER . ',', $s, 1, $n);
        if (!$n) $s2 = preg_replace("/('providers'\s*=>\s*[^\n]*\n)/", "$1        " . PROVIDER . ",\n", $s, 1, $n);
    }
    if (!$n) gagal('Tidak bisa mendaftarkan ' . PROVIDER . ' secara otomatis. Tambahkan manual di ' . $target);
    file_put_contents($target, $s2);
    return basename(dirname($target)) . '/' . basename($target);
};

/* ---------- .env ---------- */
$env = "$root/.env";
$setEnv = function (bool $pasang) use ($env, $panel) {
    if (!is_file($env)) return;
    $s = file_get_contents($env);
    $lama = [];
    if (preg_match('/^ERP_MANAJER=(.*)$/m', $s, $m)) $lama['ERP_MANAJER'] = trim($m[1]);
    $s = preg_replace('/\n?# ERP Kilau Berlian[^\n]*\n(ERP_[A-Z_]+=[^\n]*\n?)*/', "\n", $s);
    $s = preg_replace('/^ERP_[A-Z_]+=.*\n?/m', '', $s);
    $s = rtrim($s) . "\n";
    if ($pasang) {
        $s .= "\n# ERP Kilau Berlian (satu alamat dengan website)\n"
            . "ERP_PATH=erp\n"
            . "ERP_PANEL=$panel\n"
            . "ERP_MANAJER=" . ($lama['ERP_MANAJER'] ?? '') . "\n";
    }
    file_put_contents($env, $s);
};

/* ======================= HAPUS ======================= */
if ($hapus) {
    foreach ($stubFiles as $f) {
        if (str_starts_with($f, 'database/migrations/')) continue; // keep: the tables hold the ERP data
        if (is_file("$root/$f")) { unlink("$root/$f"); ok("hapus $f"); }
    }
    hapus_folder("$root/resources/erp-app"); ok('hapus resources/erp-app');
    foreach (['app/Erp', 'app/Http/Responses'] as $d) if (is_dir("$root/$d") && count(scandir("$root/$d")) === 2) rmdir("$root/$d");
    ok('lepas dari ' . $daftar(false));
    $setEnv(false); ok('hapus pengaturan ERP dari .env');
    artisan('optimize:clear');
    echo "\nSelesai. Login admin kembali seperti semula.\n";
    echo "Data ERP (tabel erp_docs dan foto di storage/app/erp-foto) TIDAK dihapus.\n";
    exit(0);
}

/* ======================= PASANG ======================= */
foreach ($stubFiles as $f) {
    $ke = "$root/$f";
    if (!is_dir(dirname($ke))) mkdir(dirname($ke), 0775, true);
    copy("$paket/stub/$f", $ke);
    ok($f);
}
// The ERP application itself
hapus_folder("$root/resources/erp-app");
salin_folder("$paket/erp-app", "$root/resources/erp-app");
ok('resources/erp-app (aplikasi ERP)');

ok('daftarkan di ' . $daftar(true));
$setEnv(true); ok('.env: ERP_PATH, ERP_PANEL, ERP_MANAJER');

echo "\n";
if (!artisan('optimize:clear')) gagal('php artisan optimize:clear gagal. Kirim pesan error di atas ke Claude.');
echo "\n";
if (!artisan('migrate --force --path=database/migrations/2026_12_24_000001_create_erp_tables.php')) gagal('Membuat tabel ERP gagal. Pastikan database website menyala, lalu jalankan ulang.');
echo "\n";
if (is_file("$paket/data/erp-data.json")) {
    if (!artisan('erp:impor ' . escapeshellarg("$paket/data/erp-data.json") . ' --foto=' . escapeshellarg("$paket/data/foto"))) gagal('Impor data ERP gagal. Kirim pesan error di atas ke Claude.');
}
artisan('route:list --path=erp --except-vendor');

$url = 'http://localhost:8000';
if (is_file($env) && preg_match('/^APP_URL=(.+)$/m', file_get_contents($env), $m)) $url = rtrim(trim($m[1], " \"'"), '/');
echo "\nSelesai. Uji alurnya (ganti $url dengan alamat website bila berbeda, mis. http://localhost:8000):\n";
echo "  1. Buka $url/$panel            -> form login\n";
echo "  2. Login                              -> masuk ERP di $url/erp\n";
echo "  3. Di ERP klik 'Kelola Website'       -> backend website terbuka\n";
echo "  4. Di backend klik 'Kembali ke ERP'   -> kembali ke ERP\n";
echo "  5. Di ERP klik 'Keluar'               -> kembali ke form login\n";
echo "\nUntuk melepas: php " . __FILE__ . " --hapus\n";
