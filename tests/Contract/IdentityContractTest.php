<?php

use App\Models\User;
use cebe\openapi\Reader;
use Database\Seeders\AuthorizationSeeder;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Route;
use League\OpenAPIValidation\PSR7\OperationAddress;
use League\OpenAPIValidation\PSR7\ValidatorBuilder;
use Nyholm\Psr7\Response;
use Spatie\Permission\Models\Role;
use Tests\Support\AuthorizationHttp;
use Tests\Support\RefreshGuardedMySql;

uses(AuthorizationHttp::class, RefreshGuardedMySql::class);

test('Phase D identity contract validates real Laravel success and error responses', function () {
    $this->seed(AuthorizationSeeder::class);
    $this->identityHttp();
    $specification = base_path('tests/Fixtures/phase-d-openapi.json');
    $document = Reader::readFromJsonFile($specification);
    $this->assertTrue($document->validate(), implode(PHP_EOL, $document->getErrors()));
    $validator = (new ValidatorBuilder)->fromJsonFile($specification)->getResponseValidator();
    $user = User::factory()->create();
    $admin = User::factory()->create();
    $admin->assignRole(Role::query()->where('name', User::ADMIN_ROLE)->firstOrFail());
    $adminHeaders = ['Authorization' => 'Bearer '.$admin->createToken('Contract fixture')->plainTextToken];
    $this->freshCsrf();
    Queue::fake();

    foreach ([
        ['/api/v1/me', 'get', $this->api('GET', '/api/v1/me')->assertUnauthorized()],
        ['/api/v1/auth/login', 'post', $this->api('POST', '/api/v1/auth/login', [], browser: true)->assertStatus(419)],
        ['/api/v1/auth/login', 'post', $this->spa('POST', '/auth/login', ['email' => $user->email, 'password' => 'password'])->assertOk()],
        ['/api/v1/me', 'get', $this->spa('GET', '/me')->assertOk()],
        ['/api/v1/me/locale', 'patch', $this->spa('PATCH', '/me/locale', ['locale' => 'ru'])->assertUnprocessable()],
        ['/api/v1/me/locale', 'patch', $this->spa('PATCH', '/me/locale', ['locale' => 'ca'])->assertOk()],
        ['/api/v1/auth/logout', 'post', $this->spa('POST', '/auth/logout')->assertOk()],
        ['/api/v1/auth/token', 'post', $this->api('POST', '/api/v1/auth/token', ['email' => $user->email, 'password' => 'password', 'device_name' => 'Contract fixture'])->assertCreated()],
        ['/api/v1/auth/forgot-password', 'post', $this->api('POST', '/api/v1/auth/forgot-password', ['email' => $user->email])->assertOk()],
        ['/api/v1/users', 'get', $this->api('GET', '/api/v1/users', headers: $adminHeaders)->assertOk()],
        ['/api/v1/users/{user}', 'get', $this->api('GET', "/api/v1/users/{$user->id}", headers: $adminHeaders)->assertOk()],
        ['/api/v1/users/{user}/disable', 'post', $this->api('POST', "/api/v1/users/{$admin->id}/disable", headers: $adminHeaders)->assertConflict()],
    ] as [$path, $method, $result]) {
        $validator->validate(new OperationAddress($path, $method),
            new Response($result->getStatusCode(), $result->headers->all(), $result->getContent()));
    }
});

test('unexpected v1 errors hide all internal details even with debug configured', function () {
    config(['app.debug' => true]);
    Route::get('/api/v1/identity-test-fault', fn () => throw new RuntimeException('Synthetic diagnostic marker'));
    $this->get('/api/v1/identity-test-fault')->assertInternalServerError()->assertExactJson([
        'message' => 'An unexpected error occurred.',
        'code' => 'server_error',
    ])->assertHeaderMissing('Location');
    $this->get('/api/v1')->assertNotFound()->assertJsonMissingPath('trace');
    $this->get('/identity-test-missing')->assertNotFound()->assertHeader('Content-Type', 'text/html; charset=utf-8');
});

test('v1 preserves the status and cache policy for generic HTTP errors', function (int $status, string $code) {
    Route::get('/api/v1/identity-test-http-error', fn () => abort($status, 'Synthetic private detail'));
    $this->get('/api/v1/identity-test-http-error')->assertStatus($status)
        ->assertHeader('Cache-Control', 'no-store, private')
        ->assertJsonPath('code', $code)->assertJsonMissingPath('trace');
})->with([[400, 'bad_request'], [503, 'unavailable']]);

test('malformed v1 JSON is 400 after route and security checks and causes no business write', function (): void {
    $this->identityHttp();
    $user = User::factory()->create(['locale' => 'ca']);
    $token = $user->createToken('Contract fixture');
    $server = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'text/html', 'HTTP_ACCEPT_LANGUAGE' => 'es'];
    $origin = 'https://expedflow.example';

    $this->call('POST', $origin.'/api/v1/auth/token', server: $server, content: '{"email":')
        ->assertBadRequest()->assertHeader('Cache-Control', 'no-store, private')->assertHeaderMissing('Location')
        ->assertExactJson(['message' => 'No se ha podido procesar la solicitud.', 'code' => 'bad_request']);
    $this->call('POST', $origin.'/api/v1/auth/login', server: $server + ['HTTP_ORIGIN' => $origin], content: '{')
        ->assertStatus(419);
    $this->call('DELETE', $origin.'/api/v1/auth/token', server: $server, content: '{')
        ->assertUnauthorized();
    $this->call('DELETE', $origin.'/api/v1/auth/token',
        server: $server + ['HTTP_AUTHORIZATION' => 'Bearer '.$token->plainTextToken], content: '{')
        ->assertBadRequest()->assertExactJson(['message' => 'No s’ha pogut processar la sol·licitud.', 'code' => 'bad_request']);
    $this->assertModelExists($token->accessToken);
    $this->assertDatabaseEmpty('activity_log');

    $this->call('PUT', $origin.'/api/v1/me', server: $server, content: '{')
        ->assertMethodNotAllowed()->assertHeader('Allow', 'GET, HEAD')->assertJsonPath('code', 'method_not_allowed');
    $this->call('POST', $origin.'/api/v1/nonexistent', server: $server, content: '{')
        ->assertNotFound()->assertJsonPath('code', 'not_found');
});

