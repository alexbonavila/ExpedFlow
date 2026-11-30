<?php

use App\Models\Client;
use App\Models\Expedient;
use App\Models\ExpedientSequence;
use App\Models\ExpedientType;
use App\Models\Status;
use App\Models\Tag;
use App\Models\Task;
use App\Models\TaskTemplate;
use App\Models\TaskTemplateChecklistItem;
use App\Models\User;
use App\Notifications\PasswordRecoveryLink;
use App\Support\AuthorizationCatalog;
use App\Support\PermissionKey;
use Database\Seeders\AuthorizationSeeder;
use Database\Seeders\StatusSeeder;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Spatie\Permission\Models\Role;
use Tests\Support\TestingDatabase;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';

try {
    $app->make(Kernel::class)->bootstrap();
    TestingDatabase::assertSafe($app);
    $action = $argv[1] ?? '';
    $identifier = $argv[2] ?? '';
    if (! preg_match('/\A[a-f0-9]{24}\z/', $identifier)) {
        throw new RuntimeException('Invalid browser fixture identifier.');
    }

    $email = 'phase-l-'.$identifier.'@example.test';
    $scope = 'phase-m-'.$identifier;
    $reader = $scope.'-reader';
    $creator = $scope.'-case-creator';
    $reorder = $scope.'-kanban-reorder';
    if (in_array($action, ['create', 'create-admin', 'create-ordinary', 'create-reader', 'create-case-creator', 'create-kanban-reorder'], true)) {
        $password = (string) stream_get_contents(STDIN);
        if (! preg_match('/\A[a-zA-Z0-9_-]{24,72}\z/', $password)) {
            throw new RuntimeException('Invalid synthetic fixture credential.');
        }
        withFixtureLock(function () use ($app): void {
            if (! DB::table('seeded_catalogs')->where('catalog', 'authorization_v1')->exists()) {
                $app->make(AuthorizationSeeder::class)->setContainer($app)->__invoke();
            }
            if (! DB::table('seeded_catalogs')->where('catalog', 'initial_statuses')->exists()) {
                $app->make(StatusSeeder::class)->setContainer($app)->__invoke();
            }
        });
        $id = DB::transaction(function () use ($email, $identifier, $password, $action, $reader, $creator, $reorder): int {
            $user = User::factory()->create([
                'email' => $email,
                'name' => 'Browser '.substr($identifier, 0, 8),
                'password' => $password,
                'locale' => 'en',
            ]);
            match ($action) {
                'create-admin' => $user->assignRole(User::ADMIN_ROLE),
                'create-kanban-reorder' => $user->assignRole(Role::create(['name' => $reorder, 'guard_name' => AuthorizationCatalog::GUARD])
                    ->givePermissionTo([PermissionKey::ViewExpedients->value, PermissionKey::ManagePersonalKanban->value, PermissionKey::ViewTasks->value, PermissionKey::ReorderTasks->value, PermissionKey::ViewStatuses->value])),
                'create-ordinary' => $user->assignRole(AuthorizationCatalog::ORDINARY_ROLE),
                'create-case-creator' => $user->assignRole(Role::create(['name' => $creator, 'guard_name' => AuthorizationCatalog::GUARD])
                    ->givePermissionTo([PermissionKey::CreateExpedients->value, PermissionKey::ViewClients->value, PermissionKey::ViewExpedientTypes->value, PermissionKey::ViewStatuses->value])),
                'create-reader' => $user->assignRole(Role::create(['name' => $reader, 'guard_name' => AuthorizationCatalog::GUARD])
                    ->givePermissionTo([PermissionKey::ViewExpedientTypes->value, PermissionKey::ViewTaskTemplates->value, PermissionKey::ViewStatuses->value])),
                default => null,
            };

            return (int) $user->getKey();
        });
        fwrite(STDOUT, (string) $id);

        exit(0);
    }

    $user = User::query()->where('email', $email)->firstOrFail();
    if (in_array($action, ['type', 'type-blueprint', 'type-checklist'], true)) {
        withFixtureLock(function () use ($scope, $action): void {
            $type = fixtureType($scope.'-type');
            if ($action === 'type') {
                return;
            }
            $template = TaskTemplate::factory()->create(['expedient_type_id' => $type->id, 'name' => 'First blueprint', 'position' => 1]);
            if ($action === 'type-checklist') {
                TaskTemplateChecklistItem::factory()->create(['task_template_id' => $template->id, 'name' => 'First step', 'position' => 1]);
            }
        });

        exit(0);
    }

    if (in_array($action, ['phase-n-list', 'phase-o-board'], true)) {
        withFixtureLock(function () use ($scope, $action): void {
            $type = fixtureType($scope.'-n-list-type');
            $client = Client::factory()->create(['name' => $scope.'-n-list-client']);
            $status = Status::query()->orderBy('position')->firstOrFail();
            $occupied = ExpedientSequence::query()->where('year', '>=', 9000)->pluck('year')->all();
            $year = collect(range(9999, 9000))->first(fn (int $year): bool => ! in_array($year, $occupied, true));
            if ($year === null) {
                throw new RuntimeException('No isolated year was available for the case list fixture.');
            }
            $board = $action === 'phase-o-board';
            $count = $board ? 3 : 11;
            $lastPosition = $board ? Expedient::query()->where('status_id', $status->id)->max('column_position') : null;
            $sequence = ExpedientSequence::factory()->create(['year' => $year, 'last_number' => $count]);
            for ($number = 1; $number <= $count; $number++) {
                $name = $number === 11 ? '='.$scope.'-n-formula' : $scope.'-n-list-'.$number;
                Expedient::factory()->for($type, 'type')->for($client, 'requester')->for($status)->create([
                    'year' => $sequence->year, 'sequence_number' => $number, 'name' => $name,
                    ...($board ? ['column_position' => (int) $lastPosition + $number] : []),
                ]);
            }
        });

        exit(0);
    }

    if ($action === 'calendar-grants') {
        $grants = [PermissionKey::ViewExpedients->value, PermissionKey::ViewTasks->value, PermissionKey::ViewCalendar->value];
        $missing = trim((string) stream_get_contents(STDIN));
        if ($missing !== '' && ! in_array($missing, $grants, true)) {
            throw new RuntimeException('Invalid calendar fixture grant.');
        }
        $role = Role::findOrCreate($scope.'-calendar', AuthorizationCatalog::GUARD);
        $role->syncPermissions(array_values(array_diff($grants, [$missing])));
        $user->assignRole($role);

        exit(0);
    }

    if ($action === 'calendar-tasks') {
        $peerScope = trim((string) stream_get_contents(STDIN));
        if (! preg_match('/\Aphase-m-([a-f0-9]{24})\z/', $peerScope, $matches)) {
            throw new RuntimeException('Invalid calendar fixture peer.');
        }
        $peer = User::query()->where('email', 'phase-l-'.$matches[1].'@example.test')->sole();
        DB::transaction(function () use ($user, $peer, $scope): void {
            $active = Expedient::query()->where('name', $scope.'-n-list-1')->sole();
            $deleted = Expedient::query()->where('name', $scope.'-n-list-2')->sole();
            $records = [
                ['Personal all day', '2028-02-29', null, [$user->id]],
                ['Peer only', '2028-02-29', '12:30:00', [$peer->id]],
                ['Shared midnight', '2028-02-29', '00:00:00', [$user->id, $peer->id]],
                ['Unassigned calendar task', '2028-02-29', null, []],
                ['Undated calendar task', null, null, [$user->id]],
                ['Trashed calendar task', '2028-02-29', null, [$user->id]],
                ['Deleted parent calendar task', '2028-02-29', null, [$user->id]],
                ['DST gap calendar task', '2028-03-26', '02:30:00', [$user->id]],
                ['Year boundary calendar task', '2029-01-01', '23:59:00', [$user->id]],
            ];
            foreach ($records as $index => [$name, $date, $time, $assignees]) {
                $case = $index === 6 ? $deleted : $active;
                $task = Task::factory()->for($case)->for($case->status)->create([
                    'name' => $name, 'scheduled_date' => $date, 'scheduled_time' => $time, 'position' => $index + 1,
                ]);
                $task->assignees()->attach($assignees);
                if ($index === 5) {
                    $task->delete();
                }
            }
            $deleted->delete();
        });

        exit(0);
    }

    if ($action === 'catalog-add') {
        $status = Status::query()->where('name', $scope.'-status-edited')->sole();
        Status::factory()->create(['name' => $scope.'-status-stale', 'position' => Status::query()->max('position') + 1]);
        withFixtureLock(function () use ($scope, $status): void {
            $type = fixtureType($scope.'-reference-type');
            $client = Client::factory()->create(['name' => $scope.'-client']);
            $case = Expedient::factory()->for($type, 'type')->for($client, 'requester')
                ->for($status)->create(['name' => $scope.'-reference']);
            $case->delete();
        });

        exit(0);
    }

    if ($action === 'catalog-lock') {
        withFixtureLock(function (): void {
            fwrite(STDOUT, 'ready');
            fflush(STDOUT);
            stream_get_contents(STDIN);
        }, 'expedflow_test_spa_status_catalog');

        exit(0);
    }

    if ($action === 'catalog-clean') {
        DB::transaction(fn () => deleteFixtureCatalog($scope));

        exit(0);
    }

    if ($action === 'revoke-reader') {
        $role = AuthorizationCatalog::roles()->where('name', $reader)->sole();
        if (! $user->hasRole($role)) {
            throw new RuntimeException('The synthetic role does not belong to this account.');
        }
        $role->syncPermissions([PermissionKey::ViewExpedientTypes->value]);

        exit(0);
    }

    if ($action === 'reset-link') {
        $token = Password::broker()->createToken($user);
        $mail = (new PasswordRecoveryLink('https://expedflow.example.test', $token))->toMail($user);
        $url = parse_url((string) $mail->actionUrl, PHP_URL_FRAGMENT);
        if (! is_string($url)) {
            throw new RuntimeException('The test notification did not include a reset fragment.');
        }
        fwrite(STDOUT, $url);

        exit(0);
    }

    if ($action !== 'expire' && $action !== 'delete') {
        throw new RuntimeException('Unknown browser fixture action.');
    }

    if ($action === 'expire') {
        DB::table('sessions')->where('user_id', $user->getKey())->delete();

        exit(0);
    }

    DB::transaction(function () use ($user, $scope, $creator, $reorder): void {
        $prefix = $scope.'-n-%';
        $cases = Expedient::withTrashed()->where('name', 'like', $prefix)->orWhere('name', 'like', '='.$prefix)->get();
        $listYears = $cases->filter(fn (Expedient $case): bool => $case->year >= 9000)->pluck('year')->unique();
        $cases->each->forceDelete();
        ExpedientSequence::query()->whereIn('year', $listYears)->delete();
        Client::query()->where('name', 'like', $prefix)->delete();
        Tag::query()->where('name', 'like', $prefix)->delete();
        ExpedientType::query()->where('name', 'like', $prefix)->delete();
        DB::table('incidents')->where('user_id', $user->getKey())->delete();
        deleteFixtureCatalog($scope);
        $managed = User::query()->where('email', $scope.'@example.test')->first();
        if ($managed !== null) {
            deleteFixtureAccount($managed);
        }
        foreach (AuthorizationCatalog::roles()->whereIn('name', [$scope.'-reader', $creator, $reorder, $scope.'-role', $scope.'-role-edited', $scope.'-calendar'])->get() as $role) {
            $role->delete();
        }
        deleteFixtureAccount($user);
    });
} catch (Throwable) {
    fwrite(STDERR, "The guarded browser fixture operation failed.\n");
    exit(1);
}

