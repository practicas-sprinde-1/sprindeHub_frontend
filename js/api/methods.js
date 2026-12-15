import { HttpError } from "../utils/http-error.js";
import { INVALID_URL_MESSAGE } from "../utils/project-url.js";
import { refreshAccessToken } from "./auth.api.js";
import { API_BASE_URL } from "./config.js";

const JSON_HEADERS = {
  "Content-Type": "application/json",
};

const ACCEPT_JSON_HEADERS = {
  Accept: "application/json",
};

const FORBIDDEN_ERROR_MESSAGE = "No has podido acceder a estos archivos";
const EXPIRED_SESSION_ERROR_MESSAGE = "La sesión ha caducado";
const DISABLED_ACCOUNT_MESSAGE = "La cuenta está desactivada.";
const LOGIN_URL = "/pages/login.html";

export async function getData(url, errorMessage, options) {
  return getJson(url, errorMessage, options);
}

export async function getPaginatedData(
  entity,
  limit,
  offset,
  search,
  errorMessage,
  options,
) {
  const query = buildPaginationQuery(limit, offset, search);
  return getJson(`${API_BASE_URL}/${entity}?${query}`, errorMessage, options);
}

export async function getLightData(entity, errorMessage, options) {
  return getData(`${API_BASE_URL}/${entity}/light`, errorMessage, options);
}

export async function getAdminData(
  entity,
  limit,
  offset,
  search,
  errorMessage,
  filters,
  options,
) {
  const query = buildPaginationQuery(limit, offset, search, filters);
  const url = `${API_BASE_URL}/admin/${entity}?${query}`;
  return getJson(url, errorMessage, options);
}

export async function sendData(url, data, errorMessage) {
  return sendJson(url, "POST", data, errorMessage);
}

export async function modifyData(url, data, errorMessage) {
  return sendJson(url, "PATCH", data, errorMessage);
}

