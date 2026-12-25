<?php

namespace App\Providers;

use App\Erp\ImporCommand;
use App\Http\Controllers\ErpController;
use App\Http\Middleware\MasukErp;
use App\Http\Middleware\WajibLewatErp;
use App\Http\Responses\ErpLoginResponse;
use Filament\Navigation\NavigationItem;
use Filament\Panel;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/**
 * Website + ERP Kilau Berlian on one address and one login:
 *   kilauberlian.com/admin          login form (Filament)  -> after login: /erp
 *   kilauberlian.com/erp            ERP application
 *   kilauberlian.com/kelola-website ERP button -> website backend (/admin)
 */
class ErpServiceProvider extends ServiceProvider
{
    /** Filament 3 and 4 keep the login-response contract in different namespaces. */
    private const KONTRAK = [
        'Filament\\Auth\\Http\\Responses\\Contracts\\LoginResponse',   // Filament 4
        'Filament\\Http\\Responses\\Auth\\Contracts\\LoginResponse',   // Filament 3
    ];

    private function kontrak(): ?string
    {
        foreach (self::KONTRAK as $k) {
            if (interface_exists($k)) {
                return $k;
            }
        }

        return null;
    }

    public function register(): void
    {
        $kontrak = $this->kontrak();
        if ($kontrak && ! interface_exists('App\\Erp\\FilamentLoginResponse', false)) {
            class_alias($kontrak, 'App\\Erp\\FilamentLoginResponse');
        }

        Panel::configureUsing(function (Panel $panel) {
            // The middleware itself acts only on the configured panel.
            $panel->authMiddleware([WajibLewatErp::class], isPersistent: true);

            if ($panel->getId() === config('erp.panel')) {
                $panel->navigationItems([
                    NavigationItem::make('Kembali ke ERP')
                        ->url(fn () => route('erp.index'))
                        ->icon('heroicon-o-arrow-uturn-left')
                        ->sort(9999),
                ]);
            }
        });
    }

    public function boot(): void
    {
        if ($kontrak = $this->kontrak()) {
            $this->app->singleton($kontrak, ErpLoginResponse::class);
        }

        if ($this->app->runningInConsole()) {
            $this->commands([ImporCommand::class]);
        }

        $path = trim(config('erp.path', 'erp'), '/');

        Route::middleware(['web', MasukErp::class])->prefix($path)->name('erp.')->group(function () {
            Route::get('/', [ErpController::class, 'index'])->name('index');
            Route::post('api', [ErpController::class, 'api'])->name('api');
            Route::post('api/profil', [ErpController::class, 'profiles'])->name('profil');
            Route::post('api/foto', [ErpController::class, 'upload'])->name('upload');
            Route::post('api/ai', [ErpController::class, 'ai'])->name('ai');
            Route::get('foto/{id}', [ErpController::class, 'foto'])->name('foto');
            Route::post('keluar', [ErpController::class, 'keluar'])->name('keluar');
            Route::get('{file}', [ErpController::class, 'file'])->where('file', '(js|img|vendor)/[A-Za-z0-9_\-.]+|kb-host\.js')->name('file');
        });

        Route::middleware('web')->get(config('erp.kelola_path', 'kelola-website'), [ErpController::class, 'kelolaWebsite'])
            ->name('erp.kelola-website');
    }
}
