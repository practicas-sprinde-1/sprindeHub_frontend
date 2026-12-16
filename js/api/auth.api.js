import { getResponseError } from "./response-error.js";
import { API_BASE_URL } from "./config.js";

export async function login(credentials) {
  return sendCredentials(
    `${API_BASE_URL}/auth/login`,
    credentials,
    "No se ha podido iniciar sesión.",
  );
}

export async function register(credentials) {
  return sendCredentials(
    `${API_BASE_URL}/auth/register`,
    credentials,
    "No se ha podido completar el registro.",
  );
}

async function sendCredentials(url, credentials, errorMessage) {
  const response = await sendRequest(url, credentials);

  if (!response.ok) {
    throw await getResponseError(response, errorMessage);
  }

  return response.json();
}

export async function refreshAccessToken(signal) {
  const refreshToken = sessionStorage.getItem("refreshToken");

  if (!refreshToken) {
    throw new Error("No existe un refresh token");
  }

  const refreshTokenData = {
    refresh_token: refreshToken,
  };

  const response = await sendRequest(
    `${API_BASE_URL}/auth/refresh`,
    refreshTokenData,
    signal,
  );

  if (!response.ok) {
    throw await getResponseError(response, "Error al refrescar la sesión");
  }

  const tokenData = await response.json();
  signal?.throwIfAborted();

  sessionStorage.setItem("accessToken", tokenData.access_token);

  return tokenData.access_token;
}

async function sendRequest(url, data, signal) {
  try {
    return await fetch(url, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
  } catch {
    signal?.throwIfAborted();
    throw new Error("No se ha podido conectar con el servidor.");
  }
}
