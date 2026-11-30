<?php

use Illuminate\Support\Facades\Route;

Route::view('/', 'app');
Route::view('/login', 'app');
Route::view('/forgot-password', 'app');
Route::view('/reset-password', 'app');
Route::view('/app', 'app');
Route::view('/app/administration/users', 'app')->name('spa.users');
Route::view('/app/administration/roles', 'app')->name('spa.roles');
Route::view('/app/administration/statuses', 'app')->name('spa.statuses');
Route::view('/app/templates', 'app')->name('spa.templates');
Route::view('/app/administration/audit', 'app')->name('spa.audit');
Route::view('/app/{path}', 'app', status: 404)->where('path', '.+');

if (app()->environment('testing')) {
    Route::get('/_phase-b', function () {
        abort_unless(app()->environment('testing'), 404);

        return view('testing.phase-b');
    });
}