function withFixtureLock(Closure $callback, string $lock = 'expedflow_test_spa_fixture'): void
{
    $result = DB::selectOne('SELECT GET_LOCK(?, 15) AS acquired', [$lock]);
    if ((int) ($result->acquired ?? 0) !== 1) {
        throw new RuntimeException('The browser fixture lock could not be acquired.');
    }
    try {
        $callback();
    } finally {
        DB::selectOne('SELECT RELEASE_LOCK(?)', [$lock]);
    }
}

function fixtureType(string $name): ExpedientType
{
    $existing = ExpedientType::query()->pluck('code')->all();
    for ($index = 0; $index < 100; $index++) {
        $code = sprintf('%02d', $index);
        if (! in_array($code, $existing, true)) {
            return ExpedientType::factory()->create(['name' => $name, 'code' => $code]);
        }
    }

    throw new RuntimeException('No case type code was available for the synthetic fixture.');
}

function deleteFixtureAccount(User $user): void
{
    DB::table('sessions')->where('user_id', $user->getKey())->delete();
    Password::broker()->deleteToken($user);
    DB::table('activity_log')->where('causer_type', $user->getMorphClass())->where('causer_id', $user->getKey())->delete();
    DB::table('activity_log')->where('subject_type', $user->getMorphClass())->where('subject_id', $user->getKey())->delete();
    $user->delete();
}

function deleteFixtureCatalog(string $scope): void
{
    $case = Expedient::withTrashed()->where('name', $scope.'-reference')->first();
    if ($case !== null) {
        $year = $case->year;
        $case->forceDelete();
        DB::table('expedient_sequences')->where('year', $year)->delete();
    }
    Client::query()->where('name', $scope.'-client')->delete();
    $types = ExpedientType::query()->whereIn('name', [$scope.'-type', $scope.'-reference-type']);
    TaskTemplate::query()->whereIn('expedient_type_id', (clone $types)->select('id'))->delete();
    $types->delete();
    Status::query()->whereIn('name', [$scope.'-status', $scope.'-status-edited', $scope.'-status-other', $scope.'-status-stale'])->delete();
}
