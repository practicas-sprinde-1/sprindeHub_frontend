import { register } from "../api/auth.api.js";
import { getInputsByName, showFieldErrors } from "../components/field-errors.js";

const REGISTRATION_DISABLED = true;

if (REGISTRATION_DISABLED) {
  window.location.replace("./login.html");
} else {
  document
    .querySelector("#register-form")
    .addEventListener("submit", submitRegistration);
  document.querySelector(".register-card").hidden = false;
}

async function submitRegistration(event) {
  event.preventDefault();
  const registerMessage = document.querySelector("#register-message");
  const form = event.currentTarget;
  const formData = new FormData(form);

  const credentials = {
    email: formData.get("email"),
    username: formData.get("username"),
    password: formData.get("password"),
  };

  try {
    await register(credentials);

    registerMessage.textContent = "Registro completado. Iniciando sesión...";

    window.location.replace("/index.html");
  } catch (error) {
    const fields = getInputsByName(form.elements);
    registerMessage.textContent = "";
    if (showFieldErrors(error, fields)) {
      return;
    }

    registerMessage.textContent = error.message || "No se ha podido crear la cuenta.";
  }
}
