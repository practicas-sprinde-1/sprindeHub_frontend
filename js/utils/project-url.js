export const INVALID_URL_MESSAGE =
  "Introduce una URL completa y válida que empiece por http:// o https://.";

function isHttpUrl(value) {
  // El navegador puede completar barras o normalizar una URL mal formada.
  const hasHttpPrefix = /^https?:\/\//i.test(value);
  if (!hasHttpPrefix) return false;

  const serverStart = value.indexOf("://") + 3;
  const firstCharacter = value.charAt(serverStart);
  if (firstCharacter === "" || "/?#".includes(firstCharacter)) {
    return false;
  }

  const hasWhitespace = /\s/.test(value);
  if (hasWhitespace || value.includes("\\")) return false;

  // Cada signo % debe ir seguido de dos dígitos hexadecimales.
  const hasInvalidEncoding = /%(?![\da-f]{2})/i.test(value);
  if (hasInvalidEncoding) return false;

  try {
    const url = new URL(value);
    return url.hostname !== "";
  } catch {
    return false;
  }
}

export function showUrlError(input, messageElement, message) {
  messageElement.textContent = message;
  input.setAttribute("aria-invalid", "true");
  input.focus();
}

export function configureUrlInput(input, messageElement) {
  input.required = true;
  input.addEventListener("input", () => {
    input.removeAttribute("aria-invalid");
    messageElement.textContent = "";
  });
}

export function validateUrlInput(input, messageElement) {
  const value = input.value.trim();

  if (value === "") {
    showUrlError(input, messageElement, "El campo no debe estar vacío");
    return false;
  }

  if (!isHttpUrl(value) || !input.validity.valid) {
    showUrlError(input, messageElement, INVALID_URL_MESSAGE);
    return false;
  }

  return true;
}
