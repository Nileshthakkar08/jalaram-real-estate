<?php

use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();
        $middleware->throttleApi();
        $middleware->trustProxies(at: env('TRUSTED_PROXIES', '127.0.0.1'));
        $middleware->alias(['role' => \App\Http\Middleware\EnsureRole::class]);
        $middleware->api(append: [\App\Http\Middleware\NoIndexApiResponses::class]);
    })
    ->withSchedule(function (Schedule $schedule): void {
        $schedule->command('listings:expire')->hourly();
        $schedule->command('videos:prune-uploads')->daily();
        $schedule->command('notifications:dispatch-outbox')->everyMinute()->withoutOverlapping();
        $schedule->command('notifications:recover-deliveries')->everyMinute()->withoutOverlapping();
        $schedule->command('queue:work --stop-when-empty --tries=3 --max-time=50')->everyMinute()->withoutOverlapping();
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
