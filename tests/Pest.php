<?php

use Tests\Support\ApiV1HttpContract;
use Tests\TestCase;

pest()->extend(TestCase::class)->in('Feature', 'Integration', 'Contract');

pest()->use(ApiV1HttpContract::class)->in('Contract');
