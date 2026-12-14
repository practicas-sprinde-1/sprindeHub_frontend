import { getProfileForProtectedPage } from "../api/profile.api.js";
import {
  closePageOverlays,
  createHeader,
  getPageRequestOptions,
} from "../components/header.js";
import { createConfirmModal } from "../features/confirm-modal.js";
import { renderCommands } from "../utils/render-commands.js";
import { renderDocumentationLinks } from "../utils/render-documentation-links.js";
import { renderDetailError } from "../utils/render-detail-error.js";
import { renderNotes } from "../utils/render-notes.js";
import { createEditModalProject } from "../features/project-edit-modal.js";
import {
  deleteProjectById,
  favoriteProject,
  unfavoriteProject,
  getProjectById,
} from "../api/project.api.js";
import { showNotification } from "../components/notifications.js";
import { hasWriterRole } from "../utils/writer-role.js";

let currentUser;
const projectId = getProjectIdFromUrl();
const projectDetail = document.querySelector("#project-detail");
const projectActions = document.querySelector(".project-actions");
const projectError = document.querySelector("#project-error");
const retryProjectButton = document.querySelector("#retry-project-detail");

retryProjectButton.addEventListener("click", () => {
  if (currentUser) {
    loadProjectDetail();
  } else {
    start();
  }
});

await start();

async function start() {
  retryProjectButton.hidden = true;

  try {
    currentUser = await getProfileForProtectedPage();
  } catch (error) {
    renderDetailError(projectError, error.status, retryProjectButton);
    return;
  }

  if (!currentUser) return;

  const header = createHeader(
    currentUser,
    "./profile.html",
    refreshRestoredProject,
  );
  document.querySelector("#header-container").append(header);
  window.addEventListener("pagehide", () => {
    document.title = "Proyecto";
  });
  await loadProjectDetail();
}

function refreshRestoredProject() {
  closePageOverlays();
  return loadProjectDetail();
}

async function loadProjectDetail() {
  const requestOptions = getPageRequestOptions();
  const { signal } = requestOptions;
  if (signal.aborted) return;
  clearProjectDetail();
  projectError.hidden = true;
  retryProjectButton.hidden = true;
  if (!Number.isInteger(projectId) || projectId < 1) {
    renderDetailError(projectError, 404, retryProjectButton);
    return;
  }

  try {
    const project = await getProjectById(projectId, requestOptions);
    if (signal.aborted) return;
    if (!project) {
      renderDetailError(projectError, 404, retryProjectButton);
      return;
    }

    renderProject(project, currentUser);
    projectDetail.hidden = false;
    projectActions.hidden = false;
  } catch (error) {
    if (signal.aborted) return;
    clearProjectDetail();
    renderDetailError(projectError, error.status, retryProjectButton);
  }
}

function clearProjectDetail() {
  projectDetail.hidden = true;
  projectActions.hidden = true;
  document.title = "Proyecto";
  renderClient(null);
  for (const field of projectDetail.querySelectorAll(
    "ul, #project-name, #project-description, #project-status",
  )) {
    field.replaceChildren();
  }
  for (const button of projectActions.querySelectorAll("button")) {
    button.onclick = null;
    button.disabled = false;
  }
}

function renderProjectHeaderDetails(project) {
  document.title = `${project.name} - Sprinde`;
  renderClient(project.client);

  document.querySelector("#project-name").textContent = project.name;
  document.querySelector("#project-description").textContent =
    project.description;

  const statusElement = document.querySelector("#project-status");
  statusElement.textContent = project.is_active ? "Activo" : "Inactivo";
  statusElement.classList.toggle("project-status--active", project.is_active);
  statusElement.classList.toggle(
    "project-status--inactive",
    !project.is_active,
  );
}

function getProjectIdFromUrl() {
  const searchParams = new URLSearchParams(window.location.search);
  return Number(searchParams.get("id"));
}

function renderProject(project, currentUser) {
  renderProjectHeaderDetails(project);
  renderProjectData(project);
  configureProjectActions(project, currentUser);
}

function renderClient(client) {
  const clientLink = document.querySelector("#project-client");
  if (!client) {
    clientLink.textContent = "";
    clientLink.removeAttribute("href");
    return;
  }

  clientLink.textContent = `Cliente: ${client.name}`;
  clientLink.href = `./client.html?id=${client.id}`;
}

function renderProjectData(project) {
  renderLinkList(
    "#project-environments",
    project.environments.map((environment) => ({
      label: environment.type,
      url: environment.url,
    })),
  );

  renderLinkList(
    "#project-repositories",
    project.repositories.map((repository) => ({
      label: repository.type,
      url: repository.url,
    })),
  );

  renderList(
    "#project-services",
    project.services.map((service) => service.name),
  );

  renderLinkList(
    "#project-domains",
    project.domains.map((domain) => ({
      label: domain.url,
      url: domain.url,
    })),
  );

  renderCommandsDocsAndNotes(project);
}

