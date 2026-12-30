<?php

use App\Models\Category;
use App\Models\Experience;
use App\Models\Profile;
use App\Models\Project;
use App\Models\Skill;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;

function portfolioProfilePayload(): array
{
    return [
        'name_ar' => 'محمد أحمد',
        'name_en' => 'Mohammed Ahmed',
        'role_ar' => 'مطور برمجيات',
        'role_en' => 'Full Stack Developer',
        'short_description_ar' => 'نبذة قصيرة.',
        'short_description_en' => 'A short introduction.',
        'description_ar' => 'سيرة مهنية مفصلة.',
        'description_en' => 'A detailed professional biography.',
        'location_ar' => 'أبها',
        'location_en' => 'Abha',
        'email' => 'mohammed@example.com',
        'contact_notification_email' => 'inbox@example.com',
        'contact_notification_subject_template' => 'New enquiry: {subject}',
        'contact_notification_body_template' => "From {name}\n\n{message}",
        'contact_auto_reply_enabled' => true,
        'contact_auto_reply_subject_template' => 'Thanks: {subject}',
        'contact_auto_reply_body_template' => 'Hi {name}, thanks for your message.',
        'theme_dark_accent' => '#ff5b35',
        'theme_light_accent' => '#006c55',
        'theme_dark_background' => '#070707',
        'theme_dark_surface' => '#0d0d0d',
        'theme_dark_foreground' => '#f4f4f1',
        'theme_dark_muted' => '#a4a4a0',
        'theme_light_background' => '#f4f3ee',
        'theme_light_surface' => '#ffffff',
        'theme_light_foreground' => '#0a0a0a',
        'theme_light_muted' => '#686864',
        'glass_effect_enabled' => true,
        'glass_blur' => 1.25,
        'glass_surface_opacity' => 0.64,
        'glass_border_opacity' => 0.22,
        'glass_saturation' => 1.35,
        'is_available' => true,
        'is_visible' => true,
    ];
}

function portfolioSkillPayload(array $overrides = []): array
{
    return [
        'name_ar' => 'لارافيل',
        'name_en' => 'Laravel',
        'description_ar' => 'تطوير تطبيقات ويب متكاملة.',
        'description_en' => 'Full-stack web application development.',
        'group_ar' => 'الخلفية',
        'group_en' => 'Backend',
        'proficiency' => 95,
        'is_visible' => true,
        'sort_order' => 1,
        ...$overrides,
    ];
}

test('the public portfolio only exposes visible content', function () {
    $user = User::factory()->create();
    Profile::factory()->for($user)->create();
    Project::factory()->for($user)->create([
        'name_en' => 'Public project',
        'is_visible' => true,
    ]);
    Project::factory()->for($user)->create([
        'name_en' => 'Private project',
        'is_visible' => false,
    ]);

    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (Assert $page): Assert => $page
            ->component('welcome')
            ->where('profile.name_en', $user->profile->name_en)
            ->has('projects', 1)
            ->where('projects.0.name_en', 'Public project'));
});

test('public experience years come from the earliest visible experience', function () {
    $this->travelTo(Carbon::parse('2026-07-26'));

    $user = User::factory()->create();
    Profile::factory()->for($user)->create();

    Experience::factory()->for($user)->create([
        'started_at' => '2019-01-01',
        'ended_at' => '2024-04-30',
        'is_current' => false,
        'is_visible' => true,
    ]);
    Experience::factory()->for($user)->create([
        'started_at' => '2025-01-01',
        'ended_at' => null,
        'is_current' => true,
        'is_visible' => true,
    ]);
    Experience::factory()->for($user)->create([
        'started_at' => '2010-01-01',
        'is_visible' => false,
    ]);

    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (Assert $page): Assert => $page
            ->where('stats.years', 7));
});

test('guests cannot access the content studio', function () {
    $this->get(route('portfolio.projects.index'))
        ->assertRedirect(route('login'));
});

test('an owner can create a project with category and skills', function () {
    $user = User::factory()->create();
    $category = Category::factory()->for($user)->create();
    $skill = Skill::factory()->for($user)->create();

    $this->actingAs($user)
        ->post(route('portfolio.projects.store'), [
            'name_ar' => 'منصة جديدة',
            'name_en' => 'New platform',
            'description_ar' => 'وصف عربي واضح للمشروع.',
            'description_en' => 'A clear English project description.',
            'category_id' => $category->id,
            'skill_ids' => [$skill->id],
            'url' => 'https://example.com',
            'repository_url' => null,
            'is_featured' => true,
            'is_visible' => true,
            'sort_order' => 1,
        ])
        ->assertRedirect(route('portfolio.projects.index'));

    $project = Project::query()->where('name_en', 'New platform')->firstOrFail();

    expect($project->user_id)->toBe($user->id)
        ->and($project->category_id)->toBe($category->id)
        ->and($project->skills()->pluck('skills.id')->all())->toBe([$skill->id]);
});

