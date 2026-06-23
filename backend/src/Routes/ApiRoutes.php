<?php

declare(strict_types=1);

namespace App\Routes;

use App\Middleware\AuthMiddleware;
use GuzzleHttp\Client;
use GuzzleHttp\Exception\GuzzleException;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Slim\App;
use Slim\Routing\RouteCollectorProxy;

class ApiRoutes
{
    public static function register(App $app): void
    {
        $app->get('/api/health', function (Request $request, Response $response) {
            $payload = json_encode([
                'status' => 'ok',
                'service' => 'RHBK Demo Backend',
                'timestamp' => date('c'),
            ], JSON_UNESCAPED_UNICODE);

            $response->getBody()->write($payload);
            return $response->withHeader('Content-Type', 'application/json');
        });

        $app->post('/api/oidc-demo', function (Request $request, Response $response) {
            $body = $request->getParsedBody();
            $host = rtrim($body['host'] ?? '', '/');
            $realm = $body['realm'] ?? '';
            $clientId = $body['client_id'] ?? '';
            $clientSecret = $body['client_secret'] ?? '';
            $username = $body['username'] ?? '';
            $password = $body['password'] ?? '';

            if (empty($host) || empty($realm) || empty($clientId) || empty($username) || empty($password)) {
                $payload = json_encode([
                    'error' => 'Campos obrigatórios: host, realm, client_id, username, password',
                ], JSON_UNESCAPED_UNICODE);
                $response->getBody()->write($payload);
                return $response->withHeader('Content-Type', 'application/json')->withStatus(400);
            }

            $tokenUrl = "{$host}/realms/{$realm}/protocol/openid-connect/token";
            $userInfoUrl = "{$host}/realms/{$realm}/protocol/openid-connect/userinfo";

            $client = new Client(['timeout' => 15, 'verify' => false]);
            $result = [
                'etapa1_token' => null,
                'etapa2_userinfo' => null,
                'etapa3_roles' => null,
                'request_info' => [
                    'token_endpoint' => $tokenUrl,
                    'userinfo_endpoint' => $userInfoUrl,
                ],
            ];

            $scope = $body['scope'] ?? '';

            $formParams = [
                'grant_type' => 'password',
                'client_id' => $clientId,
                'username' => $username,
                'password' => $password,
            ];
            if (!empty($scope)) {
                $formParams['scope'] = $scope;
            }
            if (!empty($clientSecret)) {
                $formParams['client_secret'] = $clientSecret;
            }

            try {
                $tokenResponse = $client->post($tokenUrl, [
                    'form_params' => $formParams,
                ]);
                $tokenBody = json_decode($tokenResponse->getBody()->getContents(), true);
                $result['etapa1_token'] = [
                    'status' => $tokenResponse->getStatusCode(),
                    'response' => $tokenBody,
                ];
            } catch (GuzzleException $e) {
                $errorBody = null;
                if (method_exists($e, 'getResponse') && $e->getResponse()) {
                    $errorBody = json_decode($e->getResponse()->getBody()->getContents(), true);
                }
                $result['etapa1_token'] = [
                    'status' => method_exists($e, 'getResponse') && $e->getResponse()
                        ? $e->getResponse()->getStatusCode()
                        : 0,
                    'error' => $e->getMessage(),
                    'response' => $errorBody,
                ];
                $payload = json_encode($result, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
                $response->getBody()->write($payload);
                return $response->withHeader('Content-Type', 'application/json')->withStatus(502);
            }

            $accessToken = $tokenBody['access_token'] ?? '';
            if (empty($accessToken)) {
                $result['etapa2_userinfo'] = ['error' => 'access_token não encontrado na resposta do token endpoint'];
                $payload = json_encode($result, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
                $response->getBody()->write($payload);
                return $response->withHeader('Content-Type', 'application/json')->withStatus(502);
            }

            try {
                $userInfoResponse = $client->get($userInfoUrl, [
                    'headers' => ['Authorization' => "Bearer {$accessToken}"],
                ]);
                $userInfoBody = json_decode($userInfoResponse->getBody()->getContents(), true);
                $result['etapa2_userinfo'] = [
                    'status' => $userInfoResponse->getStatusCode(),
                    'response' => $userInfoBody,
                ];

                $roles = [];
                if (isset($userInfoBody['resource_access'])) {
                    foreach ($userInfoBody['resource_access'] as $client => $data) {
                        if (isset($data['roles'])) {
                            $roles[$client] = $data['roles'];
                        }
                    }
                }
                $result['etapa3_roles'] = $roles;
            } catch (GuzzleException $e) {
                $errorBody = null;
                if (method_exists($e, 'getResponse') && $e->getResponse()) {
                    $errorBody = json_decode($e->getResponse()->getBody()->getContents(), true);
                }
                $result['etapa2_userinfo'] = [
                    'status' => method_exists($e, 'getResponse') && $e->getResponse()
                        ? $e->getResponse()->getStatusCode()
                        : 0,
                    'error' => $e->getMessage(),
                    'response' => $errorBody,
                ];
            }

            $payload = json_encode($result, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
            $response->getBody()->write($payload);
            return $response->withHeader('Content-Type', 'application/json');
        });

        $app->group('/api', function (RouteCollectorProxy $group) {

            $group->get('/minhas-roles', function (Request $request, Response $response) {
                $roles = $request->getAttribute('roles', []);
                $username = $request->getAttribute('username', 'unknown');

                $payload = json_encode([
                    'username' => $username,
                    'roles' => $roles,
                    'total_roles' => count($roles),
                    'is_admin' => in_array('app_admin', $roles, true),
                    'fonte' => 'Roles obtidas via endpoint userinfo do Keycloak',
                ], JSON_UNESCAPED_UNICODE);

                $response->getBody()->write($payload);
                return $response->withHeader('Content-Type', 'application/json');
            })->add(new AuthMiddleware());

            $group->get('/dados-protegidos', function (Request $request, Response $response) {
                $roles = $request->getAttribute('roles', []);
                $username = $request->getAttribute('username', 'unknown');

                $livros = [
                    [
                        'id' => 1,
                        'isbn' => '978-85-359-0277-0',
                        'titulo' => 'Dom Casmurro',
                        'autor' => 'Machado de Assis',
                        'status' => 'Disponível',
                    ],
                    [
                        'id' => 2,
                        'isbn' => '978-85-209-2258-9',
                        'titulo' => 'Grande Sertão: Veredas',
                        'autor' => 'Guimarães Rosa',
                        'status' => 'Emprestado',
                    ],
                    [
                        'id' => 3,
                        'isbn' => '978-85-325-1380-3',
                        'titulo' => 'O Cortiço',
                        'autor' => 'Aluísio Azevedo',
                        'status' => 'Disponível',
                    ],
                ];

                $payload = json_encode([
                    'message' => "Dados protegidos acessados por {$username}",
                    'livros' => $livros,
                    'permissoes' => [
                        'visualizar' => in_array('app_books_view', $roles, true),
                        'incluir' => in_array('app_books_create', $roles, true),
                        'download' => in_array('app_books_download', $roles, true),
                    ],
                ], JSON_UNESCAPED_UNICODE);

                $response->getBody()->write($payload);
                return $response->withHeader('Content-Type', 'application/json');
            })->add(new AuthMiddleware(['app_books_view']));

            $group->group('/admin', function (RouteCollectorProxy $adminGroup) {

                $adminGroup->get('/gerenciar-colecoes', function (Request $request, Response $response) {
                    $username = $request->getAttribute('username', 'unknown');

                    $payload = json_encode([
                        'message' => "Acesso admin autorizado para {$username}",
                        'funcionalidade' => 'Gerenciar Coleções',
                        'colecoes' => [
                            ['id' => 1, 'nome' => 'Coleção Ficção', 'total_livros' => 1523],
                            ['id' => 2, 'nome' => 'Coleção Não-Ficção', 'total_livros' => 842],
                            ['id' => 3, 'nome' => 'Coleção Infantil', 'total_livros' => 367],
                        ],
                    ], JSON_UNESCAPED_UNICODE);

                    $response->getBody()->write($payload);
                    return $response->withHeader('Content-Type', 'application/json');
                })->add(new AuthMiddleware(['app_admin', 'app_admin_collections']));

                $adminGroup->get('/gerenciar-categorias', function (Request $request, Response $response) {
                    $username = $request->getAttribute('username', 'unknown');

                    $payload = json_encode([
                        'message' => "Acesso admin autorizado para {$username}",
                        'funcionalidade' => 'Gerenciar Categorias',
                        'categorias' => [
                            ['id' => 1, 'nome' => 'Romance'],
                            ['id' => 2, 'nome' => 'Técnico'],
                            ['id' => 3, 'nome' => 'Biografia'],
                        ],
                    ], JSON_UNESCAPED_UNICODE);

                    $response->getBody()->write($payload);
                    return $response->withHeader('Content-Type', 'application/json');
                })->add(new AuthMiddleware(['app_admin', 'app_admin_categories']));

                $adminGroup->get('/gerenciar-generos', function (Request $request, Response $response) {
                    $username = $request->getAttribute('username', 'unknown');

                    $payload = json_encode([
                        'message' => "Acesso admin autorizado para {$username}",
                        'funcionalidade' => 'Gerenciar Gêneros',
                        'generos' => [
                            ['id' => 1, 'nome' => 'Romance'],
                            ['id' => 2, 'nome' => 'Ficção Científica'],
                            ['id' => 3, 'nome' => 'Biografia'],
                        ],
                    ], JSON_UNESCAPED_UNICODE);

                    $response->getBody()->write($payload);
                    return $response->withHeader('Content-Type', 'application/json');
                })->add(new AuthMiddleware(['app_admin', 'app_admin_genres']));
            });
        });
    }
}
