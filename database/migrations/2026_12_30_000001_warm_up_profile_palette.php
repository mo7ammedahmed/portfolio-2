<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Moves the site from the green palette to the warm one of the works hall.
 * A colour the owner has since changed in the studio is left alone.
 */
return new class extends Migration
{
    private const array COLORS = [
        'theme_dark_accent' => ['#006c55', '#ffb867'],
        'theme_dark_background' => ['#070707', '#0b0908'],
        'theme_dark_surface' => ['#0d0d0d', '#161210'],
        'theme_dark_foreground' => ['#f4f4f1', '#f6f1ea'],
        'theme_dark_muted' => ['#a4a4a0', '#b3a99e'],
        'theme_light_accent' => ['#006c55', '#a85412'],
        'theme_light_background' => ['#f4f3ee', '#f6f1ea'],
        'theme_light_surface' => ['#ffffff', '#fffaf3'],
        'theme_light_foreground' => ['#0a0a0a', '#1d140c'],
        'theme_light_muted' => ['#686864', '#6b625c'],
        'nav_background' => ['#0a0a0a', '#15100c'],
        'nav_text' => ['#f5f5f2', '#f6f1ea'],
        'nav_muted' => ['#a1a1aa', '#c0b7ad'],
        'nav_active_background' => ['#006c55', '#ffb867'],
        'nav_active_text' => ['#ffffff', '#1d140c'],
        'nav_border' => ['#383838', '#3a3029'],
    ];

    public function up(): void
    {
        foreach (self::COLORS as $column => [$old, $new]) {
            DB::table('profiles')->where($column, $old)->update([$column => $new]);
        }
    }

    public function down(): void
    {
        foreach (self::COLORS as $column => [$old, $new]) {
            DB::table('profiles')->where($column, $new)->update([$column => $old]);
        }
    }
};
