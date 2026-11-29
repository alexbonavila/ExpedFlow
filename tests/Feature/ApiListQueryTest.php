<?php

use App\Models\Client;
use App\Models\Expedient;
use App\Models\ExpedientType;
use App\Models\ExpedientUserPreference;
use App\Models\Status;
use App\Models\Tag;
use App\Models\Task;
use App\Models\User;
use App\Support\PermissionKey;
use Database\Seeders\AuthorizationSeeder;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Role;
use Tests\Support\CaseHttp;
use Tests\Support\RefreshGuardedMySql;

uses(CaseHttp::class, RefreshGuardedMySql::class);

test('case table filters require every tag and project only requested public tag fields', function (): void {
    $this->seed(AuthorizationSeeder::class);
    $this->identityHttp();
    $actor = $this->authorizationAdmin();
    $headers = $this->authorizationBearer($actor);
    $status = Status::factory()->create();
    $type = ExpedientType::factory()->create();
    $client = Client::factory()->create();
    $tagA = Tag::factory()->create(['name' => 'Zebra', 'color' => '#112233']);
    $tagB = Tag::factory()->create(['name' => 'Àmbar', 'color' => '#aabbcc']);
    $extra = Tag::factory()->create();
    [$both, $one, $none, $trashed] = Expedient::factory()->count(4)->create([
        'name' => 'Projecte %_!',
        'status_id' => $status->id,
        'expedient_type_id' => $type->id,
        'requester_client_id' => $client->id,
    ])->all();
    $both->tags()->attach([$tagA->id, $tagB->id, $extra->id]);
    $one->tags()->attach($tagA);
    $trashed->tags()->attach([$tagB->id, $tagA->id]);
    $trashed->delete();
    ExpedientUserPreference::factory()->for($actor)->for($both)->create(['hidden' => true]);

    $path = '/api/v1/expedients';
    $read = fn (string $uri) => $this->api('GET', $path.$uri, headers: $headers)->assertOk();

    expect($read("?tag_ids[]=$tagA->id&sort=name")->json('data.*.id'))->toBe([$both->id, $one->id]);
    $query = "?tag_ids[]=$tagA->id&tag_ids[]=$tagB->id";
    $read($query.'&q=%25_!&status_id='.$status->id.'&expedient_type_id='.$type->id.'&requester_client_id='.$client->id)
        ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $both->id)->assertJsonMissingPath('data.0.tags');
    $read($query.'&tag_ids[]=999999')->assertExactJson(['data' => []]);
    $read('/trash'.$query.'&include=tags')->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $trashed->id)
        ->assertJsonPath('data.0.tags', [
            ['id' => $tagB->id, 'name' => 'Àmbar', 'color' => '#aabbcc'],
            ['id' => $tagA->id, 'name' => 'Zebra', 'color' => '#112233'],
        ]);
    $read("/trash/$trashed->id?include=tags")->assertJsonCount(2, 'data.tags');
    $read("/$none->id?include=tags")->assertJsonPath('data.tags', [])->assertJsonMissingPath('data.hidden');
    $read("/$both->id")->assertJsonMissingPath('data.tags');
    $read("$query&include=tags")->assertJsonCount(3, 'data.0.tags');

    $this->freshCsrf();
    $this->spa('POST', '/auth/login', ['email' => $actor->email, 'password' => 'password'])->assertOk();
    $this->spa('GET', '/expedients'.$query.'&include=tags')->assertOk()->assertJsonPath('data.0.id', $both->id);
    $auditCount = DB::table('activity_log')->count();
    $tagB->delete();
    $read($query)->assertExactJson(['data' => []]);
    $read("/$both->id?include=tags")->assertJsonCount(2, 'data.tags');
    expect(DB::table('activity_log')->count())->toBe($auditCount);
});

