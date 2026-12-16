import { INVALID_URL_MESSAGE } from "../utils/project-url.js";

export async function getJsonData(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function getResponseError(response, defaultMessage) {
  const data = await getJsonData(response);
  const detail = data?.detail;
  const message = getErrorMessage(detail, defaultMessage);
  const error = new Error(message);

  error.status = response.status;
  error.statusCode = data?.status_code;
  error.code = detail?.code ?? data?.code;
  error.detail = detail;
  error.location = detail?.location;
  error.projects = detail?.projects;

  if (response.status !== 422 || !Array.isArray(detail)) {
    return error;
  }

  error.validationErrors = [];
  const messages = [];

  for (const issue of detail) {
    const validationError = parseValidationIssue(issue ?? {});
    error.validationErrors.push(validationError);
    messages.push(validationError.message);
  }

  if (messages.length > 0) {
    error.message = messages.join(" ");
  }
  return error;
}

function getErrorMessage(detail, defaultMessage) {
  if (typeof detail === "string") {
    return detail || defaultMessage;
  }

  const message = detail?.message ?? detail?.msg;
  if (typeof message !== "string" || message === "") {
    return defaultMessage;
  }
  return message;
}

function parseValidationIssue(issue) {
  // Por ejemplo, ["body", "domains", 1, "url"] señala el segundo dominio.
  let location = [];
  if (Array.isArray(issue.loc)) {
    location = issue.loc;
  }

  const source = location[0];
  const path = location.slice(1);
  const field = path.at(-1);
  const message = getValidationMessage(issue, field);
  return { source, path, field, message };
}

function getValidationMessage(issue, field) {
  if (typeof issue.message === "string" && issue.message) {
    return issue.message;
  }

  const context = issue.ctx ?? {};
  const valueErrorPrefix = "Value error, ";

  switch (issue.type) {
    case "missing":
      return "Este campo es obligatorio.";
    case "too_short":
    case "string_too_short":
      return getMinLengthMessage(field, context.min_length);
    case "url_too_long":
    case "too_long":
    case "string_too_long":
      return getMaxLengthMessage(field, context.max_length);
    case "string_pattern_mismatch":
      if (context.pattern === "\\S") {
        return "El campo no puede contener únicamente espacios.";
      }
      if (field === "url") {
        return INVALID_URL_MESSAGE;
      }
      return "El formato introducido no es válido.";
    case "string_type":
      return "Introduce un texto válido.";
    case "int_type":
    case "int_parsing":
      return "Introduce un número entero válido.";
    case "greater_than":
      if (!Number.isFinite(context.gt)) {
        return "El valor es demasiado bajo.";
      }
      return `El valor debe ser superior a ${context.gt}.`;
    case "literal_error":
    case "enum":
      return "Selecciona una opción válida.";
    case "value_error":
      // Pydantic antepone este texto a los mensajes de los validadores propios.
      if (typeof issue.msg === "string" && issue.msg.startsWith(valueErrorPrefix)) {
        return issue.msg.slice(valueErrorPrefix.length);
      }
      if (field === "email" && typeof context.reason === "string") {
        return "Introduce un e-mail válido";
      }
      break;
  }

  if (typeof issue.type === "string" && issue.type.startsWith("url_")) {
    return INVALID_URL_MESSAGE;
  }
  if (typeof issue.msg === "string" && issue.msg) {
    return issue.msg;
  }
  return "El valor introducido no es válido.";
}

function getMinLengthMessage(field, minLength) {
  if (minLength === 1) {
    return "El campo no debe estar vacío";
  }
  if (!Number.isInteger(minLength)) {
    return "El texto es demasiado corto.";
  }

  const passwordFields = ["password", "current_password", "new_password"];
  if (passwordFields.includes(field)) {
    return `La contraseña debe tener al menos ${minLength} caracteres.`;
  }
  return `Introduce al menos ${minLength} caracteres.`;
}

function getMaxLengthMessage(field, maxLength) {
  if (!Number.isInteger(maxLength)) {
    return "El texto es demasiado largo.";
  }
  if (field === "url") {
    return `La URL admite hasta ${maxLength} caracteres.`;
  }
  return `Se permiten hasta ${maxLength} caracteres.`;
}
