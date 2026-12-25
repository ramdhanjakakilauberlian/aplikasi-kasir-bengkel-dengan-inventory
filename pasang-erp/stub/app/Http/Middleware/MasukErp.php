<?php

namespace App\Http\Middleware;

use Closure;
use Filament\Facades\Filament;
use Illuminate\Http\Request;

/**
 * Guard for every /erp page and API call: the same login as the website backend (Filament).
 * Not logged in -> the website's login form (or 401 for API calls).
 */
class MasukErp
{
    public function handle(Request $request, Closure $next)
    {
        $panel = Filament::getPanel(config('erp.panel'));
        $auth = $panel->auth();
        $user = $auth->user();

        if ($user && $user instanceof \Filament\Models\Contracts\FilamentUser && ! $user->canAccessPanel($panel)) {
            $user = null;
        }

        if (! $user) {
            if ($request->expectsJson() || $request->is(config('erp.path').'/api*')) {
                return response()->json(['error' => 'Sesi login berakhir. Silakan login lagi.'], 401);
            }

            return redirect()->to($panel->getLoginUrl());
        }

        $request->attributes->set('erp.user', $user);
        $request->attributes->set('erp.manajer', self::manajer($user));

        return $next($request);
    }

    /** ERP_MANAJER empty: everyone who can log in is a manager. Otherwise only the listed emails. */
    public static function manajer($user): bool
    {
        $daftar = array_map('strtolower', config('erp.manajer', []));

        return ! $daftar || in_array(strtolower((string) ($user->email ?? '')), $daftar, true);
    }
}