test('project relationships must belong to the signed in owner', function () {
    $user = User::factory()->create();
    $otherUser = User::factory()->create();
    $foreignCategory = Category::factory()->for($otherUser)->create();
    $foreignSkill = Skill::factory()->for($otherUser)->create();

    $this->actingAs($user)
        ->post(route('portfolio.projects.store'), [
            'name_ar' => 'مشروع',
            'name_en' => 'Project',
            'description_ar' => 'وصف المشروع.',
            'description_en' => 'Project description.',
            'category_id' => $foreignCategory->id,
            'skill_ids' => [$foreignSkill->id],
            'is_featured' => false,
            'is_visible' => true,
            'sort_order' => 0,
        ])
        ->assertSessionHasErrors(['category_id', 'skill_ids.0']);
});

test('users cannot edit projects owned by someone else', function () {
    $owner = User::factory()->create();
    $intruder = User::factory()->create();
    $project = Project::factory()->for($owner)->create();

    $this->actingAs($intruder)
        ->get(route('portfolio.projects.edit', $project))
        ->assertForbidden();
});

test('an owner can create and update their singleton portfolio profile', function () {
    $user = User::factory()->create();
    $payload = portfolioProfilePayload();

    $this->actingAs($user)
        ->put(route('portfolio.profile.update'), $payload)
        ->assertRedirect(route('portfolio.profile.edit'));

    expect($user->fresh()->profile?->name_en)->toBe('Mohammed Ahmed');

    $this->actingAs($user)
        ->put(route('portfolio.profile.update'), [
            ...$payload,
            'role_en' => 'Senior Product Engineer',
        ])
        ->assertRedirect(route('portfolio.profile.edit'));

    expect($user->fresh()->profile?->role_en)->toBe('Senior Product Engineer')
        ->and($user->fresh()->profile?->theme_dark_accent)->toBe('#ff5b35')
        ->and($user->fresh()->profile?->theme_light_accent)->toBe('#006c55')
        ->and($user->fresh()->profile?->glass_effect_enabled)->toBeTrue()
        ->and(Profile::query()->where('user_id', $user->id)->count())->toBe(1);
});

test('portfolio theme settings must be valid', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->put(route('portfolio.profile.update'), [
            ...portfolioProfilePayload(),
            'theme_dark_background' => 'black',
        ])
        ->assertSessionHasErrors('theme_dark_background');

    expect($user->fresh()->profile)->toBeNull();
});

test('saved theme palettes are shared publicly without forcing a display mode', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->put(route('portfolio.profile.update'), [
            ...portfolioProfilePayload(),
            'theme_dark_background' => '#10131a',
            'theme_light_background' => '#f7f3ea',
        ])
        ->assertRedirect(route('portfolio.profile.edit'))
        ->assertSessionHasNoErrors();

    expect($user->fresh()->profile?->theme_dark_background)->toBe('#10131a')
        ->and($user->fresh()->profile?->theme_light_background)->toBe('#f7f3ea');

    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (Assert $page): Assert => $page
            ->component('welcome')
            ->missing('profile.theme_default_mode')
            ->where('profile.theme_dark_accent', '#ff5b35')
            ->where('profile.theme_light_accent', '#006c55')
            ->where('profile.glass_effect_enabled', true)
            ->where('profile.theme_dark_background', '#10131a')
            ->where('profile.theme_light_background', '#f7f3ea'));
});

test('an owner can upload and replace their portfolio portrait', function () {
    config()->set('filesystems.default', 'public');
    Storage::fake('public');

    $user = User::factory()->create();
    $oldImagePath = 'portfolio/profile/old-portrait.jpg';
    Storage::disk('public')->put($oldImagePath, 'old portrait');
    Profile::factory()->for($user)->create(['image' => $oldImagePath]);

    $this->actingAs($user)
        ->post(route('portfolio.profile.update'), [
            ...portfolioProfilePayload(),
            '_method' => 'put',
            'image' => UploadedFile::fake()
                ->image('new-portrait.webp', 1200, 1200)
                ->size(1800),
        ])
        ->assertRedirect(route('portfolio.profile.edit'))
        ->assertSessionHasNoErrors();

    $newImagePath = $user->fresh()->profile?->image;

    expect($newImagePath)->not->toBeNull()
        ->and($newImagePath)->not->toBe($oldImagePath);
    Storage::disk('public')->assertExists($newImagePath);
    Storage::disk('public')->assertMissing($oldImagePath);
});

