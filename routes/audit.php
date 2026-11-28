<?php

use App\Http\Controllers\AuditController;
use App\Http\Middleware\RequirePermission;
use App\Support\PermissionKey;
use Illuminate\Support\Facades\Route;

Route::middleware(RequirePermission::class.':'.PermissionKey::ViewAudit->value)
    ->prefix('audit')->controller(AuditController::class)->group(function (): void {
        Route::get('/', 'index');
        Route::get('{activity}', 'show')->whereNumber('activity');
    });
