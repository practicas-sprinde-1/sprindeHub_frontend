import { getData, logout, modifyData } from "./methods.js";
import { API_BASE_URL } from "./config.js";
import { HttpError } from "../utils/http-error.js";

export async function getProfile(options) {
  return getData(
    `${API_BASE_URL}/users/me`,
    "No se ha podido acceder a tu perfil.",
    { cache: "no-store", ...options },
  );
}

export async function getProfileForProtectedPage(options) {
  const accessToken = sessionStorage.getItem("accessToken");
  const refreshToken = sessionStorage.getItem("refreshToken");

  if (!accessToken && !refreshToken) {
    logout();
    return null;
  }

  try {
    return await getProfile(options);
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) {
      return null;
    }

    throw error;
  }
}

export async function modifyProfile(profile) {
  return modifyData(
    `${API_BASE_URL}/users/me`,
    profile,
    "No se ha podido actualizar tu perfil",
  );
}

export async function modifyPassword(password) {
  return modifyData(
    `${API_BASE_URL}/users/me/password`,
    password,
    "No se ha podido actualizar tu contraseña",
  );
}