test('tag query authorization precedes detail lookup and list criteria do not escape validation', function (): void {
    $this->seed(AuthorizationSeeder::class);
    $this->identityHttp();
    $case = Expedient::factory()->create();
    $tag = Tag::factory()->create();
    $role = Role::create(['name' => 'case reader']);
    $role->givePermissionTo([PermissionKey::ViewExpedients->value, PermissionKey::RestoreExpedients->value]);
    $reader = User::factory()->create(['locale' => 'ca'])->assignRole($role);
    $readerHeaders = $this->authorizationBearer($reader);
    $adminHeaders = $this->authorizationBearer($this->authorizationAdmin());
    $path = '/api/v1/expedients';

    $this->api('GET', $path, headers: $readerHeaders)->assertOk()->assertJsonMissingPath('data.0.tags');
    $case->tags()->attach($tag);
    foreach (["?tag_ids[]=$tag->id", '?tag_ids[]=999999', "/$case->id?include=tags", '/999999?include=tags', '/trash/999999?include=tags'] as $suffix) {
        $this->api('GET', $path.$suffix, headers: $readerHeaders)->assertForbidden()->assertJsonPath('code', 'forbidden');
    }
    foreach ([
        'tag_ids=1' => 'tag_ids',
        'tag_ids=' => 'tag_ids',
        'tag_ids[name]=1' => 'tag_ids',
        'tag_ids[]=0' => 'tag_ids.0',
        'tag_ids[]=01' => 'tag_ids.0',
        'tag_ids[]=%2B1' => 'tag_ids.0',
        'tag_ids[]=%201' => 'tag_ids.0',
        'tag_ids[]=-1' => 'tag_ids.0',
        'tag_ids[]=9223372036854775808' => 'tag_ids.0',
        'tag_ids[][]=1' => 'tag_ids.0',
        'tag_ids[]=1&tag_ids[]=1' => 'tag_ids.0',
        implode('&', array_map(fn (int $id): string => "tag_ids[]=$id", range(1, 101))) => 'tag_ids',
        'include[]=tags' => 'include',
        'include=%20tags' => 'include',
        'include=tags,pivot' => 'include',
    ] as $query => $field) {
        $this->api('GET', $path.'?'.$query, headers: $adminHeaders)->assertUnprocessable()->assertJsonValidationErrors($field);
    }
});

test('administration catalogs expose bounded literal search and deterministic unpaginated sorting', function (): void {
    $this->seed(AuthorizationSeeder::class);
    $this->identityHttp();
    $headers = $this->authorizationBearer($this->authorizationAdmin());
    $client = Client::factory()->create(['name' => 'Àmbit %_!']);
    Client::factory()->create(['name' => 'Àmbit abc']);
    $tag = Tag::factory()->create(['name' => 'Àmbit %_!']);
    $type = ExpedientType::factory()->create(['name' => 'Àmbit %_!']);
    $role = Role::create(['name' => 'Àmbit %_!']);
    $first = User::factory()->create(['name' => 'Àmbit', 'email' => 'first@example.test']);
    $second = User::factory()->create(['name' => 'Àmbit', 'email' => 'second@example.test']);
    $disabled = User::factory()->create(['name' => 'Àmbit', 'email' => 'disabled@example.test', 'disabled_at' => now()]);
    $read = fn (string $uri) => $this->api('GET', '/api/v1/'.$uri, headers: $headers)->assertOk();

    foreach (['clients' => $client, 'tags' => $tag, 'expedient-types' => $type, 'roles' => $role] as $endpoint => $row) {
        $read($endpoint.'?q=%C3%80mbit%20%25_!&sort=name&direction=desc&page=2')
            ->assertJsonCount(1)->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $row->id);
        $this->api('GET', "/api/v1/$endpoint?sort=private_column&direction=sideways&q[]=invalid", headers: $headers)
            ->assertUnprocessable()->assertJsonValidationErrors(['sort', 'direction', 'q']);
    }
    $read('expedient-types?q='.$type->code.'&sort=code')->assertJsonFragment(['id' => $type->id, 'code' => $type->code]);
    expect($read('users?q=%C3%80mbit&sort=name&direction=desc&active=1')->json('data.*.id'))->toBe([$first->id, $second->id]);
    expect($read('users?q=example.test&sort=email&active=0')->json('data.*.id'))->toBe([$disabled->id]);
    $this->api('GET', '/api/v1/users?active=true', headers: $headers)->assertUnprocessable()->assertJsonValidationErrors('active');
    $this->api('GET', '/api/v1/users?q=first', headers: $this->authorizationBearer($first))->assertForbidden();
});

