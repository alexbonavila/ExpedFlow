<?php

namespace App\Http\Controllers;

use App\Support\Audit\AuditEvent;
use App\Support\Audit\AuditProjection;
use App\Support\Audit\AuditSubject;
use App\Support\AuthorizationInput;
use App\Support\IdentityError;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Spatie\Activitylog\Models\Activity;

final class AuditController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $input = $request->query();
        $rules = [
            'from' => ['sometimes', 'string', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'string', 'date_format:Y-m-d'],
            'event' => ['sometimes', Rule::enum(AuditEvent::class)],
            'category' => ['sometimes', Rule::in(['business', 'security', 'storage'])],
            'actor_id' => ['sometimes', 'regex:/\A[1-9][0-9]*\z/', 'integer', 'min:1'],
            'subject_kind' => ['required_with:subject_id', Rule::enum(AuditSubject::class)],
            'subject_id' => ['required_with:subject_kind', 'regex:/\A[1-9][0-9]*\z/', 'integer', 'min:1'],
            'case_code' => ['sometimes', 'string', 'regex:/\A[0-9]{9}\z/'],
        ];
        $validator = Validator::make($input, $rules);
        if (array_diff_key($input, $rules) !== [] || $validator->fails()) {
            throw new IdentityError(422, 'invalid_filters', 'audit');
        }
        $filters = $validator->validated();
        $to = CarbonImmutable::parse($filters['to'] ?? 'today', 'UTC');
        $from = isset($filters['from']) ? CarbonImmutable::parse($filters['from'], 'UTC') : $to->subDays(6);
        if ($from > $to || $to > $from->addDays(30)) {
            throw new IdentityError(422, 'invalid_range', 'audit');
        }

        $end = $to->addDay();
        $activities = $this->activities()
            ->whereBetween('created_at', [$from->subDay()->toDateTimeString(), $end->addDay()->toDateTimeString()])
            ->whereRaw('UNIX_TIMESTAMP(created_at) >= ? AND UNIX_TIMESTAMP(created_at) < ?', [$from->timestamp, $end->timestamp]);
        foreach (['event' => 'event', 'category' => 'log_name', 'actor_id' => 'causer_id', 'subject_id' => 'subject_id', 'case_code' => 'properties->case_code'] as $field => $column) {
            if (isset($filters[$field])) {
                $activities->where($column, $filters[$field]);
            }
        }
        if (isset($filters['subject_kind'])) {
            $activities->where('subject_type', AuditSubject::from(Arr::string($filters, 'subject_kind'))->morphType());
        }

        $entries = $activities->orderByDesc('created_at')->orderByDesc('id')->limit(1001)->get();
        if ($entries->count() > 1000) {
            throw new IdentityError(422, 'narrow_filters', 'audit');
        }

        $data = $entries->map(AuditProjection::entry(...))->filter()->values();

        return response()->json(['data' => $data]);
    }

    public function show(string $activity): JsonResponse
    {
        $row = $this->activities()->find(AuthorizationInput::identifier($activity));
        $entry = $row === null ? null : AuditProjection::entry($row);
        if ($entry === null) {
            throw new IdentityError(404, 'entry_missing', 'audit');
        }

        return response()->json(['data' => $entry]);
    }

    /** @return Builder<Activity> */
    private function activities(): Builder
    {
        return Activity::query()->select(['id', 'event', 'log_name', 'subject_id', 'subject_type', 'causer_id', 'causer_type', 'attribute_changes', 'properties'])
            ->selectRaw('UNIX_TIMESTAMP(created_at) AS occurred_epoch')->withCasts(['occurred_epoch' => 'integer'])
            ->where('properties->version', 1)->whereIn('event', array_column(AuditEvent::cases(), 'value'));
    }
}
