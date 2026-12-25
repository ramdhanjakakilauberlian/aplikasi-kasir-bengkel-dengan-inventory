<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Penyimpanan data ERP Kilau Berlian di database website.
 * Setiap dokumen ERP (WO, pelanggan, barang, jurnal, ...) adalah satu baris,
 * dengan alamat seperti "wo/abc123" atau "bulan/2026-12/jurnal/xyz".
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('erp_docs')) {
            Schema::create('erp_docs', function (Blueprint $t) {
                $t->id();
                $t->string('path', 255)->unique();   // alamat lengkap dokumen
                $t->string('parent', 230)->index();  // koleksi induk, mis. "wo"
                $t->string('doc_id', 120);
                $t->longText('data');                // isi dokumen (JSON)
                $t->unsignedBigInteger('rev')->index();
                $t->timestamps();
            });
        }

        if (! Schema::hasTable('erp_leases')) {
            Schema::create('erp_leases', function (Blueprint $t) {
                $t->string('path', 255)->primary();  // kunci singkat untuk penomoran WO/invoice
                $t->string('holder', 120);
                $t->unsignedBigInteger('until_ms');
            });
        }

        if (! Schema::hasTable('erp_meta')) {
            Schema::create('erp_meta', function (Blueprint $t) {
                $t->string('k', 40)->primary();
                $t->unsignedBigInteger('v')->default(0);
            });
            DB::table('erp_meta')->insert(['k' => 'rev', 'v' => 0]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('erp_docs');
        Schema::dropIfExists('erp_leases');
        Schema::dropIfExists('erp_meta');
    }
};
