<?php

namespace App\Support\Audit;

use Carbon\CarbonImmutable;
use Illuminate\Support\Str;
use LogicException;
use Spatie\Activitylog\Models\Activity;

final class AuditProjection
{
    /** @return array<string, mixed>|null */
    public static function entry(Activity $row): ?array
    {
        $event = AuditEvent::tryFrom($row->event ?? '');
        $properties = $row->properties?->all() ?? [];
        $origin = $properties['origin'] ?? null;
        $operation = $properties['operation_id'] ?? null;
        $metadata = $properties['metadata'] ?? null;
        $epoch = $row->getAttribute('occurred_epoch');

        if ($event === null || ($properties['version'] ?? null) !== 1 || $row->log_name !== $event->category()
            || ! is_string($operation) || ! Str::isUuid($operation) || ! is_array($metadata)
            || ! is_int($epoch) || $epoch <= 0 || $row->subject_id === null || $row->subject_id < 1
            || $row->subject_type !== $event->subject()->morphType()) {
            return null;
        }

        $system = $origin === 'bootstrap';
        if ($system ? ($row->causer_id !== null || $row->causer_type !== null)
            : (! in_array($origin, ['authenticated', 'password_recovery'], true)
                || $row->causer_id === null || $row->causer_id < 1 || $row->causer_type !== AuditSubject::User->morphType())) {
            return null;
        }

        try {
            $case = AuditChanges::value('id', $properties['case_id'] ?? null);
            $code = AuditChanges::value('case_code', $properties['case_code'] ?? null);
            if (($case === null) !== ($code === null)) {
                return null;
            }
            $changes = self::changes($event->subject(), $row->attribute_changes?->all() ?? []);
            $metadata = AuditRecorder::metadata($metadata);
        } catch (LogicException) {
            return null;
        }

        return [
            'id' => $row->id,
            'event' => $event->value,
            'category' => $event->category(),
            'created_at' => CarbonImmutable::createFromTimestampUTC($epoch)->toISOString(),
            'actor' => ['kind' => $system ? 'system' : 'user', 'id' => $row->causer_id, 'origin' => $origin],
            'subject' => ['kind' => $event->subject()->value, 'id' => $row->subject_id],
            'case_id' => $case,
            'case_code' => $code,
            'changes' => (object) $changes,
            'metadata' => (object) $metadata,
            'operation_id' => $operation,
        ];
    }

    /**
     * @param  array<string, mixed>  $stored
     * @return array<string, mixed>
     */
    private static function changes(AuditSubject $subject, array $stored): array
    {
        $before = $stored['old'] ?? null;
        $after = $stored['attributes'] ?? null;
        if (! is_array($before) || ! is_array($after) || array_diff_key($before, $after) !== []) {
            throw new LogicException('Invalid audit change layout.');
        }

        $fields = $subject->fields();
        $changes = [];
        foreach ($after as $field => $value) {
            $type = $fields[$field] ?? throw new LogicException('Unknown audit field.');
            if ($type === 'redact') {
                if ($value !== ['changed' => true] || array_key_exists($field, $before)) {
                    throw new LogicException('Invalid audit redaction.');
                }
                $changes[$field] = $value;

                continue;
            }
            if (! array_key_exists($field, $before)) {
                throw new LogicException('Missing audit comparison.');
            }
            $changes[$field] = ['before' => AuditChanges::value($type, $before[$field]), 'after' => AuditChanges::value($type, $value)];
        }

        return $changes;
    }
}
