<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

final class ListQuery
{
    /**
     * @template T of Model
     *
     * @param  Builder<T>  $query
     * @param  non-empty-list<string>  $sorts  Allowed columns with the default first.
     * @param  non-empty-list<literal-string>  $search  Searchable columns.
     * @return Builder<T>
     */
    public static function catalog(Builder $query, Request $request, array $sorts, array $search = ['name'], bool $filterActive = false): Builder
    {
        $rules = [
            'q' => ['sometimes', 'string', 'max:255'],
            'sort' => ['sometimes', 'string', Rule::in($sorts)],
            'direction' => ['sometimes', 'string', 'in:asc,desc'],
        ];
        if ($filterActive) {
            $rules['active'] = ['sometimes', 'string', 'in:0,1'];
        }
        $input = Validator::make($request->query(), $rules)->validate();
        if (isset($input['q'])) {
            self::matching($query, Arr::string($input, 'q'), $search);
        }
        if (isset($input['active'])) {
            $query->whereNull('disabled_at', not: $input['active'] === '0');
        }

        $sort = Arr::string($input, 'sort', $sorts[0]);
        $query->orderBy($sort, ($input['direction'] ?? null) === 'desc' ? 'desc' : 'asc');

        return $sort === 'id' ? $query : $query->orderBy('id');
    }

    /**
     * @template T of Model
     *
     * @param  Builder<T>  $query
     * @param  non-empty-list<literal-string>  $columns  Trusted column names supplied by the caller.
     */
    public static function matching(Builder $query, string $term, array $columns): void
    {
        $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $term).'%';
        $ascii = mb_check_encoding($term, 'ASCII');
        $query->where(function (Builder $matches) use ($columns, $pattern, $ascii): void {
            foreach ($columns as $column) {
                // MySQL rejects a non-ASCII pattern against an ASCII code column.
                if ($column !== 'code' || $ascii) {
                    $matches->orWhereRaw($column." LIKE ? ESCAPE '!'", [$pattern]);
                }
            }
        });
    }
}
