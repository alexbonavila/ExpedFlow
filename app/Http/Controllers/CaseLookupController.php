<?php

namespace App\Http\Controllers;

use App\Http\Resources\ExpedientTypeResource;
use App\Http\Resources\StatusResource;
use App\Models\ExpedientType;
use App\Models\Status;
use App\Support\ListQuery;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

final class CaseLookupController extends Controller
{
    public function types(Request $request): AnonymousResourceCollection
    {
        return ExpedientTypeResource::collection(ListQuery::catalog(ExpedientType::query(), $request, ['code', 'name', 'id'], ['name', 'code'])->get());
    }

    public function statuses(): AnonymousResourceCollection
    {
        return StatusResource::collection(Status::query()->orderBy('position')->orderBy('id')->get());
    }
}
