<?php

return [
    // Alamat halaman ERP di website ini: https://kilauberlian.com/erp
    'path' => env('ERP_PATH', 'erp'),

    // ID panel Filament yang menjadi backend website (form login yang dipakai bersama).
    'panel' => env('ERP_PANEL', 'admin'),

    // Alamat tombol "Kelola Website" di ERP.
    'kelola_path' => env('ERP_KELOLA_PATH', 'kelola-website'),

    // Email yang berperan sebagai MANAJER di ERP (dipisah koma).
    // Kosong = semua admin yang bisa login dianggap manajer.
    'manajer' => array_values(array_filter(array_map('trim', explode(',', (string) env('ERP_MANAJER', ''))))),

    // Fitur AI (estimasi dari foto, baca STNK, tanya data). Butuh ANTHROPIC_API_KEY di .env
    // dan paket: composer require anthropic-ai/sdk guzzlehttp/guzzle
    'ai_model' => env('ERP_AI_MODEL', 'claude-opus-5-6'),

    // Batas ukuran foto yang diunggah (KB).
    'foto_max_kb' => (int) env('ERP_FOTO_MAX_KB', 10240),
];
