import { setClient } from "../api/client.api.js";
import { requireCachedUser } from "../api/methods.js";
import { getInputsByName, showFieldErrors } from "../components/field-errors.js";
import { createHeader } from "../components/header.js";
import { showNotification } from "../components/notifications.js";

startPage();

function startPage() {
  const cachedUser = requireCachedUser();
  if (!cachedUser) return;

  renderHeader(cachedUser);

  if (cachedUser.role !== "ADMIN") {
    document.querySelector("#new-client-description").textContent =
      "Se requieren permisos de administrador para crear un cliente.";
    return;
  }

  const clientForm = document.querySelector("#client-form");
  configureClientForm(clientForm);
  clientForm.hidden = false;
}

export function configureClientForm(form) {
  form.noValidate = true;
  form.addEventListener("submit", (event) => handleFormSubmit(event, form));
}

function renderHeader(cachedUser) {
  const header = createHeader(cachedUser, "./profile.html");

  document.querySelector("#header-container").append(header);
}

async function handleFormSubmit(event, form) {
  event.preventDefault();

  if (!validateRequiredFields(form)) {
    return;
  }

  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  const clientData = buildClientData(form);

  try {
    await setClient(clientData);
    window.location.href = "./clients.html";
  } catch (error) {
    const fields = getInputsByName(form.elements);
    if (showFieldErrors(error, fields)) {
      return;
    }

    notifyClientSaveError(error);
  }
}

function validateRequiredFields(form) {
  const requiredFields = form.querySelectorAll("[required]:not(:disabled)");

  for (const field of requiredFields) {
    if (field.value.trim() === "") {
      showNotification({
        type: "warning",
        title: "Campos obligatorios",
        message: "Completa todos los campos antes de guardar el cliente.",
      });
      field.focus();
      return false;
    }
  }

  return true;
}

function buildClientData(form) {
  return {
    name: form.elements.name.value.trim(),
    cif: form.elements.cif.value.trim() || null,
    phone: form.elements.phone.value.trim(),
    is_active: true,
  };
}

function notifyClientSaveError(error) {
  showNotification({
    type: "error",
    title: "No se pudo guardar el cliente",
    message: error.message,
    duration: 7000,
  });
}
