<?php

namespace App\Http\Middleware;

use Closure;
use Filament\Facades\Filament;
use Illuminate\Http\Request;

/**
 * The website backend opens only through the "Kelola Website" button inside the ERP.
 * - Not logged in              -> pass; Filament shows its login form (which then leads to the ERP).
 * - Logged in, came via ERP    -> pass; the backend opens.
 * - Logged in, typed /admin    -> sent to the ERP first.
 */
class WajibLewatErp
{
    public function handle(Request $request, Closure $next)
    {
        $panel = Filament::getCurrentPanel();
        if (! $panel || $panel->getId() !== config('erp.panel')) {
            return $next($request);
        }

        if (! Filament::auth()->check() || $request->session()->get('erp.dari_erp')) {
            return $next($request);
        }

        return redirect()->route('erp.index');
    }
}
