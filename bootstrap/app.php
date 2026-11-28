<?php

use App\Http\Middleware\ActiveIdentity;
use App\Http\Middleware\IdentityResponse;
use App\Http\Middleware\RequirePermission;
use App\Http\Middleware\RequireSpaSession;
use App\Http\Middleware\SecurityHeaders;
use App\Http\Middleware\ValidateApiJson;
use App\Support\IdentityError;
use Illuminate\Auth\Middleware\Authorize;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->append([SecurityHeaders::class, IdentityResponse::class]);
        $middleware->statefulApi();
        $middleware->prependToPriorityList(SubstituteBindings::class, ActiveIdentity::class);
        $middleware->prependToPriorityList(SubstituteBindings::class, RequirePermission::class);
        $middleware->appendToPriorityList(Authorize::class, RequireSpaSession::class);
        $middleware->appendToPriorityList(RequireSpaSession::class, ValidateApiJson::class);
        $middleware->redirectGuestsTo(fn (Request $request): ?string => $request->is('api/*') ? null : '/');
        $middleware->trimStrings(except: ['name', 'tag_ids.*', 'include', 'active']);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(IdentityError::response(...));
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
