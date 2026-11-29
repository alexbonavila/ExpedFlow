<?php

use App\Models\User;
use App\Notifications\PasswordRecoveryLink;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Tests\Support\TestingDatabase;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';

try {
    $app->make(Kernel::class)->bootstrap();
    TestingDatabase::assertSafe($app);
    $action = $argv[1] ?? '';
    $identifier = $argv[2] ?? '';
    if (! preg_match('/\A[a-f0-9]{24}\z/', $identifier)) {
        throw new RuntimeException('Invalid browser fixture identifier.');
    }

    $email = 'phase-l-'.$identifier.'@example.test';
    if ($action === 'create') {
        $password = (string) stream_get_contents(STDIN);
        if (! preg_match('/\A[a-zA-Z0-9_-]{24,72}\z/', $password)) {
            throw new RuntimeException('Invalid synthetic fixture credential.');
        }
        User::factory()->create([
            'email' => $email,
            'name' => 'Browser '.substr($identifier, 0, 8),
            'password' => $password,
            'locale' => 'en',
        ]);

        exit(0);
    }

    $user = User::query()->where('email', $email)->firstOrFail();
    if ($action === 'reset-link') {
        $token = Password::broker()->createToken($user);
        $mail = (new PasswordRecoveryLink('https://expedflow.example.test', $token))->toMail($user);
        $url = parse_url((string) $mail->actionUrl, PHP_URL_FRAGMENT);
        if (! is_string($url)) {
            throw new RuntimeException('The test notification did not include a reset fragment.');
        }
        fwrite(STDOUT, $url);

        exit(0);
    }

    if ($action !== 'expire' && $action !== 'delete') {
        throw new RuntimeException('Unknown browser fixture action.');
    }

    DB::table('sessions')->where('user_id', $user->getKey())->delete();
    if ($action === 'expire') {
        exit(0);
    }

    Password::broker()->deleteToken($user);
    DB::table('activity_log')
        ->where('subject_type', $user->getMorphClass())
        ->where('subject_id', $user->getKey())
        ->delete();
    $user->delete();
} catch (Throwable) {
    fwrite(STDERR, "The guarded browser fixture operation failed.\n");
    exit(1);
}
