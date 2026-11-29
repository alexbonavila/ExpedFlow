<?php

namespace App\Http\Requests;

use App\Support\PermissionKey;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class ExpedientTagProjectionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return ! $this->usesTagQuery() || Gate::allows(PermissionKey::ViewTags->value);
    }

    /** @return array<string, mixed> */
    public function validationData(): array
    {
        return $this->query();
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return ['include' => ['sometimes', 'required', 'string', 'in:tags']];
    }

    protected function usesTagQuery(): bool
    {
        return $this->query->has('include');
    }
}
