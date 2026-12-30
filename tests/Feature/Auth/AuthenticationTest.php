<?php

use App\Models\Profile;
use App\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Laravel\Fortify\Features;

test('login screen can be rendered', function () {
    $response = $this->get(route('login'));

    $response->assertOk();
});

test('login branding follows the visible portfolio identity', function () {
    Profile::factory()->create(['is_visible' => false, 'name_en' => 'Hidden identity', 'image' => 'private.jpg', 'theme_light_accent' => '#111111']);
    Profile::factory()->create(['is_visible' => true, 'name_en' => 'Portfolio Owner', 'name_ar' => 'صاحب الموقع', 'role_en' => 'Full Stack Developer', 'theme_light_accent' => '#a85412', 'image' => 'identity.jpg']);
    $this->get(route('login'))->assertInertia(fn (AssertableInertia $page) => $page
        ->where('siteIdentity.name_en', 'Portfolio Owner')
        ->where('siteIdentity.name_ar', 'صاحب الموقع')
        ->where('siteIdentity.role_en', 'Full Stack Developer')
        ->where('portfolioTheme.theme_light_accent', '#a85412')
        ->where('profileImageUrl', Storage::disk(config('filesystems.default'))->url('identity.jpg')));
});

test('the login screen shows only the visible works in its hall', function () {
    $profile = Profile::factory()->create(['is_visible' => true]);
    Project::factory()->for($profile->user)->create(['is_visible' => true, 'name_en' => 'Shown', 'image' => 'shown.jpg']);
    Project::factory()->for($profile->user)->create(['is_visible' => false, 'name_en' => 'Hidden']);

    $this->get(route('login'))->assertInertia(fn (AssertableInertia $page) => $page
        ->has('hall.works', 1)
        ->where('hall.works.0.name_en', 'Shown')
        ->where('hall.works.0.image_url', Storage::disk(config('filesystems.default'))->url('shown.jpg')));
    $this->get(route('home'))->assertInertia(fn (AssertableInertia $page) => $page->where('hall', null));
});

test('users can authenticate using the login screen', function () {
    $user = User::factory()->create();

    $response = $this->post(route('login.store'), [
        'email' => $user->email,
        'password' => 'password',
    ]);

    $this->assertAuthenticated();
    $response->assertRedirect(route('dashboard', absolute: false));
});

test('users with two factor enabled are redirected to two factor challenge', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    Features::twoFactorAuthentication([
        'confirm' => true,
        'confirmPassword' => true,
    ]);

    $user = User::factory()->withTwoFactor()->create();

    $response = $this->post(route('login'), [
        'email' => $user->email,
        'password' => 'password',
    ]);

    $response->assertRedirect(route('two-factor.login'));
    $response->assertSessionHas('login.id', $user->id);
    $this->assertGuest();
});

test('users can not authenticate with invalid password', function () {
    $user = User::factory()->create();

    $this->post(route('login.store'), [
        'email' => $user->email,
        'password' => 'wrong-password',
    ]);

    $this->assertGuest();
});

test('users can logout', function () {
    $user = User::factory()->create();

    $response = $this->actingAs($user)->post(route('logout'));

    $response->assertRedirect(route('home'));

    $this->assertGuest();
});

test('users are rate limited', function () {
    $user = User::factory()->create();

    RateLimiter::increment(md5('login'.implode('|', [$user->email, '127.0.0.1'])), amount: 5);

    $response = $this->post(route('login.store'), [
        'email' => $user->email,
        'password' => 'wrong-password',
    ]);

    $response->assertTooManyRequests();
});
