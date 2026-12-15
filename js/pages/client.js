import {
  closePageOverlays,
  createHeader,
  getPageRequestOptions,
  loadSessionWithRetry,
} from "../components/header.js";
import { createPaginatedList } from "../components/paginated-list.js";
import { createConfirmModal } from "../features/confirm-modal.js";
import { createEditModalClient } from "../features/client-edit-modal.js";
import {
  getClientById,
  deleteClientById,
  favoriteClient,
  unfavoriteClient,
} from "../api/client.api.js";
import { getProjectByClientId } from "../api/project.api.js";
import { getClientTagsPage } from "../api/tag.api.js";
import { showNotification } from "../components/notifications.js";
import { renderDetailError } from "../utils/render-detail-error.js";
import { hasWriterRole } from "../utils/writer-role.js";
import {
  configureClientBackupActions,
  showCreatedClientBackupNotice,
} from "../features/client-backup.js";

const currentUser = await loadSessionWithRetry();

const clientDetail = document.querySelector("#client-detail");
const clientError = document.querySelector("#client-error");
const retryClientButton = document.querySelector("#retry-client-detail");
const clientActions = document.querySelector(".client-actions");
const clientId = Number(new URLSearchParams(window.location.search).get("id"));

const projectsPagination = createPaginatedList({
  list: document.querySelector("#client-list-projects"),
  status: document.querySelector("#client-projects-status"),
  label: "Páginas de proyectos",
  loadPage: loadProjectsPage,
  getRequestOptions: getPageRequestOptions,
  createItem: createProjectListItem,
  emptyMessage: "No se han encontrado proyectos asociados",
  errorMessage: "No se han podido cargar los proyectos del cliente.",
});

const tagsPagination = createPaginatedList({
  list: document.querySelector("#client-list-tags"),
  status: document.querySelector("#client-tags-status"),
  label: "Páginas de dispositivos",
  loadPage: (page, options) => getClientTagsPage(clientId, page, options),
  getRequestOptions: getPageRequestOptions,
  createItem: createTagListItem,
  emptyMessage: "Este cliente no tiene dispositivos asociados.",
  errorMessage: "No se han podido cargar los dispositivos del cliente.",
});

if (currentUser) {
  const header = createHeader(
    currentUser,
    "./profile.html",
    refreshRestoredClient,
    { checkRoleOnTabReturn: true },
  );
  document.querySelector("#header-container").append(header);
  retryClientButton.addEventListener("click", loadClientDetail);
  window.addEventListener("pagehide", () => {
    document.title = "Cliente";
  });
  await loadClientDetail();
}

function refreshRestoredClient() {
  closePageOverlays();
  return loadClientDetail();
}

async function loadClientDetail() {
  const requestOptions = getPageRequestOptions();
  const { signal } = requestOptions;
  if (signal.aborted) return;
  clearClientDetail();
  clientError.hidden = true;
  retryClientButton.hidden = true;

  if (!Number.isInteger(clientId) || clientId < 1) {
    renderDetailError(clientError, 404, retryClientButton);
    return;
  }

  try {
    const client = await getClientById(clientId, requestOptions);
    if (signal.aborted) return;
    if (!client) {
      renderDetailError(clientError, 404, retryClientButton);
      return;
    }

    const relationsError = await renderClient(client, requestOptions);
    if (signal.aborted) return;
    if (relationsError) throw relationsError;

    clientDetail.hidden = false;
    clientActions.hidden = false;
    showCreatedClientBackupNotice(client.id);
  } catch (error) {
    if (signal.aborted) return;
    clearClientDetail();
    renderDetailError(clientError, error.status, retryClientButton);
  }
}

function clearClientDetail() {
  clientDetail.hidden = true;
  clientActions.hidden = true;
  document.title = "Cliente";
  projectsPagination.clear();
  tagsPagination.clear();
  for (const field of clientDetail.querySelectorAll(
    "#client-title, #client-status, #client-cif, #client-phone, " +
      "#assign-users, #client-users-status, [data-backup-status]",
  )) {
    field.textContent = "";
  }
  const backupActions = clientDetail.querySelector(".client-backup-actions");
  backupActions.hidden = true;
  for (const button of document.querySelectorAll(
    ".client-actions button, .client-backup-actions button",
  )) {
    button.onclick = null;
    button.disabled = false;
  }
}

async function renderClient(clientData, requestOptions) {
  const { signal } = requestOptions;
  if (signal.aborted) return null;

  const [projectsError, tagsError] = await Promise.all([
    projectsPagination.load(),
    tagsPagination.load(),
  ]);
  if (signal.aborted) return null;

  renderClientInformation(clientData);
  configureClientBackupActions(clientData, currentUser?.role, () =>
    reloadClient(clientData.id, requestOptions),
  );
  const canModifyClient = hasWriterRole(currentUser);
  configureEditAction(clientData, canModifyClient);
  configureFavoriteAction(clientData);
  configureDeleteAction(clientData, canModifyClient);
  return projectsError ?? tagsError;
}

async function reloadClient(clientId, requestOptions) {
  if (requestOptions.signal.aborted) return;
  const clientData = await getClientById(clientId, requestOptions);
  await renderClient(clientData, requestOptions);
}

