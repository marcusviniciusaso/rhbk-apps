<?php

declare(strict_types=1);

use App\Middleware\CorsMiddleware;
use App\Middleware\AuthMiddleware;
use App\Routes\ApiRoutes;
use DI\Container;
use Slim\Factory\AppFactory;

require __DIR__ . '/../vendor/autoload.php';

$dotenv = Dotenv\Dotenv::createImmutable(__DIR__ . '/..');
$dotenv->load();

$container = new Container();
AppFactory::setContainer($container);
$app = AppFactory::create();

$app->addBodyParsingMiddleware();
$app->addRoutingMiddleware();

$app->add(new CorsMiddleware());

$errorMiddleware = $app->addErrorMiddleware(true, true, true);

$app->options('/{routes:.+}', function ($request, $response) {
    return $response;
});

ApiRoutes::register($app);

$app->run();
