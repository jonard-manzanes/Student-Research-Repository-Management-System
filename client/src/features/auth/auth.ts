const AUTH_API_URL = "http://localhost:5000/api/auth";

export interface AuthUser {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  is_active: boolean;
}

interface AuthResponse {
  success: boolean;
  message: string;
  data?: {
    user?: AuthUser;
    token?: string;
  };
}

export interface RegisterInput {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

async function postAuth<T extends RegisterInput | LoginInput>(
  endpoint: "register" | "login",
  input: T,
): Promise<AuthResponse> {
  let response: Response;
  try {
    response = await fetch(`${AUTH_API_URL}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    throw new Error(
      "Could not connect to the backend. Make sure it is running at http://localhost:5000.",
    );
  }

  let result: AuthResponse;
  try {
    result = (await response.json()) as AuthResponse;
  } catch {
    throw new Error("The backend returned an unreadable response. Please try again.");
  }

  if (!response.ok || !result.success) {
    throw new Error(result.message || "The request could not be completed.");
  }

  return result;
}

export function register(input: RegisterInput) {
  return postAuth("register", input);
}

export function login(input: LoginInput) {
  return postAuth("login", input);
}