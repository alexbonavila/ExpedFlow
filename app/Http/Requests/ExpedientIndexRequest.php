<?php

namespace App\Http\Requests;

final class ExpedientIndexRequest extends ExpedientTagProjectionRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return parent::rules() + [
            'tag_ids' => ['bail', 'sometimes', 'required', 'array', 'list', 'min:1', 'max:100'],
            'tag_ids.*' => ['bail', 'required', 'regex:/^[1-9][0-9]*$/D', 'integer', 'distinct:strict'],
            'status_id' => ['sometimes', 'integer', 'min:1'],
            'expedient_type_id' => ['sometimes', 'integer', 'min:1'],
            'requester_client_id' => ['sometimes', 'integer', 'min:1'],
            'represented_client_id' => ['sometimes', 'integer', 'min:1'],
            'q' => ['sometimes', 'string', 'max:255'],
            'sort' => ['sometimes', 'in:code,name,created_at,column_position'],
            'direction' => ['sometimes', 'in:asc,desc'],
        ];
    }

    protected function usesTagQuery(): bool
    {
        return parent::usesTagQuery() || $this->query->has('tag_ids');
    }
}