test('portfolio portraits larger than the server limit are rejected', function () {
    config()->set('filesystems.default', 'public');
    Storage::fake('public');

    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('portfolio.profile.update'), [
            ...portfolioProfilePayload(),
            '_method' => 'put',
            'image' => UploadedFile::fake()
                ->image('oversized-portrait.jpg', 1200, 1200)
                ->size(2100),
        ])
        ->assertSessionHasErrors('image');

    expect($user->fresh()->profile)->toBeNull();
});

test('an owner can replace and remove the custom image used by tech stack', function () {
    config()->set('filesystems.default', 'public');
    Storage::fake('public');

    $user = User::factory()->create();
    Profile::factory()->for($user)->create();
    $oldImagePath = 'portfolio/skills/old-laravel.png';
    Storage::disk('public')->put($oldImagePath, 'old icon');
    $skill = Skill::factory()->for($user)->create([
        'name_en' => 'Laravel',
        'image' => $oldImagePath,
        'is_visible' => true,
    ]);

    $this->actingAs($user)
        ->post(route('portfolio.skills.update', $skill), [
            ...portfolioSkillPayload(),
            '_method' => 'put',
            'image' => UploadedFile::fake()
                ->image('custom-laravel.png', 512, 512)
                ->size(600),
        ])
        ->assertRedirect(route('portfolio.skills.index'))
        ->assertSessionHasNoErrors();

    $newImagePath = $skill->fresh()->image;

    expect($newImagePath)->not->toBeNull()
        ->and($newImagePath)->not->toBe($oldImagePath);
    Storage::disk('public')->assertExists($newImagePath);
    Storage::disk('public')->assertMissing($oldImagePath);

    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (Assert $page): Assert => $page
            ->where(
                'skills.0.image_url',
                Storage::disk('public')->url($newImagePath),
            ));

    $this->actingAs($user)
        ->put(route('portfolio.skills.update', $skill), [
            ...portfolioSkillPayload(),
            'remove_image' => true,
        ])
        ->assertRedirect(route('portfolio.skills.index'))
        ->assertSessionHasNoErrors();

    expect($skill->fresh()->image)->toBeNull();
    Storage::disk('public')->assertMissing($newImagePath);
});

test('an owner can choose the preset icon used by tech stack', function () {
    $user = User::factory()->create();
    Profile::factory()->for($user)->create();
    $skill = Skill::factory()->for($user)->create([
        'name_en' => 'Frontend framework',
        'icon_key' => null,
        'is_visible' => true,
    ]);

    $this->actingAs($user)
        ->put(route('portfolio.skills.update', $skill), [
            ...portfolioSkillPayload([
                'name_en' => 'Frontend framework',
                'icon_key' => 'react',
            ]),
        ])
        ->assertRedirect(route('portfolio.skills.index'))
        ->assertSessionHasNoErrors();

    expect($skill->fresh()->icon_key)->toBe('react');

    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (Assert $page): Assert => $page
            ->where('skills.0.icon_key', 'react'));
});

test('skill preset icons must be from the supported catalog', function () {
    $user = User::factory()->create();
    $skill = Skill::factory()->for($user)->create();

    $this->actingAs($user)
        ->put(route('portfolio.skills.update', $skill), [
            ...portfolioSkillPayload([
                'name_en' => $skill->name_en,
                'icon_key' => 'unsafe-external-icon',
            ]),
        ])
        ->assertSessionHasErrors('icon_key');

    expect($skill->fresh()->icon_key)->toBeNull();
});

