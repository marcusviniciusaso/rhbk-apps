const API_BASE_URL = "http://localhost:8081";

interface ApiResponse<T = unknown> {
  data?: T;
  error?: string;
  status: number;
}

export async function apiRequest<T = unknown>(
  endpoint: string,
  token: string
): Promise<ApiResponse<T>> {
  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    const data = await response.json();
    return { data, status: response.status };
  } catch (error) {
    return {
      error: "Erro ao conectar com o backend",
      status: 0,
    };
  }
}

export async function fetchProtectedData(token: string) {
  return apiRequest("/api/dados-protegidos", token);
}

export async function fetchAdminData(token: string) {
  return apiRequest("/api/admin/gerenciar-colecoes", token);
}

export async function fetchUserRoles(token: string) {
  return apiRequest<{ roles: string[]; username: string }>(
    "/api/minhas-roles",
    token
  );
}
