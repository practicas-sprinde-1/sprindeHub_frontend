let nextErrorId = 0;

export function getInputsByName(controls) {
  const inputs = {};
  for (const control of controls) {
    if (control?.name) {
      inputs[control.name] = control;
    }
  }
  return inputs;
}

// Si algún error no tiene un campo visible, el formulario muestra también el aviso general.
export function showFieldErrors(error, inputs) {
  for (const input of Object.values(inputs)) {
    clearFieldError(input);
  }

  const validationErrors = error.validationErrors;
  if (!validationErrors?.length) {
    return false;
  }

  const messagesByInput = new Map();
  let firstInvalidInput = null;
  let allErrorsDisplayed = true;

  for (const validationError of validationErrors) {
    const input = findErrorInput(validationError, inputs);
    if (!input) {
      allErrorsDisplayed = false;
      continue;
    }

    if (!firstInvalidInput) {
      firstInvalidInput = input;
    }

    if (!messagesByInput.has(input)) {
      messagesByInput.set(input, []);
    }
    const messages = messagesByInput.get(input);
    messages.push(validationError.message);
  }

  for (const [input, messages] of messagesByInput) {
    showFieldError(input, messages.join(" "));
  }

  // Los editores vuelven a habilitar sus campos en el bloque finally.
  if (firstInvalidInput) {
    queueMicrotask(() => firstInvalidInput.focus());
  }
  return allErrorsDisplayed;
}

function findErrorInput(validationError, inputs) {
  if (validationError.source !== "body") {
    return null;
  }

  const fieldName = validationError.path.join(".");
  if (!Object.hasOwn(inputs, fieldName)) {
    return null;
  }

  const input = inputs[fieldName];
  if (!input?.isConnected || input.disabled || input.closest("[hidden]")) {
    return null;
  }
  return input;
}

function showFieldError(input, message) {
  const errorElement = document.createElement("span");
  nextErrorId += 1;
  errorElement.id = `field-error-${nextErrorId}`;
  errorElement.className = "field-error";
  errorElement.setAttribute("role", "alert");
  input.after(errorElement);
  input.setAttribute("aria-invalid", "true");
  input.setAttribute("aria-errormessage", errorElement.id);
  input.addEventListener("input", onFieldInput);
  errorElement.textContent = message;
}

function onFieldInput(event) {
  clearFieldError(event.currentTarget);
}

function clearFieldError(input) {
  const errorElement = input.nextElementSibling;
  if (!errorElement?.classList.contains("field-error")) {
    return;
  }

  input.removeEventListener("input", onFieldInput);
  input.removeAttribute("aria-invalid");
  input.removeAttribute("aria-errormessage");
  errorElement.remove();
}