function renderClientInformation(clientData) {
  document.title = `${clientData.name} - Sprinde`;
  document.querySelector("#client-title").textContent = clientData.name;
  document.querySelector("#client-cif").textContent = clientData.cif;
  document.querySelector("#client-phone").textContent = clientData.phone;

  const status = document.querySelector("#client-status");
  status.textContent = clientData.is_active ? "Activo" : "Inactivo";
  status.classList.toggle("client-status--active", clientData.is_active);
  status.classList.toggle("client-status--inactive", !clientData.is_active);
}

async function loadProjectsPage(page, requestOptions) {
  const pageSize = 20;
  const offset = (page - 1) * pageSize;
  const response = await getProjectByClientId(
    clientId,
    pageSize,
    offset,
    requestOptions,
  );
  return {
    items: response.items,
    hasMore: offset + response.items.length < response.total,
  };
}

function createProjectListItem(project) {
  const listItem = document.createElement("li");
  const link = document.createElement("a");

  link.href = `./project.html?id=${project.id}`;
  link.textContent = project.name;
  listItem.append(link);

  return listItem;
}

function createTagListItem(tag) {
  const listItem = document.createElement("li");
  const name = document.createElement("strong");
  const details = document.createElement("span");

  name.textContent = `${tag.tag_type} · ${tag.brand} ${tag.model}`;
  details.className = "client-tag-details";
  details.textContent = `MAC: ${tag.mac || "—"} · IP: ${tag.ip || "—"}`;
  listItem.append(name, details);

  return listItem;
}

function configureEditAction(clientData, canModifyClient) {
  const editButton = document.querySelector(".button-edit-client");
  editButton.hidden = !canModifyClient;
  if (!canModifyClient) return;

  editButton.onclick = async () => {
    if (document.querySelector(".modal-overlay")) return;

    const requestOptions = getPageRequestOptions();
    const { signal } = requestOptions;
    editButton.disabled = true;
    try {
      const modal = await createEditModalClient(clientData, (savedClient) =>
        renderClient(savedClient, requestOptions),
      );
      if (!signal.aborted) document.body.append(modal);
    } catch (error) {
      if (signal.aborted) return;
      showNotification({
        type: "error",
        title: "No se ha podido abrir la edición del cliente",
        message: error.message,
        duration: 7000,
      });
    } finally {
      if (!signal.aborted) editButton.disabled = false;
    }
  };
}

function configureFavoriteAction(clientData) {
  const favoriteButton = document.querySelector("#button-favorite-client");
  updateFavoriteButton(favoriteButton, clientData.is_favorite);

  favoriteButton.onclick = () =>
    toggleFavoriteClient(clientData, favoriteButton);
}

async function toggleFavoriteClient(clientData, favoriteButton) {
  const { signal } = getPageRequestOptions();
  favoriteButton.disabled = true;
  const wasFavorite = clientData.is_favorite;

  try {
    await updateClientFavoriteStatus(clientData.id, wasFavorite);
    if (signal.aborted) return;
    clientData.is_favorite = !wasFavorite;
    showFavoriteSuccess(wasFavorite);
    updateFavoriteButton(favoriteButton, clientData.is_favorite);
  } catch (error) {
    if (!signal.aborted) showFavoriteError(wasFavorite, error.message);
  } finally {
    if (!signal.aborted) favoriteButton.disabled = false;
  }
}

async function updateClientFavoriteStatus(clientId, wasFavorite) {
  if (wasFavorite) {
    await unfavoriteClient(clientId);
    return;
  }

  await favoriteClient(clientId);
}

function updateFavoriteButton(button, isFavorite) {
  button.textContent = isFavorite
    ? "Quitar de favoritos"
    : "Añadir a favoritos";
}

function showFavoriteSuccess(wasFavorite) {
  showNotification({
    type: "success",
    title: wasFavorite
      ? "Cliente eliminado de favoritos"
      : "Cliente añadido a favoritos",
    message: wasFavorite
      ? "Se ha eliminado de favoritos correctamente"
      : "Se ha añadido a favoritos correctamente",
  });
}

function showFavoriteError(wasFavorite, message) {
  showNotification({
    type: "error",
    title: wasFavorite
      ? "Error al eliminar de favoritos"
      : "Error al añadirlo a favoritos",
    message,
  });
}

function configureDeleteAction(clientData, canModifyClient) {
  const deleteButton = document.querySelector(".button-delete-client");
  deleteButton.hidden = !canModifyClient;
  if (!canModifyClient) return;

  deleteButton.onclick = () => {
    if (document.querySelector(".confirm-overlay")) return;

    const { signal } = getPageRequestOptions();
    const confirmModal = createConfirmModal(
      "Borrar cliente",
      `¿Estás seguro de que deseas borrar el cliente "${clientData.name}"?`,
      () => deleteClientAndRedirect(clientData.id, signal),
    );

    document.body.append(confirmModal);
  };
}

async function deleteClientAndRedirect(clientId, signal) {
  await deleteClientById(clientId);
  setTimeout(() => {
    if (!signal.aborted) window.location.href = "./clients.html";
  }, 1000);
}
