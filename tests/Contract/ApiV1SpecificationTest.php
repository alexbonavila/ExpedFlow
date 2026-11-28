<?php

use App\Http\Middleware\RequirePermission;
use App\Models\Expedient;
use App\Support\PermissionKey;
use cebe\openapi\Reader;
use Illuminate\Auth\Middleware\Authenticate;
use Illuminate\Auth\Middleware\Authorize;
use Illuminate\Support\Facades\Route;
use League\OpenAPIValidation\PSR7\Exception\ValidationFailed;
use League\OpenAPIValidation\PSR7\OperationAddress;
use League\OpenAPIValidation\PSR7\ValidatorBuilder;
use Nyholm\Psr7\Response;

test('the canonical v1 OpenAPI document resolves offline and matches every explicit route and permission', function (): void {
    $file = base_path('docs/openapi/v1.json');
    $spec = json_decode(file_get_contents($file), true, flags: JSON_THROW_ON_ERROR);
    expect($spec['openapi'])->toBe('3.0.3');
    $references = 0;
    array_walk_recursive($spec, function (mixed $value, string|int $key) use ($spec, &$references): void {
        if ($key !== '$ref') {
            return;
        }

        expect($value)->toMatch('/^#\/components\/[A-Za-z]+\/[A-Za-z0-9._-]+$/D');
        [, , $section, $name] = explode('/', $value);
        expect($spec['components'][$section])->toHaveKey($name);
        $references++;
    });
    expect($references)->toBeGreaterThan(0);
    $document = Reader::readFromJsonFile($file);
    $this->assertTrue($document->validate(), implode(PHP_EOL, $document->getErrors()));

    $canonical = [];
    $operationIds = [];
    foreach ($spec['paths'] as $path => $definition) {
        expect($path)->toStartWith('/api/v1/');
        foreach (array_diff_key($definition, ['parameters' => true]) as $method => $operation) {
            $key = strtoupper($method).' '.$path;
            $canonical[$key] = $operation;
            expect($operation['operationId'])->not->toBeEmpty();
            $operationIds[] = $operation['operationId'];
            expect(array_intersect([200, 201], array_keys($operation['responses'])))->toHaveCount(1);
        }
    }
    expect(array_unique($operationIds))->toBe($operationIds);

    $runtime = [];
    $coveredPermissions = [];
    foreach (Route::getRoutes() as $route) {
        if (! str_starts_with($route->uri(), 'api/v1/')) {
            continue;
        }

        $path = '/'.$route->uri();
        $middleware = app('router')->gatherRouteMiddleware($route);
        $grants = [];
        foreach ($middleware as $entry) {
            if (str_starts_with($entry, RequirePermission::class.':')) {
                $grants[] = substr($entry, strlen(RequirePermission::class) + 1);
            }
        }
        if (in_array(Authorize::class.':viewAny,'.Expedient::class, $middleware, true)) {
            $grants[] = PermissionKey::ViewExpedients->value;
        }
        if (in_array(Authorize::class.':incidents.view', $middleware, true)) {
            $grants[] = PermissionKey::ViewIncidents->value;
        }
        $any = in_array(Authorize::class.':viewAnyTrash,'.Expedient::class, $middleware, true)
            ? [PermissionKey::RestoreExpedients->value, PermissionKey::ForceDeleteExpedients->value] : [];
        $restricted = array_values(array_filter([...$grants, ...$any], fn (string $grant): bool => PermissionKey::from($grant)->restricted()));
        sort($restricted);
        $coveredPermissions = [...$coveredPermissions, ...$grants, ...$any];

        $parameters = array_map(function (array $parameter) use ($spec): array {
            return isset($parameter['$ref'])
                ? $spec['components']['parameters'][basename($parameter['$ref'])]
                : $parameter;
        }, $spec['paths'][$path]['parameters'] ?? []);
        $pathParameters = array_values(array_column(array_filter($parameters, fn (array $parameter): bool => $parameter['in'] === 'path'), 'name'));
        expect($pathParameters)->toBe($route->parameterNames());
        foreach ($pathParameters as $name) {
            expect($route->wheres[$name])->toBe('[0-9]+');
        }

        foreach ($route->methods() as $method) {
            if ($method === 'HEAD' && in_array('GET', $route->methods(), true)) {
                continue;
            }

            $key = $method.' '.$path;
            expect($runtime)->not->toHaveKey($key);
            $runtime[$key] = true;
            expect($canonical)->toHaveKey($key);
            $operation = $canonical[$key];
            $security = match ($key) {
                'POST /api/v1/auth/logout' => [['spaSession' => []]],
                'DELETE /api/v1/auth/token' => [['bearerAuth' => []]],
                default => in_array(Authenticate::class.':sanctum', $middleware, true)
                    ? [['spaSession' => []], ['bearerAuth' => []]] : [],
            };
            expect($operation['security'] ?? $spec['security'])->toBe($security);
            $authorization = $operation['x-expedflow-permissions'];
            expect($authorization['all'])->toEqualCanonicalizing($grants)
                ->and($authorization['any'])->toBe($any)
                ->and($authorization['restricted'])->toBe($restricted);
        }
    }

    expect(array_keys($runtime))->toEqualCanonicalizing(array_keys($canonical));
    expect($runtime)->toHaveCount(107);
    expect(array_values(array_unique($coveredPermissions)))->toEqualCanonicalizing(array_column(PermissionKey::cases(), 'value'));
});

test('the canonical specification accepts the live unauthenticated JSON response', function (): void {
    $result = $this->get('https://expedflow.example/api/v1/me', ['Accept' => 'text/html'])
        ->assertUnauthorized()->assertJsonPath('code', 'unauthenticated');
    (new ValidatorBuilder)->fromJsonFile(base_path('docs/openapi/v1.json'))->getResponseValidator()->validate(
        new OperationAddress('/api/v1/me', 'get'),
        new Response($result->getStatusCode(), $result->headers->all(), $result->getContent()),
    );
});

test('the canonical specification rejects a response with internal case fields', function (): void {
    $validator = (new ValidatorBuilder)
        ->fromJsonFile(base_path('docs/openapi/v1.json'))->getResponseValidator();

    expect(fn () => $validator->validate(
        new OperationAddress('/api/v1/expedients', 'get'),
        new Response(200, ['Content-Type' => 'application/json', 'Cache-Control' => 'private, no-store'],
            '{"data":[],"samba_relative_path":"synthetic private field"}'),
    ))->toThrow(ValidationFailed::class);
});
