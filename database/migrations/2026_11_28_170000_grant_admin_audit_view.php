<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function (): void {
            if (! DB::table('seeded_catalogs')->where('catalog', 'authorization_v1')->exists()) {
                return;
            }
            $role = DB::table('roles')->whereRaw('CAST(name AS BINARY) = ? AND CAST(guard_name AS BINARY) = ?', ['admin', 'web'])
                ->lockForUpdate()->first(['id']);
            if ($role === null) {
                throw new LogicException('The initialized installation has no reserved web administrator role.');
            }

            $time = now();
            DB::table('permissions')->insertOrIgnore(['name' => 'audit.view', 'guard_name' => 'web', 'created_at' => $time, 'updated_at' => $time]);
            $permission = DB::table('permissions')->whereRaw('CAST(name AS BINARY) = ? AND CAST(guard_name AS BINARY) = ?', ['audit.view', 'web'])->first(['id']);
            if ($permission === null) {
                throw new LogicException('The audit permission conflicts with an existing permission.');
            }
            DB::table('role_has_permissions')->insertOrIgnore(['role_id' => $role->id, 'permission_id' => $permission->id]);
        }, 3);

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        DB::table('permissions')->whereRaw('CAST(name AS BINARY) = ? AND CAST(guard_name AS BINARY) = ?', ['audit.view', 'web'])->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
