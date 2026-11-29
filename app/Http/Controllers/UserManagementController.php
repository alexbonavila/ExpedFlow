<?php

namespace App\Http\Controllers;

use App\Http\Resources\UserResource;
use App\Models\User;
use App\Support\AccountLifecycle;
use App\Support\AdministrativeWrite;
use App\Support\Audit\AuditContext;
use App\Support\Audit\AuditEvent;
use App\Support\Audit\AuditRecorder;
use App\Support\Audit\AuditSubject;
use App\Support\AuthorizationInput;
use App\Support\IdentityError;
use App\Support\IdentityInput;
use App\Support\ListQuery;
use App\Support\PermissionKey;
use App\Support\RevokeCredentials;
use App\Support\RoleAssignments;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use RuntimeException;

final class UserManagementController extends Controller
{
    public function __construct(private readonly AdministrativeWrite $write, private readonly AuditRecorder $audit) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        return UserResource::collection(ListQuery::catalog(User::query(), $request, ['id', 'name', 'email'], ['name', 'email'], filterActive: true)->get());
    }

    public function show(string $user): UserResource
    {
        return new UserResource($this->managedUser($user));
    }

    public function store(Request $request, RoleAssignments $assignments): JsonResponse
    {
        $input = IdentityInput::validate($request->all(), [
            'name' => IdentityInput::nameRules(),
            'email' => IdentityInput::emailRules(),
            'locale' => ['sometimes', ...IdentityInput::localeRules()],
            'password' => IdentityInput::newPassword(),
        ]);
        $input['password'] = Hash::make(Arr::string($input, 'password'));
        /** @var User $actor */
        $actor = $request->user();
        $user = $this->write->run($actor, PermissionKey::ManageUsers, function (User $target, object $role, AuditContext $context) use ($input, $assignments): User {
            $account = $this->save(new User, $input + ['locale' => 'es']);
            $assignments->assignDefault($account);
            $this->audit->record($context, AuditEvent::UserCreated, $account, after: AuditSubject::User->snapshot($account) + [
                'enabled' => true, 'roles' => $account->roles()->pluck('roles.id')->all(),
            ]);

            return $account;
        });

        return (new UserResource($user))->response()->setStatusCode(201);
    }

    public function update(Request $request, string $user): UserResource
    {
        $user = $this->managedUser($user);
        $input = IdentityInput::validate($request->all(), [
            'name' => ['sometimes', ...IdentityInput::nameRules()],
            'email' => ['sometimes', ...IdentityInput::emailRules()],
            'locale' => ['sometimes', ...IdentityInput::localeRules()],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $account = $this->write->run($actor, PermissionKey::ManageUsers, function (User $account, object $role, AuditContext $context) use ($input): User {
            $before = AuditSubject::User->snapshot($account);
            if (isset($input['email']) && $input['email'] !== $account->email) {
                Password::deleteToken($account);
                $account->email_verified_at = null;
            }

            $this->save($account, $input);
            $this->audit->record($context, AuditEvent::UserUpdated, $account, $before, AuditSubject::User->snapshot($account));

            return $account;
        }, $user);

        return new UserResource($account);
    }

    public function password(Request $request, string $user, RevokeCredentials $credentials): JsonResponse
    {
        $user = $this->managedUser($user);
        $input = IdentityInput::validate($request->all(), [
            'password' => [...IdentityInput::newPassword(), 'confirmed'],
        ]);
        /** @var User $actor */
        $actor = $request->user();
        $this->write->run($actor, PermissionKey::ManageUsers, function (User $account, object $role, AuditContext $context) use ($input, $credentials): void {
            $credentials->replacePassword($account, Arr::string($input, 'password'));
            $this->audit->record($context, AuditEvent::UserPasswordChanged, $account, after: ['password' => true], metadata: ['credentials_revoked' => true]);
        }, $user);

        return response()->json(['message' => __('identity.password_replaced'), 'code' => 'password_replaced']);
    }

    public function disable(Request $request, string $user, AccountLifecycle $lifecycle): UserResource
    {
        /** @var User $actor */
        $actor = $request->user();

        return new UserResource($lifecycle->disable($actor, $this->managedUser($user)));
    }

    public function enable(Request $request, string $user, AccountLifecycle $lifecycle): UserResource
    {
        /** @var User $actor */
        $actor = $request->user();

        return new UserResource($lifecycle->enable($actor, $this->managedUser($user)));
    }

    private function managedUser(string $id): User
    {
        return User::query()->findOrFail(AuthorizationInput::identifier($id));
    }

    /** @param array<string, mixed> $attributes */
    private function save(User $user, array $attributes): User
    {
        try {
            if (! $user->forceFill($attributes)->save()) {
                throw new RuntimeException('Account persistence did not complete.');
            }
        } catch (UniqueConstraintViolationException) {
            throw new IdentityError(409, 'email_conflict');
        }

        return $user;
    }
}
