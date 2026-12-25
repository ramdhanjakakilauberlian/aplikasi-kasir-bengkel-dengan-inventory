<?php

namespace App\Http\Controllers;

use App\Erp\DocStore;
use App\Erp\ErpAi;
use App\Erp\ErpError;
use Filament\Facades\Filament;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * ERP Kilau Berlian, served from the website itself:
 *   /erp            the application (same login as the website backend)
 *   /erp/api        data
 *   /erp/foto/{id}  vehicle photos & signatures
 */
class ErpController extends Controller
{
    private const MIME = ['js' => 'text/javascript', 'css' => 'text/css', 'png' => 'image/png', 'svg' => 'image/svg+xml', 'jpg' => 'image/jpeg', 'webp' => 'image/webp', 'ico' => 'image/x-icon', 'json' => 'application/json'];

    private function dir(): string
    {
        return resource_path('erp-app');
    }

    /* ---------- pages ---------- */

    public function index(Request $request)
    {
        // Entering the ERP closes any earlier "came from ERP" pass: the backend opens again only via the button.
        $request->session()->forget('erp.dari_erp');

        $html = @file_get_contents($this->dir().'/index.html');
        if ($html === false) {
            abort(500, 'File ERP belum terpasang di resources/erp-app.');
        }

        $user = $request->attributes->get('erp.user');
        $base = rtrim(url(config('erp.path')), '/').'/';
        $host = [
            'api' => $base.'api',
            'blob' => $base.'foto/',
            'kelolaWeb' => url(config('erp.kelola_path')),
            'keluar' => $base.'keluar',
            'csrf' => csrf_token(),
            'me' => ['id' => 'u'.$user->getAuthIdentifier(), 'name' => (string) ($user->name ?? $user->email)],
            'manajer' => (bool) $request->attributes->get('erp.manajer'),
            'ai' => ErpAi::aktif(),
        ];
        $json = json_encode($host, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);

        $head = '<base href="'.e($base).'">'."\n".'<meta name="csrf-token" content="'.e(csrf_token()).'">';
        if (preg_match('/<head[^>]*>/i', $html)) {
            $html = preg_replace('/<head[^>]*>/i', "$0\n".$head, $html, 1);
        } else {
            // The ERP page is written as a body fragment: give it a proper document head.
            $html = "<!DOCTYPE html>\n<html lang=\"id\">\n<head>\n<meta charset=\"utf-8\">\n"
                .'<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'."\n".$head."\n".$html;
        }
        $html = str_replace('<script src="js/core.js"></script>',
            '<script>window.KB_HOST = '.$json.';</script>'."\n".'<script src="kb-host.js"></script>'."\n".'<script src="js/core.js"></script>', $html);

        return response($html)->header('Content-Type', 'text/html; charset=utf-8')
            ->header('Cache-Control', 'no-store')->header('X-Frame-Options', 'SAMEORIGIN');
    }

    public function file(string $file)
    {
        $root = realpath($this->dir());
        $path = realpath($this->dir().'/'.$file);
        $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
        if (! $root || ! $path || ! str_starts_with($path, $root.DIRECTORY_SEPARATOR) || ! is_file($path) || ! isset(self::MIME[$ext])) {
            abort(404);
        }

        return response()->file($path, ['Content-Type' => self::MIME[$ext], 'Cache-Control' => 'no-cache']);
    }

    /* ---------- data API ---------- */

    public function api(Request $request)
    {
        $ops = $request->input('ops');
        if (! is_array($ops) || count($ops) > 200) {
            return response()->json(['error' => 'Permintaan tidak sah.'], 400);
        }

        $store = new DocStore((bool) $request->attributes->get('erp.manajer'));
        $out = [];
        foreach ($ops as $op) {
            try {
                $out[] = $this->jalankan($store, is_array($op) ? $op : []);
            } catch (ErpError $e) {
                $out[] = ['error' => $e->getMessage(), 'status' => $e->status];
            } catch (\Throwable $e) {
                report($e);
                $out[] = ['error' => 'Gagal memproses data di server.', 'status' => 500];
            }
        }

        return response()->json(['rev' => DocStore::rev(), 'r' => $out])->header('Cache-Control', 'no-store');
    }

