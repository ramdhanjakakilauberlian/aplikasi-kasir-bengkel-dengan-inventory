<?php

namespace App\Erp;

use Illuminate\Support\Facades\DB;

/**
 * Document store behind the ERP: the same collection/document model the ERP used on Claude
 * ("wo/abc", "bulan/2026-12/jurnal/xyz"), kept in the erp_docs table.
 * Every write raises a global revision number; browsers poll it to know when to refresh.
 */
class DocStore
{
    /** Collections only a manager may change (same rules as before). */
    private const KHUSUS_MANAJER = ['cfg', 'jasa', 'periode'];

    public function __construct(private bool $manajer) {}

    /* ---------- paths ---------- */

    public static function cekPath(string $path, bool $dokumen): array
    {
        $seg = explode('/', $path);
        $ok = $path !== '' && strlen($path) <= 250 && count($seg) <= 8;
        foreach ($seg as $s) {
            $ok = $ok && preg_match('/^[A-Za-z0-9_\-.]{1,120}$/', $s) && $s !== '.' && $s !== '..';
        }
        // A document path has an even number of segments, a collection path an odd number.
        if (! $ok || (count($seg) % 2 === 0) !== $dokumen) {
            throw new ErpError('Alamat data tidak sah: '.$path, 400);
        }

        return $seg;
    }

    private function bolehTulis(string $path): void
    {
        $root = explode('/', $path)[0];
        if (! $this->manajer && in_array($root, self::KHUSUS_MANAJER, true)) {
            throw new ErpError('Hanya manajer yang boleh mengubah data ini.', 403);
        }
    }

    public static function rev(): int
    {
        return (int) DB::table('erp_meta')->where('k', 'rev')->value('v');
    }

    private static function naikRev(): int
    {
        DB::table('erp_meta')->where('k', 'rev')->increment('v');

        return self::rev();
    }

    private static function encode($data): string
    {
        if (! is_array($data)) {
            throw new ErpError('Isi dokumen harus berupa objek.', 400);
        }

        return json_encode((object) $data, JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR);
    }

    private static function decode(string $s): array
    {
        return json_decode($s, true) ?? [];
    }

    /* ---------- operations ---------- */

    public function get(string $path): array
    {
        self::cekPath($path, true);
        $row = DB::table('erp_docs')->where('path', $path)->first();

        return $row ? ['exists' => true, 'data' => self::decode($row->data)] : ['exists' => false];
    }

    public function set(string $path, $data): array
    {
        $seg = self::cekPath($path, true);
        $this->bolehTulis($path);
        $json = self::encode($data);

        DB::transaction(function () use ($path, $seg, $json) {
            $rev = self::naikRev();
            $now = now();
            $n = DB::table('erp_docs')->where('path', $path)->update(['data' => $json, 'rev' => $rev, 'updated_at' => $now]);
            if (! $n) {
                DB::table('erp_docs')->insert([
                    'path' => $path, 'parent' => implode('/', array_slice($seg, 0, -1)), 'doc_id' => end($seg),
                    'data' => $json, 'rev' => $rev, 'created_at' => $now, 'updated_at' => $now,
                ]);
            }
            // Writing the document ends the short lease taken to change it (WO/invoice numbering).
            DB::table('erp_leases')->where('path', $path)->delete();
        });

        return ['ok' => true];
    }

    /** Shallow merge of top-level fields; fails when the document does not exist. */
    public function update(string $path, $data): array
    {
        self::cekPath($path, true);
        $this->bolehTulis($path);
        if (! is_array($data)) {
            throw new ErpError('Isi perubahan harus berupa objek.', 400);
        }

        DB::transaction(function () use ($path, $data) {
            $row = DB::table('erp_docs')->where('path', $path)->lockForUpdate()->first();
            if (! $row) {
                throw new ErpError('Data tidak ditemukan: '.$path, 404);
            }
            $merged = array_merge(self::decode($row->data), $data);
            DB::table('erp_docs')->where('id', $row->id)->update([
                'data' => self::encode($merged), 'rev' => self::naikRev(), 'updated_at' => now(),
            ]);
        });

        return ['ok' => true];
    }

    public function delete(string $path): array
    {
        self::cekPath($path, true);
        $this->bolehTulis($path);
        DB::transaction(function () use ($path) {
            if (DB::table('erp_docs')->where('path', $path)->delete()) {
                self::naikRev();
            }
        });

        return ['ok' => true];
    }