test('v1 negotiates the locale for oversized requests rejected before route middleware', function (): void {
    $limit = ini_parse_quantity((string) ini_get('post_max_size'));
    $this->call('POST', 'https://expedflow.example/api/v1/auth/token', server: [
        'CONTENT_LENGTH' => (string) ($limit + 1),
        'HTTP_ACCEPT' => 'text/html',
        'HTTP_ACCEPT_LANGUAGE' => 'ca',
    ])->assertStatus(413)->assertHeader('Cache-Control', 'no-store, private')->assertHeaderMissing('Location')
        ->assertExactJson(['message' => 'La sol·licitud supera la mida permesa.', 'code' => 'payload_too_large']);
});

test('managed accounts expose effective grants across both transports and revoke stale credentials', function (): void {
    $this->seed(AuthorizationSeeder::class);
    $this->identityHttp();
    $admin = $this->authorizationBearer($this->authorizationAdmin());
    $credentials = ['email' => 'contract@example.test', 'password' => 'synthetic initial password'];
    $id = $this->api('POST', '/api/v1/users', $credentials + ['name' => 'Contract account', 'locale' => 'es',
        'role' => 'admin', 'permissions' => ['audit.view']], $admin)->assertCreated()
        ->assertJsonPath('data.active', true)->assertJsonMissingPath('data.password')->json('data.id');
    $path = "/api/v1/users/$id";
    $this->api('PATCH', $path, ['name' => 'Edited contract account', 'locale' => 'ca'], $admin)->assertOk();
    $this->api('GET', '/api/v1/users?q=contract%40example.test&sort=email&active=1', headers: $admin)
        ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $id);
    foreach (['0'.$id, '0', '9223372036854775808'] as $invalidId) {
        $this->api('GET', '/api/v1/users/'.$invalidId, headers: $admin)->assertNotFound()->assertJsonPath('code', 'not_found');
    }

    $role = $this->api('POST', '/api/v1/roles', ['name' => 'Contract reader', 'permissions' => ['clients.view']], $admin)
        ->assertCreated()->json('data.id');
    $this->api('PUT', "$path/roles", ['role_ids' => [$role]], $admin)->assertOk();
    $this->api('PUT', "/api/v1/roles/$role/permissions", ['permissions' => ['audit.view']], $admin)
        ->assertUnprocessable()->assertJsonValidationErrors('permissions');
    $token = fn () => ['Authorization' => 'Bearer '.$this->api('POST', '/api/v1/auth/token', $credentials + ['device_name' => 'Contract device'])
        ->assertCreated()->json('data.token')];

    $bearer = $token();
    $this->api('GET', '/api/v1/me', headers: $bearer)->assertOk()->assertJsonPath('data.permissions', ['clients.view']);
    $this->api('DELETE', '/api/v1/auth/token', headers: $bearer)->assertOk()->assertJsonPath('code', 'token_revoked');
    $this->api('GET', '/api/v1/me', headers: $bearer)->assertUnauthorized();
    $bearer = $token();
    $this->freshCsrf();
    $this->spa('POST', '/auth/login', $credentials)->assertOk()->assertJsonPath('data.permissions', ['clients.view']);
    $this->spa('GET', '/clients')->assertOk();
    $this->api('PUT', "/api/v1/roles/$role/permissions", ['permissions' => []], $admin)->assertOk();
    $this->spa('GET', '/clients')->assertForbidden();
    $this->api('GET', '/api/v1/clients', headers: $bearer)->assertForbidden();

    $this->api('POST', "$path/disable", headers: $admin)->assertOk()->assertJsonPath('data.active', false);
    $this->spa('GET', '/me')->assertUnauthorized();
    $this->api('GET', '/api/v1/me', headers: $bearer)->assertUnauthorized();
    $this->api('POST', "$path/enable", headers: $admin)->assertOk()->assertJsonPath('data.active', true);
    $this->api('PATCH', "$path/password", [
        'password' => 'synthetic managed password', 'password_confirmation' => 'synthetic managed password',
    ], $admin)->assertOk()->assertJsonPath('code', 'password_replaced');

    $account = User::query()->findOrFail($id);
    $recovery = Password::broker()->createToken($account);
    $this->api('POST', '/api/v1/auth/reset-password', ['token' => $recovery, 'email' => $account->email,
        'password' => 'synthetic recovered password', 'password_confirmation' => 'synthetic recovered password'])
        ->assertOk()->assertJsonPath('code', 'password_reset');
    $this->api('GET', '/api/v1/me', headers: $bearer)->assertUnauthorized();
});
