<?php

use App\Support\PermissionKey;
use Database\Seeders\AuthorizationSeeder;
use Spatie\Activitylog\Models\Activity;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\Support\RefreshGuardedMySql;

uses(RefreshGuardedMySql::class);

test('audit permission upgrades once and rolls back without resetting existing role grants', function () {
    $this->seed(AuthorizationSeeder::class);
    $migration = require database_path('migrations/2026_11_28_170000_grant_admin_audit_view.php');
    $migration->down();
    expect(Permission::query()->where('name', 'audit.view')->exists())->toBeFalse();
    $admin = Role::findByName('admin', 'web');
    $ordinary = Role::findByName('user', 'web');
    $custom = Role::create(['name' => 'Existing custom', 'guard_name' => 'web'])->givePermissionTo('tasks.view');
    $admin->revokePermissionTo('clients.view');
    $ordinary->revokePermissionTo('tags.view');
    $adminBefore = $admin->permissions()->orderBy('name')->pluck('name')->all();
    $ordinaryBefore = $ordinary->permissions()->orderBy('name')->pluck('name')->all();

    $migration->up();
    $migration->up();

    expect(count(PermissionKey::cases()))->toBe(39);
    expect(count(array_filter(PermissionKey::cases(), fn (PermissionKey $key): bool => $key->restricted())))->toBe(8);
    expect($admin->permissions()->orderBy('name')->pluck('name')->all())->toBe(['audit.view', ...$adminBefore]);
    expect($ordinary->permissions()->orderBy('name')->pluck('name')->all())->toBe($ordinaryBefore);
    expect($custom->permissions()->pluck('name')->all())->toBe(['tasks.view']);
    expect(Activity::query()->count())->toBe(0);

    $migration->down();
    expect($admin->permissions()->orderBy('name')->pluck('name')->all())->toBe($adminBefore);
    expect($ordinary->permissions()->orderBy('name')->pluck('name')->all())->toBe($ordinaryBefore);
});