    /** Short lease so two devices never take the same WO/invoice number. */
    public function acquire(string $path, string $holder, int $ttlMs): array
    {
        self::cekPath($path, true);
        $holder = substr($holder, 0, 120);
        $ttlMs = max(1000, min($ttlMs, 60000));
        $now = (int) floor(microtime(true) * 1000);

        try {
            return DB::transaction(function () use ($path, $holder, $ttlMs, $now) {
                $row = DB::table('erp_leases')->where('path', $path)->lockForUpdate()->first();
                if ($row && $row->holder !== $holder && $row->until_ms > $now) {
                    return ['acquired' => false];
                }
                if ($row) {
                    DB::table('erp_leases')->where('path', $path)->update(['holder' => $holder, 'until_ms' => $now + $ttlMs]);
                } else {
                    DB::table('erp_leases')->insert(['path' => $path, 'holder' => $holder, 'until_ms' => $now + $ttlMs]);
                }

                return ['acquired' => true];
            });
        } catch (\Illuminate\Database\QueryException $e) {
            return ['acquired' => false]; // another device inserted the lease at the same moment
        }
    }

    /**
     * where: [[field, op, value], ...]  order: [field, "asc"|"desc"]  limit: int
     * Filtering happens here in PHP: a workshop's collections are small, and this keeps
     * the behaviour identical on MySQL, MariaDB, PostgreSQL and SQLite.
     */
    public function query(string $col, array $where = [], ?array $order = null, ?int $limit = null): array
    {
        self::cekPath($col, false);
        $docs = [];
        foreach (DB::table('erp_docs')->where('parent', $col)->orderBy('id')->cursor() as $row) {
            $d = self::decode($row->data);
            if ($this->cocok($d, $where)) {
                $docs[] = ['id' => $row->doc_id, 'data' => $d];
            }
        }

        if ($order && isset($order[0]) && is_string($order[0])) {
            [$f, $dir] = [$order[0], strtolower($order[1] ?? 'asc') === 'desc' ? -1 : 1];
            $docs = array_values(array_filter($docs, fn ($x) => array_key_exists($f, $x['data']) && $x['data'][$f] !== null));
            usort($docs, fn ($a, $b) => self::banding($a['data'][$f], $b['data'][$f]) * $dir);
        }

        $limit = max(1, min((int) ($limit ?: 1000), 5000));

        return ['docs' => array_slice($docs, 0, $limit)];
    }

    private function cocok(array $d, array $where): bool
    {
        foreach ($where as $w) {
            if (! is_array($w) || count($w) < 3) {
                throw new ErpError('Filter tidak sah.', 400);
            }
            [$f, $op, $v] = $w;
            $x = $d[$f] ?? null;
            $ok = match ($op) {
                '==' => $x === $v || (is_numeric($x) && is_numeric($v) && $x == $v),
                '!=' => ! ($x === $v || (is_numeric($x) && is_numeric($v) && $x == $v)),
                '<' => $x !== null && self::banding($x, $v) < 0,
                '<=' => $x !== null && self::banding($x, $v) <= 0,
                '>' => $x !== null && self::banding($x, $v) > 0,
                '>=' => $x !== null && self::banding($x, $v) >= 0,
                'in' => is_array($v) && in_array($x, $v, true),
                'not-in' => is_array($v) && ! in_array($x, $v, true),
                'array-contains' => is_array($x) && in_array($v, $x, true),
                default => throw new ErpError('Operator filter tidak dikenal: '.$op, 400),
            };
            if (! $ok) {
                return false;
            }
        }

        return true;
    }

    private static function banding($a, $b): int
    {
        if (is_numeric($a) && is_numeric($b)) {
            return $a <=> $b;
        }

        return strcmp((string) (is_scalar($a) ? $a : json_encode($a)), (string) (is_scalar($b) ? $b : json_encode($b)));
    }

    /* ---------- import ---------- */

    /** @param array<string, array> $docs path => data. Returns the number of documents written. */
    public static function impor(array $docs): int
    {
        $store = new self(true);
        $n = 0;
        foreach ($docs as $path => $data) {
            $store->set((string) $path, $data);
            $n++;
        }

        return $n;
    }
}
