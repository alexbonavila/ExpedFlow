<!doctype html>
<html lang="{{ app()->getLocale() }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="referrer" content="same-origin">
        <title>{{ config('app.name', 'ExpedFlow') }}</title>
        @vite('resources/js/spa/main.ts')
    </head>
    <body>
        <div id="expedflow"></div>
    </body>
</html>
