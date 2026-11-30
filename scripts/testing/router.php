<?php

use App\Support\Samba\MountVerifier;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Bootstrap\BootProviders;
use Illuminate\Http\Request;
use Tests\Support\SambaFixture;
use Tests\Support\TestingDatabase;

// The loopback harness delivers built assets with the same header as Apache.
$public = __DIR__.'/../../public';
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$asset = realpath($public.rawurldecode(is_string($uri) ? $uri : '/'));
$types = [
    'css' => 'text/css',
    'ico' => 'image/x-icon',
    'js' => 'text/javascript',
    'svg' => 'image/svg+xml',
    'txt' => 'text/plain',
    'woff' => 'font/woff',
    'woff2' => 'font/woff2',
];
$build = realpath($public.'/build');
$staticFiles = [realpath($public.'/favicon.ico'), realpath($public.'/robots.txt')];

if (is_string($asset) && is_file($asset) && (in_array($asset, $staticFiles, true) || (is_string($build) && str_starts_with($asset, $build.'/')))) {
    $type = $types[pathinfo($asset, PATHINFO_EXTENSION)] ?? 'application/octet-stream';
    header('X-Content-Type-Options: nosniff');
    header('Content-Type: '.$type);
    header('Content-Length: '.filesize($asset));

    if ($_SERVER['REQUEST_METHOD'] !== 'HEAD') {
        readfile($asset);
    }

    return;
}

$storage = getenv('EXPEDFLOW_BROWSER_STORAGE_ROOT');
if ($storage === false || $storage === '') {
    require $public.'/index.php';

    return;
}
if (PHP_SAPI !== 'cli-server' || getenv('APP_ENV') !== 'testing'
    || ($_SERVER['REMOTE_ADDR'] ?? null) !== '127.0.0.1'
    || preg_match('~^/tmp/expedflow-browser-[a-f0-9]{24}$~D', $storage) !== 1
    || realpath($storage) !== $storage || (fileperms($storage) & 0777) !== 0700) {
    throw new RuntimeException('Refusing browser storage outside the guarded loopback fixture.');
}

define('LARAVEL_START', microtime(true));
require $public.'/../vendor/autoload.php';
$app = require $public.'/../bootstrap/app.php';
$app->afterBootstrapping(BootProviders::class, function (Application $app) use ($storage): void {
    TestingDatabase::assertSafe($app);
    $fixture = new SambaFixture($storage);
    $app['config']->set('samba', $fixture->settings());
    $app->instance(MountVerifier::class, $fixture);
});
$app->handleRequest(Request::capture());