test('representative v1 reads maintain their query counts as unpaginated results grow', function (): void {
    $this->seed(AuthorizationSeeder::class);
    $this->identityHttp();
    $admin = $this->authorizationAdmin();
    $headers = $this->authorizationBearer($admin);
    $tag = Tag::factory()->create(['name' => 'Budget tag', 'color' => '#2468AC']);
    $caseFields = [
        'name' => 'Budget case',
        'expedient_type_id' => ExpedientType::factory()->create(['name' => 'Budget type', 'code' => '05'])->id,
        'requester_client_id' => Client::factory()->create(['name' => 'Primary requester'])->id,
        'status_id' => Status::factory()->create(['name' => 'Budget status'])->id,
    ];
    $parent = Expedient::factory()->hasAttached($tag)->create($caseFields);
    $seed = function (int $start, int $end) use ($caseFields, $tag, $parent, $admin, $headers): void {
        for ($position = $start; $position <= $end; $position++) {
            if ($position > 1) {
                Expedient::factory()->hasAttached($tag)->create($caseFields + ['column_position' => 100_000 + $position]);
            }
            Task::factory()->hasAttached($admin, relationship: 'assignees')->create([
                'expedient_id' => $parent->id,
                'status_id' => $parent->status_id,
                'name' => 'Budget task',
                'position' => $position,
                'scheduled_date' => '2028-02-29',
            ]);
            $this->api('POST', '/api/v1/clients', ['name' => sprintf('Budget client %02d', $position)], $headers)->assertCreated();
        }
    };
    $seed(1, 1);
    $task = $parent->tasks()->sole();
    $today = now('UTC')->toDateString();
    $measure = function (int $rows) use ($parent, $task, $tag, $headers, $today): array {
        $operations = [
            'Cases' => ['/expedients', 'data', $rows],
            'Cases with tag filter' => ["/expedients?tag_ids[]=$tag->id", 'data', $rows],
            'Cases with filter and tag projection' => ["/expedients?tag_ids[]=$tag->id&include=tags", 'data', $rows],
            'Clients' => ['/clients?q=Budget%20client&sort=name', 'data', $rows],
            'Board' => ['/expedients/board', 'data.0.expedients', $rows],
            'Calendar' => ['/calendar/tasks?from=2028-02-29&to=2028-02-29', 'data', $rows],
            'Task list' => ["/expedients/$parent->id/tasks", 'data', $rows],
            'Task detail' => ["/tasks/$task->id", null, 1],
            'Audit range' => ["/audit?from=$today&to=$today&event=client.created", 'data', $rows],
        ];
        $metrics = [];
        foreach ($operations as $label => [$url, $field, $expected]) {
            DB::enableQueryLog();
            DB::flushQueryLog();
            try {
                $response = $this->api('GET', '/api/v1'.$url, headers: $headers)->assertOk();
                if ($field === null) {
                    $response->assertJsonPath('data.id', $task->id);
                } else {
                    $response->assertJsonCount($expected, $field);
                }
                $selects = array_filter(DB::getQueryLog(), fn (array $entry): bool => str_starts_with($entry['query'], 'select'));
                $metrics[$label] = [count($selects), strlen($response->getContent())];
            } finally {
                DB::disableQueryLog();
                DB::flushQueryLog();
            }
        }

        return $metrics;
    };

    $small = $measure(1);
    $seed(2, 25);
    $large = $measure(25);
    foreach ($small as $label => [$queries, $bytes]) {
        expect($large[$label][0])->toBe($queries, $label);
        if ($label !== 'Task detail') {
            expect($large[$label][1])->toBeGreaterThan($bytes, $label);
        }
    }
    expect($large['Cases with tag filter'][0])->toBe($large['Cases'][0] + 1)
        ->and($large['Cases with filter and tag projection'][0])->toBe($large['Cases with tag filter'][0] + 1)
        ->and($large['Cases with filter and tag projection'][1])->toBeGreaterThan($large['Cases with tag filter'][1]);
});
