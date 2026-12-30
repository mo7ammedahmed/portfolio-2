<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\Profile;
use App\Models\Project;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Middleware;
use Override;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    #[Override]
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    #[Override]
    public function share(Request $request): array
    {
        $user = $request->user();
        $themeAttributes = [
            'theme_dark_accent',
            'theme_light_accent',
            'theme_dark_background',
            'theme_dark_surface',
            'theme_dark_foreground',
            'theme_dark_muted',
            'theme_light_background',
            'theme_light_surface',
            'theme_light_foreground',
            'theme_light_muted',
            'glass_effect_enabled',
        ];
        $profile = Profile::query()->where('is_visible', true)->oldest()->first();
        // Guests see the colours of the public portfolio, on the login screen for one.
        $portfolioTheme = ($user ? $user->portfolioAccount()->profile()->first($themeAttributes) : $profile)
            ?->only($themeAttributes);

        $profileImageUrl = $profile?->image
            ? Storage::disk(config('filesystems.default'))->url($profile->image)
            : null;

        return [
            ...parent::share($request),
            'locale' => app()->getLocale(),
            'name' => config('app.name'),
            'profileImageUrl' => $profileImageUrl,
            'siteIdentity' => [
                'name_en' => $profile->name_en ?? config('app.name'),
                'name_ar' => $profile->name_ar ?? config('app.name'),
                'role_en' => $profile?->role_en,
                'role_ar' => $profile?->role_ar,
            ],
            'auth' => [
                'user' => $user ? [
                    ...$user->only([
                        'id',
                        'name',
                        'email',
                        'email_verified_at',
                        'created_at',
                        'updated_at',
                    ]),
                    'is_owner' => $user->isPortfolioOwner(),
                    'permissions' => $user->portfolioPermissions(),
                    'role' => $user->role?->only(['id', 'name']),
                ] : null,
            ],
            'portfolioTheme' => $portfolioTheme,
            // The works hall behind the login screen and the pages around it.
            'hall' => fn (): ?array => $profile && $request->routeIs('login', 'password.*', 'two-factor.login', 'verification.notice', 'invitations.accept')
                ? [
                    ...$profile->only(['animation_enabled', 'animation_mobile', 'animation_pointer']),
                    'works' => $profile->user->projects()
                        ->where('is_visible', true)
                        ->orderByDesc('is_featured')
                        ->orderBy('sort_order')
                        ->limit(6)
                        ->get()
                        ->map(fn (Project $project): array => [
                            ...$project->only(['name_ar', 'name_en']),
                            'image_url' => $project->image
                                ? Storage::disk(config('filesystems.default'))->url($project->image)
                                : null,
                        ])
                        ->all(),
                ]
                : null,
            'flash' => [
                'success' => fn (): ?string => $request->session()->get('success'),
            ],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }
}
