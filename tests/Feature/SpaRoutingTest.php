<?php

test('serves the application shell on direct navigation to a recognized UI path', function (string $path) {
    $this->withoutVite();

    $this->get($path)
        ->assertOk()
        ->assertViewIs('app')
        ->assertSee('<div id="expedflow"></div>', escape: false);
})->with([
    '/', '/app', '/login', '/forgot-password', '/reset-password',
    '/app/administration/users', '/app/administration/roles', '/app/administration/statuses',
    '/app/templates', '/app/administration/audit',
]);

test('serves the UI not-found view with HTTP 404 within the application namespace', function () {
    $this->withoutVite();

    $this->get('/app/unknown/nested')->assertNotFound()->assertViewIs('app');
    $this->get('/app/administration/users/unknown')->assertNotFound()->assertViewIs('app');
});

test('keeps the SPA fallback away from reserved and unrelated paths', function () {
    $this->withoutVite();

    $this->get('/_phase-b')->assertOk()->assertViewIs('testing.phase-b');
    $this->get('/up')->assertOk()->assertDontSee('id="expedflow"', escape: false);
    $this->get('/sanctum/csrf-cookie')->assertNoContent()->assertCookie('XSRF-TOKEN');
    $this->get('/api/v1/missing')->assertNotFound()->assertJsonPath('code', 'not_found');
    $this->get('/build/missing.js')->assertNotFound()->assertDontSee('id="expedflow"', escape: false);
    $this->get('/other')->assertNotFound()->assertDontSee('id="expedflow"', escape: false);
});
