<?php

namespace App\Erp;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class ImporCommand extends Command
{
    protected $signature = 'erp:impor {file : File JSON hasil ekspor ERP} {--foto= : Folder berisi foto} {--timpa : Tetap impor walau database ERP sudah berisi data}';

    protected $description = 'Impor data ERP Kilau Berlian (pelanggan, WO, jasa, jurnal, ...) ke database website';

    public function handle(): int
    {
        $file = $this->argument('file');
        $docs = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
        if (! is_array($docs)) {
            $this->error("File $file tidak terbaca.");

            return self::FAILURE;
        }

        $ada = DB::table('erp_docs')->count();
        if ($ada && ! $this->option('timpa')) {
            $this->warn("Database ERP sudah berisi $ada dokumen; impor dilewati supaya data yang ada tidak tertimpa.");
            $this->line('Untuk tetap mengimpor: php artisan erp:impor '.$file.' --timpa');

            return self::SUCCESS;
        }

        $n = DocStore::impor($docs);
        $this->info("$n dokumen ERP diimpor.");

        $dir = $this->option('foto');
        if ($dir && is_dir($dir)) {
            $f = 0;
            foreach (glob(rtrim($dir, '/').'/*') as $path) {
                $id = pathinfo($path, PATHINFO_FILENAME);
                if (preg_match('/^[a-f0-9]{16,64}$/', $id)) {
                    Storage::disk('local')->put('erp-foto/'.$id, file_get_contents($path));
                    $f++;
                }
            }
            $this->info("$f foto diimpor.");
        }

        return self::SUCCESS;
    }
}