test('navigation appearance saves independently from the page palette and global glass', function () {
    $owner = User::factory()->create();
    $settings = [
        'nav_background' => '#112233', 'nav_text' => '#ffffff', 'nav_muted' => '#cccccc',
        'nav_active_background' => '#ff6600', 'nav_active_text' => '#000000', 'nav_border' => '#445566',
        'nav_glass_enabled' => true, 'nav_opacity' => 0.55, 'nav_blur' => 24,
    ];
    $this->actingAs($owner)->put(route('portfolio.profile.update'), [...portfolioProfilePayload(), ...$settings, 'glass_effect_enabled' => false])
        ->assertSessionHasNoErrors()->assertRedirect();
    $profile = $owner->profile()->firstOrFail();
    expect($profile->nav_background)->toBe('#112233')->and($profile->nav_glass_enabled)->toBeTrue()
        ->and($profile->nav_opacity)->toBe(0.55)->and($profile->glass_effect_enabled)->toBeFalse();
    $this->get(route('portfolio.profile.edit'))->assertInertia(fn (Assert $page) => $page->where('profile.nav_active_background', '#ff6600')->where('profile.nav_blur', 24));
    $this->get('/')->assertInertia(fn (Assert $page) => $page->where('profile.nav_background', '#112233')->where('profile.nav_glass_enabled', true));
    $this->put(route('portfolio.profile.update'), [...portfolioProfilePayload(), 'theme_light_accent' => '#123456'])
        ->assertSessionHasNoErrors();
    expect($profile->fresh()->nav_active_background)->toBe('#ff6600');
});

test('navigation rejects invalid colors and glass ranges', function () {
    $owner = User::factory()->create();
    $this->actingAs($owner)->put(route('portfolio.profile.update'), [
        ...portfolioProfilePayload(), 'nav_background' => 'url(example)', 'nav_glass_enabled' => 'bad',
        'nav_opacity' => 1.5, 'nav_blur' => 41,
    ])->assertSessionHasErrors(['nav_background', 'nav_glass_enabled', 'nav_opacity', 'nav_blur']);
});

test('animation settings persist and are shared on home and project pages', function () {
    $owner = User::factory()->create();
    $settings = ['animation_enabled' => false, 'animation_opacity' => 0.45, 'animation_scale' => 0.8, 'animation_cycles' => 5, 'animation_pointer' => false, 'animation_mobile' => false];
    $this->actingAs($owner)->put(route('portfolio.profile.update'), [...portfolioProfilePayload(), ...$settings])->assertSessionHasNoErrors();
    $project = Project::factory()->for($owner)->create(['is_visible' => true]);
    foreach (['/', '/work/'.$project->slug, route('portfolio.profile.edit')] as $url) {
        $this->get($url)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('profile.animation_enabled', false)->where('profile.animation_opacity', 0.45)
            ->where('profile.animation_scale', 0.8)->where('profile.animation_cycles', 5)
            ->where('profile.animation_pointer', false)->where('profile.animation_mobile', false));
    }
    $this->put(route('portfolio.profile.update'), portfolioProfilePayload())->assertSessionHasNoErrors();
    expect($owner->profile()->firstOrFail()->animation_cycles)->toBe(5);
});

test('animation settings reject invalid ranges and switches', function () {
    $this->actingAs(User::factory()->create())->put(route('portfolio.profile.update'), [
        ...portfolioProfilePayload(), 'animation_opacity' => 2, 'animation_scale' => -1,
        'animation_cycles' => 99, 'animation_enabled' => 'yes', 'animation_mobile' => 'yes', 'animation_pointer' => 'yes',
    ])->assertSessionHasErrors(['animation_opacity', 'animation_scale', 'animation_cycles', 'animation_enabled', 'animation_mobile', 'animation_pointer']);
});

test('failed profile saves remove new uploads and preserve the existing portrait', function () {
    Storage::fake('public');
    config(['filesystems.default' => 'public']);
    $owner = User::factory()->create();
    Storage::disk('public')->put('portfolio/profile/original.jpg', 'original');
    $profile = Profile::factory()->for($owner)->create(['image' => 'portfolio/profile/original.jpg']);
    $event = 'eloquent.updating: '.Profile::class;
    Event::listen($event, fn () => throw new RuntimeException('Simulated database failure'));
    try {
        $this->withoutExceptionHandling();
        expect(fn () => $this->actingAs($owner)->put(route('portfolio.profile.update'), [
            ...portfolioProfilePayload(), 'image' => UploadedFile::fake()->image('replacement.jpg'),
        ]))->toThrow(RuntimeException::class, 'Simulated database failure');
    } finally {
        Event::forget($event);
    }
    expect($profile->fresh()->image)->toBe('portfolio/profile/original.jpg')
        ->and(Storage::disk('public')->allFiles())->toBe(['portfolio/profile/original.jpg']);
});

