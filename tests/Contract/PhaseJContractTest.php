<?php

use App\Models\Client;
use App\Models\User;
use Carbon\CarbonImmutable;
use cebe\openapi\Reader;
use Database\Seeders\AuthorizationSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use League\OpenAPIValidation\PSR7\OperationAddress;
use League\OpenAPIValidation\PSR7\ValidatorBuilder;
use Nyholm\Psr7\Response;
use Spatie\Activitylog\Models\Activity;
use Spatie\Permission\Models\Role;
use Tests\Support\AuthorizationHttp;
use Tests\Support\RefreshGuardedMySql;

uses(AuthorizationHttp::class, RefreshGuardedMySql::class);

beforeEach(function (): void {
    $this->seed(AuthorizationSeeder::class);
    $this->identityHttp();
});

test('Phase J OpenAPI validates typed history after actor and subject deletion and keeps legacy details private', function (): void {
    $path = base_path('tests/Fixtures/phase-j-openapi.json');
    $document = Reader::readFromJsonFile($path);
    $this->assertTrue($document->validate(), implode(PHP_EOL, $document->getErrors()));
    $responses = (new ValidatorBuilder)->fromJsonFile($path)->getResponseValidator();
    $validate = function (string $template, TestResponse $response) use ($responses): TestResponse {
        $response->assertHeader('Cache-Control', 'no-store, private');
        $responses->validate(new OperationAddress('/api/v1'.$template, 'get'),
            new Response($response->getStatusCode(), $response->headers->all(), $response->getContent()));

        return $response;
    };

    $writer = User::factory()->create()->assignRole('user');
    $writes = $this->authorizationBearer($writer);
    $reads = $this->authorizationBearer($this->authorizationAdmin());
    $client = $this->api('POST', '/api/v1/clients', ['name' => 'Historical company'], $writes)->assertCreated()->json('data.id');
    $this->api('DELETE', "/api/v1/clients/$client", headers: $writes)->assertOk();
    $writer->delete();
    $entry = Activity::query()->where('event', 'client.created')->sole();
    $legacy = Activity::query()->create([
        'event' => 'client.created', 'log_name' => 'business', 'description' => 'private-legacy-description',
        'properties' => ['path' => 'private-legacy-path'], 'attribute_changes' => ['password' => 'private-legacy-secret'],
    ]);

    $api = '/api/v1/audit';
    $list = $validate('/audit', $this->api('GET', $api.'?subject_kind=client&subject_id='.$client, headers: $reads))
        ->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('data.0.event', 'client.deleted');
    $detail = $validate('/audit/{activity}', $this->api('GET', "$api/{$entry->id}", headers: $reads))
        ->assertOk()->assertJsonPath('data.actor.id', $writer->id)->assertJsonPath('data.subject.id', $client)
        ->assertJsonPath('data.actor.kind', 'user')->assertJsonPath('data.subject.kind', 'client')
        ->assertJsonPath('data.changes.name.before', null)->assertJsonPath('data.changes.name.after', 'Historical company')
        ->assertJsonMissingPath('data.properties')->assertJsonMissingPath('data.attribute_changes');
    expect($detail->json('data.created_at'))->toEndWith('Z');
    expect($list->getContent())->not->toContain('private-legacy', Client::class);
    $validate('/audit/{activity}', $this->api('GET', "$api/{$legacy->id}", headers: $reads))->assertNotFound();
    $validate('/audit', $this->api('GET', $api))->assertUnauthorized();
    $this->api('GET', "$api/999999", headers: $writes)->assertUnauthorized();
    $validate('/audit', $this->api('GET', $api.'?unknown=x', headers: $reads))->assertUnprocessable();
    foreach (['POST', 'PATCH', 'PUT', 'DELETE'] as $method) {
        $this->api($method, $api, headers: $reads)->assertMethodNotAllowed();
        $this->api($method, "$api/{$entry->id}", headers: $reads)->assertMethodNotAllowed();
    }
    expect(Activity::query()->count())->toBe(3);
});

