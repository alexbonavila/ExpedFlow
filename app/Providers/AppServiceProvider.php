<?php

namespace App\Providers;

use App\Models\Client;
use App\Models\ExpedientType;
use App\Models\Status;
use App\Models\Tag;
use App\Models\User;
use App\Policies\CatalogPolicy;
use App\Support\EffectivePermissions;
use App\Support\IdentityInput;
use App\Support\PermissionKey;
use App\Support\Samba\StorageConfiguration;
use App\Support\Samba\StorageFailure;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(EffectivePermissions $permissions): void
    {
        foreach ([
            PermissionKey::ViewClients, PermissionKey::ManageClients,
            PermissionKey::ViewExpedientTypes, PermissionKey::ManageExpedientTypes,
            PermissionKey::ViewStatuses, PermissionKey::ManageStatuses,
            PermissionKey::ViewTags, PermissionKey::ManageTags,
            PermissionKey::ViewIncidents, PermissionKey::ViewAudit,
        ] as $permission) {
            Gate::define($permission->value, static fn (User $actor): bool => $permissions->allows($actor, $permission));
        }

        foreach ([Client::class, ExpedientType::class, Status::class, Tag::class] as $catalog) {
            Gate::policy($catalog, CatalogPolicy::class);
        }

        foreach (['identity.credentials', 'identity.recovery'] as $name) {
            RateLimiter::for($name, $this->identityLimits(...));
        }

        RateLimiter::for('samba.uploads', function (Request $request): Limit {
            try {
                $attempts = StorageConfiguration::uploadsPerMinute(config()->array('samba'));
            } catch (StorageFailure) {
                $attempts = 1;
            }

            return Limit::perMinute($attempts)->by((string) $request->user()?->getAuthIdentifier());
        });
    }

    /** @return list<Limit> */
    private function identityLimits(Request $request): array
    {
        $email = $request->input('email');
        $identity = is_string($email) ? IdentityInput::email($email) : '';
        $ip = $request->ip() ?? 'unknown';
        $accountAndIp = hash('sha256', serialize([$identity, $ip]));

        return [
            Limit::perMinute(max(1, config()->integer('identity.limits.attempts_per_ip')))->by($ip),
            Limit::perMinute(max(1, config()->integer('identity.limits.attempts_per_identity')))->by($accountAndIp),
        ];
    }
}
