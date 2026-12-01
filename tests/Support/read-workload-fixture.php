<?php

use App\Models\Client;
use App\Models\Expedient;
use App\Models\ExpedientSequence;
use App\Models\ExpedientType;
use App\Models\ExpedientUserPreference;
use App\Models\Status;
use App\Models\Tag;
use App\Models\Task;
use App\Models\TaskChecklistItem;
use App\Models\TaskComment;
use App\Models\User;
use App\Support\AuthorizationCatalog;
use Database\Seeders\AuthorizationSeeder;
use Database\Seeders\StatusSeeder;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Tests\Support\TestingDatabase;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';

try {
    $app->make(Kernel::class)->bootstrap();
    TestingDatabase::assertSafe($app);
    $mode = $argv[1] ?? '';
    $scope = $argv[2] ?? '';
    if (! preg_match('/\Aqread-[a-f0-9]{24}\z/', $scope) || ! in_array($mode, ['seed', 'clean'], true)) {
        throw new RuntimeException('Invalid synthetic workload fixture input.');
    }

    if ($mode === 'clean') {
        DB::transaction(function () use ($scope): void {
            $prefix = $scope.'-%';
            $cases = Expedient::withTrashed()->where('name', 'like', $prefix)->get();
            $years = $cases->pluck('year')->unique();
            $cases->each->forceDelete();
            ExpedientSequence::query()->whereIn('year', $years)->delete();
            Tag::query()->where('name', 'like', $prefix)->delete();
            ExpedientType::query()->where('name', 'like', $prefix)->delete();
            Client::query()->where('name', 'like', $prefix)->delete();
            foreach (User::query()->where('email', 'like', $prefix)->get() as $user) {
                DB::table('sessions')->where('user_id', $user->id)->delete();
                DB::table('activity_log')->where('causer_type', $user->getMorphClass())->where('causer_id', $user->id)->delete();
                $user->tokens()->delete();
                $user->delete();
            }
        });
        exit(0);
    }

    $fixture = DB::transaction(function () use ($app, $scope): array {
        if (User::query()->where('email', 'like', $scope.'-%')->exists()) {
            throw new RuntimeException('Synthetic workload scope is already in use.');
        }
        if (! DB::table('seeded_catalogs')->where('catalog', 'authorization_v1')->exists()) {
            $app->make(AuthorizationSeeder::class)->setContainer($app)->__invoke();
        }
        if (! DB::table('seeded_catalogs')->where('catalog', 'initial_statuses')->exists()) {
            $app->make(StatusSeeder::class)->setContainer($app)->__invoke();
        }

        $accounts = [];
        for ($index = 0; $index < 4; $index++) {
            $password = bin2hex(random_bytes(24));
            $account = User::factory()->create([
                'name' => "$scope-actor-$index",
                'email' => "$scope-actor-$index@example.test",
                'password' => $password,
                'locale' => 'en',
            ]);
            $account->assignRole($index === 3 ? User::ADMIN_ROLE : AuthorizationCatalog::ORDINARY_ROLE);
            $accounts[] = ['id' => $account->id, 'email' => $account->email, 'password' => $password];
        }

        $statuses = Status::query()->orderBy('position')->limit(6)->get()->values();
        $usedCodes = ExpedientType::query()->pluck('code')->all();
        $availableCodes = array_values(array_diff(array_map(fn (int $number): string => sprintf('%02d', $number), range(0, 99)), $usedCodes));
        $takenYears = ExpedientSequence::query()->where('year', '>=', 9000)->pluck('year')->all();
        $years = array_values(array_diff(range(9999, 9000), $takenYears));
        if ($statuses->count() !== 6 || count($availableCodes) < 12 || $years === []) {
            throw new RuntimeException('Insufficient synthetic workload catalog space.');
        }

        $types = [];
        $tags = [];
        $clients = [];
        for ($index = 0; $index < 60; $index++) {
            $clients[] = Client::factory()->create(['name' => "$scope-client-$index"]);
            if ($index < 12) {
                $types[] = ExpedientType::factory()->create(['name' => "$scope-type-$index", 'code' => $availableCodes[$index]]);
                $tags[] = Tag::factory()->create(['name' => "$scope-tag-$index", 'color' => '#245478']);
            }
        }
        ExpedientSequence::factory()->create(['year' => $years[0], 'last_number' => 241]);
        $firstId = 0;
        $owned = [0, 0, 0];
        $positions = $statuses->mapWithKeys(fn (Status $status): array => [$status->id => (int) Expedient::withTrashed()->where('status_id', $status->id)->max('column_position')])->all();

        for ($index = 0; $index <= 240; $index++) {
            $status = $statuses[$index % 6];
            $case = Expedient::factory()->for($types[$index % 12], 'type')->for($clients[$index % 60], 'requester')->for($status)->create([
                'year' => $years[0], 'sequence_number' => $index + 1,
                'name' => "$scope-case-$index", 'column_position' => ++$positions[$status->id],
            ]);
            $case->tags()->attach($tags[$index % 12]->id);
            if ($index === 240) {
                $case->delete();

                continue;
            }
            if ($index === 0) {
                $firstId = $case->id;
            }
            if ($index % 12 === 0) {
                ExpedientUserPreference::factory()->for($case)->create(['user_id' => $accounts[0]['id'], 'hidden' => true]);
            }
            for ($offset = 0; $offset < 5; $offset++) {
                $number = $index * 5 + $offset;
                $task = Task::factory()->for($case)->for($statuses[$number % 6])->create([
                    'name' => "$scope-task-$number", 'position' => $offset + 1,
                    'scheduled_date' => '2028-02-29', 'scheduled_time' => $offset === 0 ? null : '09:45:00',
                ]);
                foreach ($number % 10 === 0 ? [0, 1, 2] : [$number % 3] as $actor) {
                    $task->assignees()->attach($accounts[$actor]['id']);
                    $owned[$actor]++;
                }
                if ($number % 20 === 0) {
                    TaskComment::factory()->for($task)->create(['author_user_id' => $accounts[0]['id'], 'body' => 'Synthetic review']);
                    TaskChecklistItem::factory()->for($task)->create(['name' => 'Synthetic check', 'position' => 1]);
                }
            }
        }
        $deleted = Task::factory()->state([
            'expedient_id' => $firstId, 'status_id' => $statuses[0]->id,
            'name' => "$scope-deleted-task", 'position' => 6, 'scheduled_date' => '2028-02-29',
        ])->create();
        $deleted->assignees()->attach($accounts[0]['id']);
        $deleted->delete();

        return ['scope' => $scope, 'accounts' => $accounts, 'firstId' => $firstId, 'owned' => $owned];
    });

    fwrite(STDOUT, json_encode($fixture, JSON_THROW_ON_ERROR));
} catch (Throwable) {
    fwrite(STDERR, "The guarded read workload fixture failed.\n");
    exit(1);
}
