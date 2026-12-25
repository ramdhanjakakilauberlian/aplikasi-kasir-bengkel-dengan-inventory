<?php

namespace App\Erp;

/**
 * AI features of the ERP (estimate from photos, read STNK, ask the data), answered by Claude
 * through the official Anthropic PHP SDK. Optional: without the package or ANTHROPIC_API_KEY
 * the ERP simply hides its AI buttons.
 */
class ErpAi
{
    public static function aktif(): bool
    {
        return class_exists(\Anthropic\Client::class) && (string) env('ANTHROPIC_API_KEY') !== '';
    }

    /**
     * @param  string  $prompt  text instruction
     * @param  array<int, array{type:string, data:string}>  $images  base64 images
     */
    public static function tanya(string $prompt, array $images = []): string
    {
        if (! self::aktif()) {
            throw new ErpError('Fitur AI belum diaktifkan di server.', 503);
        }

        $content = [];
        foreach (array_slice($images, 0, 5) as $img) {
            $mime = in_array($img['type'] ?? '', ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], true) ? $img['type'] : 'image/jpeg';
            $content[] = ['type' => 'image', 'source' => ['type' => 'base64', 'mediaType' => $mime, 'data' => (string) ($img['data'] ?? '')]];
        }
        $content[] = ['type' => 'text', 'text' => $prompt];

        $client = new \Anthropic\Client;
        $message = $client->beta->messages->create(
            model: config('erp.ai_model', 'claude-opus-5-6'),
            maxTokens: 16000,
            messages: [['role' => 'user', 'content' => $content]],
            outputConfig: ['effort' => 'medium'],
            fallbacks: 'default',
            betas: ['server-side-fallback-2026-07-01'],
        );

        if ($message->stopReason === 'refusal') {
            throw new ErpError('AI menolak permintaan ini. Coba ubah pertanyaan atau fotonya.', 422);
        }

        $text = '';
        foreach ($message->content as $block) {
            if ($block->type === 'text') {
                $text .= $block->text;
            }
        }

        return $text;
    }

    /** Pull the JSON object out of a reply that may be wrapped in prose or ``` fences. */
    public static function json(string $text): array
    {
        $a = strpos($text, '{');
        $b = strrpos($text, '}');
        $data = ($a !== false && $b > $a) ? json_decode(substr($text, $a, $b - $a + 1), true) : null;
        if (! is_array($data)) {
            throw new ErpError('Jawaban AI tidak terbaca. Coba lagi.', 502);
        }

        return $data;
    }
}