export async function deleteData(url, errorMessage) {
  const response = await requestWithToken(url, {
    method: "DELETE",
    headers: ACCEPT_JSON_HEADERS,
  });

  await checkResponse(response, errorMessage);

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

export async function changeStatus(url, errorMessage) {
  const response = await requestWithToken(url, {
    method: "PATCH",
    headers: ACCEPT_JSON_HEADERS,
  });

  await checkResponse(response, errorMessage);

  return response.json();
}

function buildPaginationQuery(limit, offset, search, filters) {
  const query = new URLSearchParams();

  query.set("limit", String(limit));
  query.set("offset", String(offset));

  if (search !== null && search !== undefined && search !== "") {
    query.set("search", search);
  }

  if (filters !== null && filters !== undefined) {
    for (const key in filters) {
      const value = filters[key];

      if (value !== null && value !== undefined && value !== "") {
        query.set(key, value);
      }
    }
  }

  return query;
}

async function getJson(url, errorMessage, options) {
  const response = await requestWithToken(url, {
    ...options,
    method: "GET",
    headers: ACCEPT_JSON_HEADERS,
  });

  if (response.status === 403) {
    throw new HttpError(FORBIDDEN_ERROR_MESSAGE, 403);
  }

  await checkResponse(response, errorMessage);
  return response.json();
}

async function sendJson(url, method, data, errorMessage) {
  const response = await requestWithToken(url, {
    method,
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });

  await checkResponse(response, errorMessage);
  return response.json();
}

async function checkResponse(response, errorMessage) {
  if (!response.ok) {
    throw await getResponseError(response, errorMessage);
  }
}

export async function requestWithToken(url, options) {
  const { signal } = options;
  signal?.throwIfAborted();
  let response = await makeRequest(url, options);
  signal?.throwIfAborted();

  if (response.status === 401) {
    if (!sessionStorage.getItem("refreshToken")) expireSession();
    try {
      await refreshAccessToken(signal);
      response = await makeRequest(url, options);
    } catch (error) {
      signal?.throwIfAborted();
      if (error.status === 403 && error.detail === "Este usuario está desactivado.") {
        expireSession(DISABLED_ACCOUNT_MESSAGE);
      }
      if (!signal || (error.status >= 400 && error.status < 500)) expireSession();
      throw error;
    }

    signal?.throwIfAborted();
    if (response.status === 401) {
      expireSession();
    }
  }

  if (response.status === 403) {
    const data = await getJsonData(response.clone());
    signal?.throwIfAborted();
    if (data?.detail === DISABLED_ACCOUNT_MESSAGE) {
      expireSession(DISABLED_ACCOUNT_MESSAGE);
    }
  }

  return response;
}

async function makeRequest(url, options) {
  const accessToken = sessionStorage.getItem("accessToken");
  return fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export function requireCachedUser() {
  const cachedUser = JSON.parse(sessionStorage.getItem("userInfo") || "null");
  if (!cachedUser) {
    window.location.replace(LOGIN_URL);
  }
  return cachedUser;
}

export function logout() {
  sessionStorage.removeItem("accessToken");
  sessionStorage.removeItem("refreshToken");
  sessionStorage.removeItem("userInfo");
  window.location.replace(LOGIN_URL);
}

function expireSession(loginMessage) {
  if (loginMessage) {
    sessionStorage.setItem("loginMessage", loginMessage);
  }
  logout();
  throw new HttpError(loginMessage ?? EXPIRED_SESSION_ERROR_MESSAGE, 401);
}

async function getResponseError(response, defaultMessage) {
  const data = await getJsonData(response);

  const message = getErrorMessage(data?.detail, defaultMessage);

  const responseError = new Error(message);
  responseError.code = data?.code;
  responseError.status = response.status;

  if (response.status === 422 && Array.isArray(data?.detail)) {
    responseError.validationErrors = getBodyValidationErrors(data.detail);
  }

  return responseError;
}

function getBodyValidationErrors(detail) {
  const errors = [];

  for (const issue of detail) {
    const location = issue?.loc;
    if (!Array.isArray(location) || location[0] !== "body") continue;

    // Por ejemplo, ["body", "domains", 1, "url"] identifica el segundo dominio.
    errors.push({
      path: location.slice(1),
      field: location[location.length - 1],
      message: getValidationMessage(issue),
    });
  }

  return errors;
}

function getValidationMessage(issue) {
  const location = issue?.loc ?? [];
  const field = location[location.length - 1];
  if (field !== "url") {
    return translateErrorMessage(issue?.msg);
  }

  const maxLength = issue.ctx?.max_length;
  if (issue.type === "string_too_long" && maxLength) {
    return `La URL admite hasta ${maxLength} caracteres.`;
  }

  if (issue.type?.startsWith("url_")) return INVALID_URL_MESSAGE;
  return translateErrorMessage(issue?.msg);
}

export async function getJsonData(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function getErrorMessage(detail, defaultMessage) {
  if (!detail) {
    return defaultMessage;
  }

  if (typeof detail === "string") {
    return detail;
  }

  if (detail.message) {
    return detail.message;
  }

  if (detail.msg) {
    return detail.msg;
  }

  if (Array.isArray(detail)) {
    const addressMessages = [];
    for (const error of detail) {
      const field = error?.loc?.[1];
      const isAddressField = field === "mac" || field === "ip";
      if (isAddressField && error.loc[0] === "body" && error.msg) {
        addressMessages.push(error.msg);
      }
    }

    if (addressMessages.length > 0) {
      return addressMessages.join(" ");
    }
    return getValidationMessage(detail[0]) || defaultMessage;
  }

  return JSON.stringify(detail);
}

function translateErrorMessage(msg) {
  const translations = {
    "String should match pattern '^https?://'": "Debe empezar por http://",
    "String should have at least 1 character": "El campo no debe estar vacío",
    "value is not a valid email address: An email address must have an @-sign.":
      "Introduce un e-mail válido",
    "String should have at least 10 characters":
      "La contraseña debe tener al menos 10 caracteres",
  };

  return translations[msg] || "Ha ocurrido un error inesperado";
}
