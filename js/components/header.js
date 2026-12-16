import { logout } from "../api/methods.js";
import { getProfile, getProfileForProtectedPage } from "../api/profile.api.js";

const DARK_MODE_CLASS = "dark-mode";
const THEME_STORAGE_KEY = "theme";
const DARK_THEME = "dark";
const LIGHT_THEME = "light";

const NAVIGATION_ITEMS = [
  {
    className: "main-header-projects",
    label: "Proyectos",
    pageName: "index.html",
  },
  {
    className: "main-header-clients",
    label: "Clientes",
    pageName: "clients.html",
  },
  {
    className: "main-header-tags",
    label: "Dispositivos",
    pageName: "tags.html",
  },
  { className: "main-header-users", label: "Usuarios", pageName: "users.html" },
  { className: "main-header-logs", label: "Registros", pageName: "logs.html" },
];

let pageRequestController = new AbortController();

loadTheme();

export function getPageRequestOptions() {
  return { signal: pageRequestController.signal, cache: "no-store" };
}

export async function loadSessionWithRetry() {
  const main = document.querySelector("main");
  main.inert = true;

  while (true) {
    try {
      const user = await getProfileForProtectedPage(getPageRequestOptions());
      if (user) main.inert = false;
      return user;
    } catch {
      await new Promise((resolve) => {
        const dialog = createRestoreErrorDialog(() => {
          dialog.close();
          dialog.remove();
          resolve();
        }, "No se ha podido comprobar la sesión.");
        document.body.append(dialog);
        dialog.showModal();
      });
    }
  }
}

export function closePageOverlays() {
  for (const dialog of document.querySelectorAll("dialog[open]")) {
    dialog.close();
    dialog.remove();
  }
  for (const overlay of document.querySelectorAll(
    ".modal-overlay, .confirm-overlay, #notifications",
  )) {
    overlay.remove();
  }
}

export function createHeader(user, profileUrl, onRestore, options = {}) {
  protectRestoredPage(user, onRestore, options.checkRoleOnTabReturn);
  const header = document.createElement("header");
  header.classList.add("main-header");
  header.append(
    createProfileLink(user.username, profileUrl),
    createHeaderActions(profileUrl),
  );

  return header;
}

function protectRestoredPage(user, onRestore, checkRoleOnTabReturn) {
  const { body } = document;
  const errorDialog = createRestoreErrorDialog(restorePage);

  if (checkRoleOnTabReturn) {
    document.addEventListener("visibilitychange", checkSessionOnTabReturn);
  }

  window.addEventListener("pagehide", () => {
    body.classList.add("restoring-page");
    closeErrorDialog();
    pageRequestController.abort();
  });

  window.addEventListener("pageshow", ({ persisted }) => {
    if (!persisted) return;

    pageRequestController = new AbortController();
    restorePage();
  });

  function checkSessionOnTabReturn() {
    if (document.hidden || body.inert) return;
    if (body.classList.contains("restoring-page")) return;

    // Al volver a la pestaña se comprueba la sesión y se conserva la vista actual.
    body.inert = true;
    restorePage();
  }

  function closeErrorDialog() {
    errorDialog.close();
    errorDialog.remove();
  }

  async function restorePage() {
    const requestOptions = getPageRequestOptions();
    const { signal } = requestOptions;
    if (signal.aborted) return;

    closeErrorDialog();
    const refreshToken = sessionStorage.getItem("refreshToken");

    if (!sessionStorage.getItem("accessToken") && !refreshToken) {
      logout();
      return;
    }

    try {
      const activeUser = await getProfile(requestOptions);
      if (signal.aborted) return;

      if (!sessionStorage.getItem("accessToken")) {
        logout();
        return;
      }

      const sessionChanged =
        activeUser.id !== user.id ||
        activeUser.role !== user.role ||
        sessionStorage.getItem("refreshToken") !== refreshToken;
      sessionStorage.setItem("userInfo", JSON.stringify(activeUser));
      if (sessionChanged) {
        window.location.reload();
        return;
      }

      Object.assign(user, activeUser);
      const profileLink = document.querySelector(".main-header-profile");
      if (profileLink) {
        profileLink.textContent = activeUser.username;
      }

      const restoredFromHistory = body.classList.contains("restoring-page");
      if (restoredFromHistory && onRestore) {
        await onRestore();
      }
      if (signal.aborted || !sessionStorage.getItem("accessToken")) return;

      body.inert = false;
      body.classList.remove("restoring-page");
    } catch (error) {
      if (signal.aborted || error.status === 401) return;

      body.append(errorDialog);
      errorDialog.showModal();
    }
  }
}

function createRestoreErrorDialog(
  retry,
  messageText = "No se ha podido actualizar la página.",
) {
  const dialog = document.createElement("dialog");
  dialog.className = "page-restore-error";
  dialog.setAttribute("aria-label", messageText);
  dialog.addEventListener("cancel", (event) => event.preventDefault());

  const message = document.createElement("p");
  message.textContent = messageText;
  const button = createButton("page-restore-retry", "Reintentar");
  button.addEventListener("click", retry);
  dialog.append(message, button);
  return dialog;
}

function loadTheme() {
  if (localStorage.getItem(THEME_STORAGE_KEY) !== DARK_THEME) {
    return;
  }

  document.body.classList.add(DARK_MODE_CLASS);
}

function createProfileLink(userName, profileUrl) {
  const profileLink = document.createElement("a");
  profileLink.classList.add("main-header-profile");
  profileLink.href = profileUrl;
  profileLink.textContent = userName;

  return profileLink;
}

function createHeaderActions(profileUrl) {
  const actionContainer = document.createElement("div");
  actionContainer.classList.add("main-header-actions");
  actionContainer.append(
    ...createNavigationButtons(profileUrl),
    createLogoutButton(),
    createThemeButton(),
  );

  return actionContainer;
}

function createNavigationButtons(profileUrl) {
  return NAVIGATION_ITEMS.map(({ className, label, pageName }) => {
    const navigationButton = createButton(className, label);
    navigationButton.addEventListener("click", () => {
      window.location.href = getPageUrl(profileUrl, pageName);
    });

    return navigationButton;
  });
}

function createLogoutButton() {
  const logoutButton = createButton("main-header-logout", "Salir");
  logoutButton.addEventListener("click", logout);

  return logoutButton;
}

function createThemeButton() {
  const themeButton = createButton("main-header-theme", getThemeButtonLabel());
  themeButton.id = "theme-toggle";
  themeButton.addEventListener("click", () => changeTheme(themeButton));

  return themeButton;
}

function createButton(className, label) {
  const button = document.createElement("button");
  button.classList.add(className);
  button.type = "button";
  button.textContent = label;

  return button;
}

function changeTheme(themeButton) {
  const isDarkModeEnabled = document.body.classList.toggle(DARK_MODE_CLASS);
  const selectedTheme = isDarkModeEnabled ? DARK_THEME : LIGHT_THEME;

  localStorage.setItem(THEME_STORAGE_KEY, selectedTheme);
  themeButton.textContent = getThemeButtonLabel();
}

function getThemeButtonLabel() {
  return document.body.classList.contains(DARK_MODE_CLASS)
    ? "Modo claro"
    : "Modo oscuro";
}

function getPageUrl(profileUrl, pageName) {
  const isPagesRoute = profileUrl.startsWith("./pages/");

  if (pageName === "index.html") {
    return isPagesRoute ? "./index.html" : "../index.html";
  }

  return isPagesRoute ? `./pages/${pageName}` : `./${pageName}`;
}