test('audit reads require the active reserved administrator role and its persisted role grant', function (): void {
    $admin = $this->authorizationAdmin();
    $hiddenGrant = Role::create(['name' => 'Untrusted grant', 'guard_name' => 'web'])->givePermissionTo('audit.view');
    $ordinary = User::factory()->create()->assignRole('user')->givePermissionTo('audit.view');
    $roleless = User::factory()->create()->givePermissionTo('audit.view');
    $custom = User::factory()->create()->assignRole($hiddenGrant);
    $disabled = User::factory()->create(['disabled_at' => now()])->assignRole('admin');
    foreach ([$ordinary, $roleless, $custom] as $denied) {
        $headers = $this->authorizationBearer($denied);
        $this->api('GET', '/api/v1/audit/999999', headers: $headers)->assertForbidden();
    }
    $this->api('GET', '/api/v1/audit', headers: $this->authorizationBearer($disabled))->assertUnauthorized();

    $auth = $this->authorizationBearer($admin);
    $this->api('GET', '/api/v1/audit', headers: $auth)->assertOk()->assertExactJson(['data' => []]);
    $role = Role::findByName('admin', 'web');
    $role->revokePermissionTo('audit.view');
    $admin->givePermissionTo('audit.view')->assignRole($hiddenGrant);
    $this->api('GET', '/api/v1/audit/999999', headers: $auth)->assertForbidden();
    $role->givePermissionTo('audit.view');

    $this->freshCsrf();
    $this->spa('POST', '/auth/login', ['email' => $admin->email, 'password' => 'password'])->assertOk();
    $this->spa('GET', '/audit')->assertOk();
    $this->spa('GET', '/audit/999999')->assertNotFound();
});

test('UTC audit date boundaries, strict filters and the unpaginated limit are enforced', function (): void {
    $admin = $this->authorizationAdmin();
    $headers = $this->authorizationBearer($admin);
    $this->api('POST', '/api/v1/clients', ['name' => 'UTC boundary'], $headers)->assertCreated();
    $audit = DB::table('activity_log');
    $record = (array) $audit->sole();
    unset($record['id']);
    $epoch = CarbonImmutable::parse('2027-10-31 00:00:00', 'UTC')->timestamp;
    $audit->update(['created_at' => DB::raw('FROM_UNIXTIME('.($epoch - 1).')')]);
    $record['created_at'] = DB::raw('FROM_UNIXTIME('.$epoch.')');
    $included = $audit->insertGetId($record);

    $query = '/api/v1/audit?from=2027-10-31&to=2027-10-31';
    $this->api('GET', $query.'&event=client.created&category=business&actor_id='.$admin->id, headers: $headers)
        ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $included)
        ->assertJsonPath('data.0.created_at', '2027-10-31T00:00:00.000000Z');
    foreach (['?from=2027-02-29', '?subject_id=1', '?subject_kind=user', '?actor_id=-1', '?event=unknown', '?category=unknown', '?case_code=abc'] as $invalid) {
        $this->api('GET', '/api/v1/audit'.$invalid, headers: $headers)->assertUnprocessable()->assertJsonPath('code', 'invalid_filters');
    }
    foreach (['es', 'ca', 'en'] as $locale) {
        $localized = $this->authorizationBearer($this->authorizationAdmin($locale));
        $this->api('GET', '/api/v1/audit?from=2027-01-01&to=2027-04-01', headers: $localized)
            ->assertUnprocessable()->assertJsonPath('code', 'invalid_range')
            ->assertJsonPath('message', __('audit.invalid_range', locale: $locale));
    }
    $audit->insert(array_fill(0, 1000, $record));
    $this->api('GET', $query, headers: $headers)->assertUnprocessable()->assertJsonPath('code', 'narrow_filters');
});