test('the site icon is uploaded separately from the portrait and used as the favicon', function () {
    config()->set('filesystems.default', 'public');
    Storage::fake('public');

    $user = User::factory()->create();
    $portraitPath = 'portfolio/profile/portrait.jpg';
    $oldFaviconPath = 'portfolio/favicon/old-icon.png';
    Storage::disk('public')->put($portraitPath, 'portrait');
    Storage::disk('public')->put($oldFaviconPath, 'old icon');
    Profile::factory()->for($user)->create([
        'image' => $portraitPath,
        'favicon' => $oldFaviconPath,
        'is_visible' => true,
    ]);

    $this->actingAs($user)
        ->post(route('portfolio.profile.update'), [
            ...portfolioProfilePayload(),
            '_method' => 'put',
            'favicon' => UploadedFile::fake()->image('icon.png', 192, 192)->size(20),
        ])
        ->assertRedirect(route('portfolio.profile.edit'))
        ->assertSessionHasNoErrors();

    $profile = $user->fresh()->profile;

    expect($profile->image)->toBe($portraitPath)
        ->and($profile->favicon)->not->toBeNull()
        ->and($profile->favicon)->not->toBe($oldFaviconPath);
    Storage::disk('public')->assertExists([$portraitPath, $profile->favicon]);
    Storage::disk('public')->assertMissing($oldFaviconPath);

    $this->get('/')
        ->assertSee('<link rel="icon" href="'.Storage::disk('public')->url($profile->favicon).'">', false)
        ->assertDontSee('<link rel="icon" href="'.Storage::disk('public')->url($portraitPath).'">', false);
});

test('without a site icon the favicon falls back to initials instead of the portrait', function () {
    config()->set('filesystems.default', 'public');
    Storage::fake('public');

    $user = User::factory()->create();
    $portraitPath = 'portfolio/profile/portrait.jpg';
    Storage::disk('public')->put($portraitPath, 'portrait');
    Profile::factory()->for($user)->create(['image' => $portraitPath, 'favicon' => null, 'is_visible' => true]);

    $this->get('/')
        ->assertSee('<link rel="icon" href="data:image/svg+xml;base64,', false)
        ->assertDontSee('<link rel="icon" href="'.Storage::disk('public')->url($portraitPath).'">', false);
});

test('an owner can remove the site icon without touching the portrait', function () {
    config()->set('filesystems.default', 'public');
    Storage::fake('public');

    $user = User::factory()->create();
    $portraitPath = 'portfolio/profile/portrait.jpg';
    $faviconPath = 'portfolio/favicon/icon.png';
    Storage::disk('public')->put($portraitPath, 'portrait');
    Storage::disk('public')->put($faviconPath, 'icon');
    Profile::factory()->for($user)->create(['image' => $portraitPath, 'favicon' => $faviconPath]);

    $this->actingAs($user)
        ->post(route('portfolio.profile.update'), [
            ...portfolioProfilePayload(),
            '_method' => 'put',
            'remove_favicon' => '1',
        ])
        ->assertSessionHasNoErrors();

    expect($user->fresh()->profile->favicon)->toBeNull()
        ->and($user->fresh()->profile->image)->toBe($portraitPath);
    Storage::disk('public')->assertMissing($faviconPath);
    Storage::disk('public')->assertExists($portraitPath);
});

test('site icons larger than 512 KB are rejected', function () {
    config()->set('filesystems.default', 'public');
    Storage::fake('public');

    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('portfolio.profile.update'), [
            ...portfolioProfilePayload(),
            '_method' => 'put',
            'favicon' => UploadedFile::fake()->image('huge-icon.png', 512, 512)->size(600),
        ])
        ->assertSessionHasErrors('favicon');
});

test('the dashboard stays left-to-right even after a visitor picks Arabic on the public site', function () {
    $user = User::factory()->create();
    Profile::factory()->for($user)->create(['is_visible' => true]);

    $this->actingAs($user)
        ->withUnencryptedCookie('portfolio_locale', 'ar')
        ->get(route('portfolio.profile.edit'))
        ->assertOk()
        ->assertSee('<html lang="en" dir="ltr"', false);

    $this->withUnencryptedCookie('portfolio_locale', 'ar')
        ->get('/')
        ->assertOk()
        ->assertSee('<html lang="ar" dir="rtl"', false);
});

test('the warm palette replaces the old colours but keeps the owner\'s own', function () {
    $profile = Profile::factory()->create([
        'theme_light_accent' => '#006c55',
        'theme_light_background' => '#123456',
        'nav_active_background' => '#006c55',
    ]);
    $migration = require database_path('migrations/2026_12_30_000001_warm_up_profile_palette.php');

    $migration->up();

    expect($profile->refresh())
        ->theme_light_accent->toBe('#a85412')
        ->nav_active_background->toBe('#ffb867')
        ->theme_light_background->toBe('#123456');

    $migration->down();

    expect($profile->refresh())
        ->theme_light_accent->toBe('#006c55')
        ->theme_light_background->toBe('#123456');
});
