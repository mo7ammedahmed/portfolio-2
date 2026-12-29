<?php

use App\Models\PageView;
use App\Models\Profile;
use App\Models\User;
use App\Models\VisitorSession;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

function analyticsPayload(array $overrides = []): array
{
    return [
        'event' => 'start',
        'session_id' => '0198a112-e1ac-7173-a958-7cfa9bd44e1a',
        'page_id' => '0198a112-e1ac-7173-a958-7cfa9bd44e1b',
        'path' => '/#home',
        'title' => 'Portfolio',
        'referrer' => 'https://example.com/article',
        'duration_seconds' => 0,
        'page_duration_seconds' => 0,
        'language' => 'en-US',
        'timezone' => 'Asia/Riyadh',
        'screen_width' => 1440,
        'screen_height' => 900,
        ...$overrides,
    ];
}

test('the collector creates an anonymous visitor session and page view', function () {
    $profile = Profile::factory()->create();

    $this->withHeader(
        'User-Agent',
        'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/126.0',
    )
        ->postJson(route('analytics.collect'), analyticsPayload())
        ->assertAccepted()
        ->assertJson(['accepted' => true]);

    $session = VisitorSession::query()->firstOrFail();

    expect($session->profile_id)->toBe($profile->id)
        ->and($session->visitor_hash)->toHaveLength(64)
        ->and($session->visitor_hash)->not->toContain('127.0.0.1')
        ->and($session->browser)->toBe('Chrome')
        ->and($session->platform)->toBe('Windows')
        ->and($session->page_views_count)->toBe(1);

    expect(PageView::query()->firstOrFail()->path)->toBe('/#home');
});

test('heartbeats update session and page attention time without duplicating views', function () {
    Profile::factory()->create();

    $this->postJson(route('analytics.collect'), analyticsPayload())
        ->assertAccepted();

    $this->postJson(route('analytics.collect'), analyticsPayload([
        'event' => 'heartbeat',
        'duration_seconds' => 74,
        'page_duration_seconds' => 64,
    ]))->assertAccepted();

    expect(VisitorSession::query()->sole()->duration_seconds)->toBe(74)
        ->and(VisitorSession::query()->sole()->page_views_count)->toBe(1)
        ->and(PageView::query()->sole()->duration_seconds)->toBe(64);
});

test('the dashboard exposes traffic summaries and recent sessions to the owner', function () {
    $user = User::factory()->create();
    $profile = Profile::factory()->for($user)->create();
    VisitorSession::query()->create([
        'profile_id' => $profile->id,
        'session_uuid' => '0198a112-e1ac-7173-a958-7cfa9bd44e2a',
        'visitor_hash' => str_repeat('a', 64),
        'started_at' => now(),
        'last_seen_at' => now(),
        'duration_seconds' => 95,
        'page_views_count' => 2,
        'landing_page' => '/',
        'last_page' => '/#work',
        'browser' => 'Chrome',
        'platform' => 'Windows',
        'device_type' => 'Desktop',
        'screen_width' => 1440,
        'screen_height' => 900,
    ]);

    $this->actingAs($user)
        ->get(route('dashboard'))
        ->assertOk()
        ->assertInertia(fn (Assert $page): Assert => $page
            ->component('dashboard')
            ->where('analytics.summary.visitors', 1)
            ->where('analytics.summary.sessions', 1)
            ->where('analytics.summary.pageViews', 2)
            ->where('analytics.summary.averageDuration', 95)
            ->has('analytics.daily', 14)
            ->has('analytics.recentVisitors', 1));
});

