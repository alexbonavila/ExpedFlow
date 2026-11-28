<?php

namespace Tests\Support;

use Illuminate\Foundation\Http\Events\RequestHandled;
use Illuminate\Http\UploadedFile;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Event;
use League\OpenAPIValidation\PSR7\Exception\ValidationFailed;
use League\OpenAPIValidation\PSR7\OperationAddress;
use League\OpenAPIValidation\PSR7\ValidatorBuilder;
use Nyholm\Psr7\Response;
use Nyholm\Psr7\ServerRequest;
use Nyholm\Psr7\Stream;
use Nyholm\Psr7\UploadedFile as PsrUploadedFile;
use PHPUnit\Framework\Assert;
use RuntimeException;

trait ApiV1HttpContract
{
    protected function setUpApiV1HttpContract(): void
    {
        $contract = (new ValidatorBuilder)->fromJsonFile(base_path('docs/openapi/v1.json'));
        $requests = $contract->getRoutedRequestValidator();
        $responses = $contract->getResponseValidator();

        Event::listen(RequestHandled::class, function (RequestHandled $exchange) use ($requests, $responses): void {
            $request = $exchange->request;
            $route = $request->route();
            $method = strtolower($request->method());
            if (! $route instanceof Route || ! str_starts_with($route->uri(), 'api/v1/')
                || $route->getActionName() === 'Closure' || $method === 'head') {
                return;
            }

            $path = '/'.$route->uri();
            $address = new OperationAddress($path, $method);
            $response = $exchange->response;
            $status = $response->getStatusCode();
            Assert::assertSame('no-store, private', $response->headers->get('Cache-Control'));
            Assert::assertFalse($response->headers->has('Location'));
            try {
                if ($response->isSuccessful()) {
                    $query = $request->query->all();
                    // PHP parses the bracket-encoded list under its base key.
                    if (array_key_exists('tag_ids', $query)) {
                        $query['tag_ids[]'] = $query['tag_ids'];
                        unset($query['tag_ids']);
                    }
                    $input = (new ServerRequest($request->method(), $request->getUri(), $request->headers->all(), $request->getContent()))
                        ->withCookieParams($request->cookies->all())->withQueryParams($query);
                    $file = $request->file('file');
                    if ($file instanceof UploadedFile) {
                        $input = $input->withUploadedFiles(['file' => new PsrUploadedFile(Stream::create($file->getContent()),
                            $file->getSize(), $file->getError(), $file->getClientOriginalName(), $file->getClientMimeType())]);
                    }
                    $requests->validate($address, $input);
                }

                $content = $response->getContent();
                Assert::assertIsString($content);
                $responses->validate($address, new Response($status, $response->headers->all(), $content));
            } catch (ValidationFailed $exception) {
                $details = $exception->getMessage();
                for ($cause = $exception->getPrevious(); $cause !== null; $cause = $cause->getPrevious()) {
                    $details .= ' '.$cause->getMessage();
                }

                throw new RuntimeException("Canonical contract failure for $method $path ($status). $details", previous: $exception);
            }
        });
    }
}
