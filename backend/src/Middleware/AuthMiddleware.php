<?php

declare(strict_types=1);

namespace App\Middleware;

use GuzzleHttp\Client;
use GuzzleHttp\Exception\GuzzleException;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Server\MiddlewareInterface;
use Psr\Http\Server\RequestHandlerInterface as RequestHandler;

class AuthMiddleware implements MiddlewareInterface
{
    private array $requiredRoles;

    public function __construct(array $requiredRoles = [])
    {
        $this->requiredRoles = $requiredRoles;
    }

    public function process(Request $request, RequestHandler $handler): Response
    {
        $authHeader = $request->getHeaderLine('Authorization');

        if (empty($authHeader) || !str_starts_with($authHeader, 'Bearer ')) {
            return $this->unauthorizedResponse('Token de acesso não fornecido');
        }

        $token = substr($authHeader, 7);

        try {
            $userInfo = $this->fetchUserInfo($token);
        } catch (\Exception $e) {
            return $this->unauthorizedResponse('Token inválido ou expirado: ' . $e->getMessage());
        }

        $clientId = $_ENV['KEYCLOAK_CLIENT_ID'] ?? 'rhbk-demo-app';
        $roles = $userInfo['resource_access'][$clientId]['roles'] ?? [];

        if (!empty($this->requiredRoles)) {
            $hasRequiredRole = false;
            foreach ($this->requiredRoles as $role) {
                if (in_array($role, $roles, true)) {
                    $hasRequiredRole = true;
                    break;
                }
            }

            if (!$hasRequiredRole) {
                return $this->forbiddenResponse(
                    'Acesso negado. Roles necessárias: ' . implode(', ', $this->requiredRoles)
                );
            }
        }

        $request = $request
            ->withAttribute('userInfo', $userInfo)
            ->withAttribute('roles', $roles)
            ->withAttribute('username', $userInfo['preferred_username'] ?? 'unknown');

        return $handler->handle($request);
    }

    /**
     * Busca as informações do usuário (incluindo roles) no endpoint userinfo do Keycloak.
     * As roles NÃO estão no access token — foram movidas para o userinfo
     * para reduzir o tamanho do cabeçalho Authorization.
     */
    private function fetchUserInfo(string $token): array
    {
        $keycloakUrl = $_ENV['KEYCLOAK_URL'] ?? 'http://localhost:8080';
        $realm = $_ENV['KEYCLOAK_REALM'] ?? 'rhbk-demo';
        $userInfoUrl = "{$keycloakUrl}/realms/{$realm}/protocol/openid-connect/userinfo";

        $client = new Client(['timeout' => 10]);

        try {
            $response = $client->get($userInfoUrl, [
                'headers' => [
                    'Authorization' => "Bearer {$token}",
                ],
            ]);

            $body = $response->getBody()->getContents();
            return json_decode($body, true) ?? [];
        } catch (GuzzleException $e) {
            throw new \RuntimeException('Falha ao consultar userinfo: ' . $e->getMessage());
        }
    }

    private function unauthorizedResponse(string $message): Response
    {
        $response = new \Slim\Psr7\Response();
        $payload = json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
        $response->getBody()->write($payload);

        return $response
            ->withHeader('Content-Type', 'application/json')
            ->withStatus(401);
    }

    private function forbiddenResponse(string $message): Response
    {
        $response = new \Slim\Psr7\Response();
        $payload = json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
        $response->getBody()->write($payload);

        return $response
            ->withHeader('Content-Type', 'application/json')
            ->withStatus(403);
    }
}
