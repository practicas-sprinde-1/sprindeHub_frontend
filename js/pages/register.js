import { register } from "../api/auth.api.js";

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
  const formData = new FormData(event.currentTarget);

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
    registerMessage.textContent =
      error.message || "No se ha podido crear la cuenta.";
  }
}