    private function jalankan(DocStore $store, array $op): array
    {
        $p = (string) ($op['path'] ?? '');

        return match ($op['op'] ?? '') {
            'get' => $store->get($p),
            'set' => $store->set($p, $op['data'] ?? null),
            'update' => $store->update($p, $op['data'] ?? null),
            'delete' => $store->delete($p),
            'query' => $store->query($p, (array) ($op['where'] ?? []), $op['order'] ?? null, isset($op['limit']) ? (int) $op['limit'] : null),
            'acquire' => $store->acquire($p, (string) ($op['holder'] ?? ''), (int) ($op['ttl'] ?? 5000)),
            'rev' => ['rev' => DocStore::rev()],
            default => throw new ErpError('Operasi tidak dikenal.', 400),
        };
    }

    public function profiles(Request $request)
    {
        $ids = array_slice((array) $request->input('ids', []), 0, 200);
        $num = array_values(array_filter(array_map(fn ($i) => preg_match('/^u(\d+)$/', (string) $i, $m) ? (int) $m[1] : null, $ids)));
        $model = Filament::getPanel(config('erp.panel'))->auth()->getProvider()->createModel();
        $out = [];
        foreach ($model->newQuery()->whereKey($num)->get() as $u) {
            $out['u'.$u->getKey()] = ['name' => (string) ($u->name ?? $u->email)];
        }

        return response()->json($out);
    }

    /* ---------- photos ---------- */

    public function upload(Request $request)
    {
        $request->validate(['file' => 'required|file|mimes:jpg,jpeg,png,webp,gif|max:'.config('erp.foto_max_kb', 10240)]);
        $id = bin2hex(random_bytes(16));
        $request->file('file')->storeAs('erp-foto', $id, 'local');

        return response()->json(['id' => $id, 'url' => url(config('erp.path').'/foto/'.$id)]);
    }

    public function foto(string $id)
    {
        if (! preg_match('/^[a-f0-9]{16,64}$/', $id) || ! Storage::disk('local')->exists('erp-foto/'.$id)) {
            abort(404);
        }
        $path = Storage::disk('local')->path('erp-foto/'.$id);
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($path) ?: 'image/jpeg';
        if (! str_starts_with($mime, 'image/')) {
            abort(404);
        }

        return response()->file($path, ['Content-Type' => $mime, 'Cache-Control' => 'private, max-age=31536000, immutable', 'X-Content-Type-Options' => 'nosniff']);
    }

    /* ---------- AI ---------- */

    public function ai(Request $request)
    {
        try {
            $text = ErpAi::tanya((string) $request->input('prompt', ''), (array) $request->input('images', []));
            $res = $request->boolean('json') ? ['json' => ErpAi::json($text)] : ['text' => $text];

            return response()->json($res);
        } catch (ErpError $e) {
            return response()->json(['error' => $e->getMessage()], $e->status);
        } catch (\Throwable $e) {
            report($e);

            return response()->json(['error' => 'Layanan AI sedang tidak bisa dihubungi. Coba lagi nanti.'], 502);
        }
    }

    /* ---------- sign-out & website backend ---------- */

    public function keluar(Request $request)
    {
        $panel = Filament::getPanel(config('erp.panel'));
        $panel->auth()->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->to($panel->getLoginUrl());
    }

    /** "Kelola Website" button: mark the session as coming from the ERP, then open the backend. */
    public function kelolaWebsite(Request $request)
    {
        $panel = Filament::getPanel(config('erp.panel'));
        if (! $panel->auth()->check()) {
            return redirect()->to($panel->getLoginUrl());
        }
        if (! \App\Http\Middleware\MasukErp::manajer($panel->auth()->user())) {
            return redirect()->route('erp.index'); // staff work in the ERP only
        }
        $request->session()->put('erp.dari_erp', true);

        // The panel's own address (/admin); its getUrl() may point at a menu item instead.
        return redirect()->to(url($panel->getPath() ?: '/'));
    }
}