function renderCommandsDocsAndNotes(project) {
  const commandsList = document.querySelector("#project-commands");
  const documentationList = document.querySelector("#project-links");
  const notesList = document.querySelector("#project-notes");

  commandsList.replaceChildren();
  documentationList.replaceChildren();
  notesList.replaceChildren();

  renderCommands(
    commandsList,
    project.commands.map((command) => ({
      name: command.name,
      instruction: command.instruction,
    })),
  );

  renderDocumentationLinks(
    documentationList,
    project.links.map((link) => ({
      title: link.title,
      url: link.url,
    })),
  );

  renderNotes(
    notesList,
    project.notes.map((note) => ({
      description: note.description,
      content: note.content,
    })),
  );
}

function configureProjectActions(project, currentUser) {
  const canModifyProject = hasWriterRole(currentUser);
  configureEditAction(project, currentUser, canModifyProject);
  configureFavoriteAction(project);
  configureDeleteAction(project, canModifyProject);
}

function configureEditAction(project, currentUser, canModifyProject) {
  const editButton = document.querySelector("#button-edit-project");
  editButton.hidden = !canModifyProject;
  if (!canModifyProject) return;

  editButton.onclick = async () => {
    if (document.querySelector(".modal-overlay")) return;

    const { signal } = getPageRequestOptions();
    try {
      const modal = await createEditModalProject(project, (savedProject) => {
        if (!signal.aborted) renderProject(savedProject, currentUser);
      });
      if (!signal.aborted) document.body.append(modal);
    } catch (error) {
      if (signal.aborted) return;
      showNotification({
        type: "error",
        title: "No se ha podido abrir la edición del proyecto",
        message: error.message,
      });
    }
  };
}

function configureFavoriteAction(project) {
  const favoriteButton = document.querySelector("#button-favorite-project");
  updateFavoriteButton(favoriteButton, project.is_favorite);

  favoriteButton.onclick = async () => {
    const { signal } = getPageRequestOptions();
    favoriteButton.disabled = true;
    const wasFavorite = project.is_favorite;

    try {
      await updateFavoriteStatus(project, wasFavorite);
      if (signal.aborted) return;
      showFavoriteSuccessNotification(wasFavorite);
      updateFavoriteButton(favoriteButton, project.is_favorite);
    } catch (error) {
      if (!signal.aborted) showFavoriteErrorNotification(wasFavorite, error);
    } finally {
      if (!signal.aborted) favoriteButton.disabled = false;
    }
  };
}

async function updateFavoriteStatus(project, wasFavorite) {
  if (wasFavorite) {
    await unfavoriteProject(project.id);
    project.is_favorite = false;
    return;
  }

  await favoriteProject(project.id);
  project.is_favorite = true;
}

function updateFavoriteButton(favoriteButton, isFavorite) {
  favoriteButton.textContent = isFavorite
    ? "Quitar de favoritos"
    : "Añadir a favoritos";
}

function showFavoriteSuccessNotification(wasFavorite) {
  showNotification({
    type: "success",
    title: wasFavorite
      ? "Proyecto eliminado de favoritos"
      : "Proyecto añadido a favoritos",
    message: wasFavorite
      ? "Se ha eliminado de favoritos correctamente"
      : "Se ha añadido a favoritos correctamente",
  });
}

function showFavoriteErrorNotification(wasFavorite, error) {
  showNotification({
    type: "error",
    title: wasFavorite
      ? "Error al eliminar de favoritos"
      : "Error al añadirlo a favoritos",
    message: error.message,
  });
}

function configureDeleteAction(project, canModifyProject) {
  const deleteButton = document.querySelector(".button-delete-project");
  deleteButton.hidden = !canModifyProject;
  deleteButton.disabled = !canModifyProject;
  if (!canModifyProject) {
    deleteButton.onclick = null;
    return;
  }

  deleteButton.onclick = () => {
    if (document.querySelector(".confirm-overlay")) return;

    const { signal } = getPageRequestOptions();
    const confirmModal = createConfirmModal(
      "Borrar proyecto",
      `¿Estás seguro de que deseas borrar el proyecto "${project.name}"?
      Se borrarán todos los registros relacionados con este proyecto`,
      async () => {
        await deleteProjectById(project.id);
        setTimeout(() => {
          if (!signal.aborted) window.location.href = "../index.html";
        }, 2000);
      },
    );

    document.body.append(confirmModal);
  };
}

function renderList(selector, items) {
  const list = document.querySelector(selector);
  list.replaceChildren();

  items.forEach((item) => {
    const listItem = document.createElement("li");
    listItem.textContent = item;
    list.append(listItem);
  });
}

function renderLinkList(selector, links) {
  const list = document.querySelector(selector);
  list.replaceChildren();

  links.forEach((item) => {
    const listItem = document.createElement("li");
    const link = document.createElement("a");

    link.href = item.url;
    link.textContent = item.label;
    link.target = "_blank";
    link.rel = "noreferrer";

    listItem.append(link);
    list.append(listItem);
  });
}