test('the analytics page exposes detailed period-scoped insights to the owner', function () {
    $user = User::factory()->create();
    $profile = Profile::factory()->for($user)->create();
    $session = VisitorSession::query()->create([
        'profile_id' => $profile->id,
        'session_uuid' => '0198a112-e1ac-7173-a958-7cfa9bd44e3a',
        'visitor_hash' => str_repeat('b', 64),
        'started_at' => now(),
        'last_seen_at' => now(),
        'duration_seconds' => 125,
        'page_views_count' => 2,
        'landing_page' => '/#home',
        'last_page' => '/#work',
        'utm_source' => 'newsletter',
        'utm_campaign' => 'portfolio-launch',
        'browser' => 'Chrome',
        'platform' => 'Android',
        'device_type' => 'Mobile',
        'language' => 'en-US',
        'timezone' => 'Asia/Riyadh',
        'screen_width' => 390,
        'screen_height' => 844,
    ]);
    PageView::query()->create([
        'visitor_session_id' => $session->id,
        'page_uuid' => '0198a112-e1ac-7173-a958-7cfa9bd44e3b',
        'path' => '/#work',
        'title' => 'Portfolio work',
        'entered_at' => now(),
        'left_at' => now(),
        'duration_seconds' => 80,
    ]);

    $otherProfile = Profile::factory()->create();
    VisitorSession::query()->create([
        'profile_id' => $otherProfile->id,
        'session_uuid' => '0198a112-e1ac-7173-a958-7cfa9bd44e4a',
        'visitor_hash' => str_repeat('c', 64),
        'started_at' => now(),
        'last_seen_at' => now(),
        'duration_seconds' => 300,
        'page_views_count' => 5,
        'landing_page' => '/private',
        'last_page' => '/private',
    ]);

    $this->actingAs($user)
        ->get(route('portfolio.analytics', ['period' => 7]))
        ->assertOk()
        ->assertInertia(fn (Assert $page): Assert => $page
            ->component('admin/analytics/index')
            ->where('hasProfile', true)
            ->where('filters.period', 7)
            ->has('analytics.daily', 7)
            ->where('analytics.summary.visitors.value', 1)
            ->where('analytics.summary.sessions.value', 1)
            ->where('analytics.summary.pageViews.value', 1)
            ->where('analytics.summary.averageDuration.value', 125)
            ->where('analytics.summary.bounceRate.value', 0)
            ->where('analytics.sources.0.label', 'newsletter')
            ->where('analytics.devices.0.label', 'Mobile')
            ->where('analytics.topPages.0.path', '/#work')
            ->where('analytics.recentSessions.0.visitor', 'BBBBBBBB')
            ->missing('analytics.recentSessions.0.visitor_hash')
            ->has('analytics.recentSessions', 1));
});

test('analytics periods are allowlisted and analytics require authentication', function () {
    $user = User::factory()->create();
    Profile::factory()->for($user)->create();

    $this->get(route('portfolio.analytics'))
        ->assertRedirect(route('login'));

    $this->actingAs($user)
        ->get(route('portfolio.analytics', ['period' => 999]))
        ->assertOk()
        ->assertInertia(fn (Assert $page): Assert => $page
            ->component('admin/analytics/index')
            ->where('filters.period', 30)
            ->has('analytics.daily', 30));
});

test('analytics show an empty state before a portfolio profile exists', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->get(route('portfolio.analytics'))
        ->assertOk()
        ->assertInertia(fn (Assert $page): Assert => $page
            ->component('admin/analytics/index')
            ->where('hasProfile', false)
            ->where('analytics.summary.visitors.value', 0)
            ->has('analytics.recentSessions', 0));
});

test('the web app manifest uses the saved portfolio theme', function () {
    Profile::factory()->create([
        'name_en' => 'Mohammed Ahmed',
        'theme_dark_accent' => '#ff5b35',
        'theme_dark_background' => '#101010',
        'theme_light_background' => '#f7f3ea',
    ]);

    $this->get(route('pwa.manifest'))
        ->assertOk()
        ->assertHeader('Content-Type', 'application/manifest+json')
        ->assertJson([
            'short_name' => 'Mohammed Ahmed',
            'theme_color' => '#ff5b35',
            'background_color' => '#101010',
            'display' => 'standalone',
        ]);
});

test('opening pages records nothing until the browser reports the visit', function () {
    Profile::factory()->create();

    $this->get(route('home'))->assertOk();
    $this->get(route('login'))->assertOk();
    $this->get(route('pwa.manifest'))->assertOk();
    $this->get(route('password.reset', ['token' => 'secret-token']))->assertOk();

    expect(VisitorSession::query()->count())->toBe(0)
        ->and(PageView::query()->count())->toBe(0);
});

test('signed in users are not counted as visitors', function () {
    $user = User::factory()->create();
    Profile::factory()->for($user)->create();

    $this->actingAs($user)
        ->postJson(route('analytics.collect'), analyticsPayload())
        ->assertNoContent();

    expect(VisitorSession::query()->count())->toBe(0);
});

