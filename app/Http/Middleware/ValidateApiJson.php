<?php

namespace App\Http\Middleware;

use App\Support\IdentityError;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class ValidateApiJson
{
    /** @param Closure(Request): Response $next */
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->isJson()) {
            $body = $request->getContent();
            if ($body !== '' && ! json_validate($body)) {
                throw new IdentityError(400, 'bad_request');
            }
        }

        return $next($request);
    }
}