test('bots are not counted as visitors', function (string $agent, int $sessions) {
    Profile::factory()->create();

    $this->withHeader('User-Agent', $agent)
        ->postJson(route('analytics.collect'), analyticsPayload())
        ->assertSuccessful();

    expect(VisitorSession::query()->count())->toBe($sessions);
})->with([
    'search engine' => ['Mozilla/5.0 (compatible; Googlebot/2.1)', 0],
    'headless browser' => ['Mozilla/5.0 HeadlessChrome/126.0', 0],
    'no agent' => ['', 0],
    'a phone named CUBOT' => ['Mozilla/5.0 (Linux; Android 13; CUBOT P80) Chrome/126.0 Mobile', 1],
]);

test('only public pages can be recorded', function (string $path, bool $accepted) {
    Profile::factory()->create();

    $response = $this->postJson(route('analytics.collect'), analyticsPayload(['path' => $path]));

    $accepted ? $response->assertAccepted() : $response->assertJsonValidationErrors('path');
})->with([
    ['/', true],
    ['/work/aether-school-os', true],
    ['/login', false],
    ['/reset-password/secret-token', false],
    ['/dashboard', false],
]);

test('rows of the old server-side counter are left out of every number', function () {
    $user = User::factory()->create();
    $profile = Profile::factory()->for($user)->create();
    $session = VisitorSession::query()->create([
        'profile_id' => $profile->id,
        'session_uuid' => (string) Str::uuid(),
        'visitor_hash' => str_repeat('d', 64),
        'started_at' => now(),
        'last_seen_at' => now(),
        'landing_page' => '/login',
        'page_views_count' => 1,
    ]);
    PageView::query()->create([
        'visitor_session_id' => $session->id,
        'page_uuid' => (string) Str::uuid(),
        'path' => '/login',
        'entered_at' => now(),
    ]);

    $this->actingAs($user)
        ->get(route('dashboard'))
        ->assertInertia(fn (Assert $page): Assert => $page
            ->where('analytics.summary.visitors', 0)
            ->where('analytics.summary.sessions', 0)
            ->where('analytics.summary.pageViews', 0)
            ->where('analytics.daily.13.sessions', 0)
            ->where('analytics.daily.13.pageViews', 0)
            ->has('analytics.topPages', 0)
            ->has('analytics.recentVisitors', 0));

    $this->get(route('portfolio.analytics'))
        ->assertInertia(fn (Assert $page): Assert => $page
            ->where('analytics.summary.sessions.value', 0)
            ->where('analytics.summary.pageViews.value', 0)
            ->has('analytics.topPages', 0)
            ->has('analytics.recentSessions', 0));

    expect($this->getJson(route('portfolio.analytics.page-views'))->collect()->sum('count'))->toBe(0);
});

test('growth is not reported when there is no earlier period', function () {
    $user = User::factory()->create();
    Profile::factory()->for($user)->create();
    $this->postJson(route('analytics.collect'), analyticsPayload())->assertAccepted();

    $this->actingAs($user)
        ->get(route('portfolio.analytics'))
        ->assertInertia(fn (Assert $page): Assert => $page
            ->where('analytics.summary.sessions.value', 1)
            ->where('analytics.summary.sessions.change', null));
});

test('visitors behind the tunnel are told apart by their own address', function () {
    Profile::factory()->create();

    foreach (['203.0.113.7' => '1', '203.0.113.8' => '2'] as $address => $digit) {
        $this->withServerVariables(['REMOTE_ADDR' => '127.0.0.1'])
            ->withHeader('X-Forwarded-For', $address)
            ->postJson(route('analytics.collect'), analyticsPayload([
                'session_id' => "0198a112-e1ac-7173-a958-7cfa9bd44e5{$digit}",
                'page_id' => "0198a112-e1ac-7173-a958-7cfa9bd44e6{$digit}",
            ]))
            ->assertAccepted();
    }

    expect(VisitorSession::query()->distinct()->count('visitor_hash'))->toBe(2);
});

test('forwarded addresses and hosts from strangers are ignored', function () {
    $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.9'])
        ->withHeaders(['X-Forwarded-For' => '203.0.113.7', 'X-Forwarded-Host' => 'evil.example'])
        ->get(route('home'));

    expect(request()->ip())->toBe('198.51.100.9')
        ->and(request()->getHost())->not->toBe('evil.example');
});
