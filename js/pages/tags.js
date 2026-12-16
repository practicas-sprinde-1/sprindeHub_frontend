import { getProfileForProtectedPage } from "../api/profile.api.js";
import { deleteTag, getTags } from "../api/tag.api.js";
import { getClientById, getLightClients } from "../api/client.api.js";
import {
  closePageOverlays,
  createHeader,
  getPageRequestOptions,
} from "../components/header.js";
import { createPaginatedTable } from "../components/paginated-table.js";
import { openNewClientModal } from "../features/client-create-modal.js";
import { openNewTagModal } from "../features/tag-create-modal.js";
import { createEditTagModal } from "../features/tag-edit-modal.js";
import { createConfirmModal } from "../features/confirm-modal.js";
import { showNotification } from "../components/notifications.js";
import { hasWriterRole } from "../utils/writer-role.js";

const headerContainer = document.querySelector("#header-container");
const tableBody = document.querySelector("#tags-table-body");
const tableStatusMessage = document.querySelector("#tags-status");
const retryTagsButton = document.querySelector("#retry-tags");
const searchInput = document.querySelector("#input-tags");
const recordsPerPageSelect = document.querySelector("#records-per-page");
const previousPageButton = document.querySelector("#previous-page");
const nextPageButton = document.querySelector("#next-page");
const pageInformation = document.querySelector("#page-information");
const createTagButton = document.querySelector("#button-new-tag");
const editTagButton = document.querySelector("#button-edit-tag");
const tagEditStatus = document.querySelector("#tag-edit-status");
const deleteTagButton = document.querySelector("#button-delete-tag");
const createClientButton = document.querySelector("#button-new-client");

let selectedTag = null;
let isLoadingTags = false;
let isTagActionInProgress = false;

let currentUser;
let tagsTable;

retryTagsButton.addEventListener("click", () => {
  if (currentUser) {
    loadTags();
  } else {
    start();
  }
});

await start();

async function start() {
  retryTagsButton.hidden = true;

  try {
    currentUser = await getProfileForProtectedPage();
  } catch {
    showTableStatus("No se ha podido comprobar la sesión.");
    retryTagsButton.hidden = false;
    return;
  }

  if (!currentUser) return;

  configureTagsTable();
  configureHeader();
  registerEventListeners();
  await loadTags();
}

function configureTagsTable() {
  tagsTable = createPaginatedTable({
    tableBody,
    searchInput,
    recordsPerPageSelect,
    previousPageButton,
    nextPageButton,
    pageInformation,
    loadPage: loadTagsPage,
    createRow: createTagRow,
    getRequestOptions: getPageRequestOptions,
    onLoad: () => {
      isLoadingTags = true;
      retryTagsButton.hidden = true;
      clearTagSelection();
      updateTagActionButtons();
      showTableStatus("Cargando dispositivos...");
    },
    onLoadSuccess: updateTableStatus,
    onLoadError: () => {
      tableBody.replaceChildren();
      showTableStatus("No se han podido cargar los dispositivos.");
      retryTagsButton.hidden = false;
    },
    onLoadEnd: () => {
      isLoadingTags = false;
      updateTagActionButtons();
    },
  });
}

function configureHeader() {
  const header = createHeader(currentUser, "./profile.html", refreshRestoredTags);
  headerContainer.append(header);
}

function registerEventListeners() {
  if (currentUser.role === "ADMIN") {
    createClientButton.hidden = false;
    createClientButton.addEventListener("click", openCreateClientModal);
  }

  if (!hasWriterRole(currentUser)) return;
  createTagButton.hidden = false;
  editTagButton.hidden = false;
  deleteTagButton.hidden = false;
  createTagButton.addEventListener("click", openCreateTagModal);
  editTagButton.addEventListener("click", openEditTagModal);
  deleteTagButton.addEventListener("click", openDeleteTagConfirmation);
}

function loadTags() {
  return tagsTable.load();
}

function refreshRestoredTags() {
  closePageOverlays();
  isTagActionInProgress = false;
  return tagsTable.reload();
}

async function loadTagsPage({ limit, offset, search, requestOptions }) {
  const tags = await getTags(limit, offset, search, requestOptions);
  if (tags.length === 0) return { items: [], limit, offset };

  const activeClients = await getLightClients("clients", requestOptions);

  const clientsById = await loadClientsForTags(
    tags,
    activeClients,
    requestOptions,
  );

  const items = [];
  for (const tag of tags) {
    const client = clientsById.get(tag.client_id);
    items.push({ ...tag, client });
  }

  return { items, limit, offset };
}

async function loadClientsForTags(tags, activeClients, requestOptions) {
  const clientsById = new Map();

  for (const client of activeClients) {
    clientsById.set(client.id, client);
  }

  // El listado ligero puede omitir clientes archivados o fuera de su límite.
  for (const tag of tags) {
    const clientId = tag.client_id;
    if (clientsById.has(clientId)) continue;

    const client = await getClientById(clientId, requestOptions);
    clientsById.set(clientId, client);
  }

  return clientsById;
}

function refreshTagsAfterCreate() {
  searchInput.value = "";
  return tagsTable.setFilters({});
}

function updateTableStatus(tags, search) {
  if (tags.length > 0) {
    showTableStatus("");
    return;
  }

  if (search) {
    showTableStatus("No se han encontrado dispositivos para esta búsqueda.");
    return;
  }

  showTableStatus("No hay dispositivos disponibles.");
}

function showTableStatus(message) {
  tableStatusMessage.textContent = message;
  tableStatusMessage.hidden = !message;
}

function createTagRow(tag) {
  const row = document.createElement("tr");
  row.tabIndex = 0;
  row.addEventListener("click", () => selectTag(tag, row));
  row.append(
    createClientLinkCell(tag.client),
    createCenteredTextCell(tag.tag_type),
    createCenteredTextCell(tag.brand),
    createCenteredTextCell(tag.model),
    createCenteredTextCell(tag.mac),
    createCenteredTextCell(tag.ip),
  );
  return row;
}

function createClientLinkCell(client) {
  const cell = document.createElement("td");
  const clientLink = document.createElement("a");
  clientLink.className = "client-link";
  clientLink.href = `./client.html?id=${client.id}`;
  clientLink.textContent = client.name;
  cell.append(clientLink);
  return cell;
}

function createCenteredTextCell(text) {
  const cell = document.createElement("td");
  cell.className = "cell-centered";
  cell.textContent = text || "—";
  return cell;
}

function selectTag(tag, row) {
  if (isLoadingTags) {
    return;
  }

  clearTagSelection();
  selectedTag = tag;
  row.classList.add("tag-row-selected");
  updateTagActionButtons();
}

function clearTagSelection() {
  selectedTag = null;
  const selectedRow = tableBody.querySelector(".tag-row-selected");
  selectedRow?.classList.remove("tag-row-selected");
}

function updateTagActionButtons() {
  if (!hasWriterRole(currentUser)) return;
  const shouldDisableTagActions = isLoadingTags || isTagActionInProgress;
  const isClientArchived = selectedTag?.client.is_active === false;
  editTagButton.disabled = shouldDisableTagActions || isClientArchived;
  deleteTagButton.disabled = shouldDisableTagActions;
  tagEditStatus.textContent = isClientArchived
    ? "El cliente está archivado. Puedes consultar el dispositivo, pero no modificarlo."
    : "";
}

function hasOpenModal() {
  const openModal = document.querySelector(
    ".modal-overlay, .confirm-overlay, dialog[open]",
  );
  return openModal !== null;
}

function notifyMissingSelection(actionDescription) {
  showNotification({
    type: "info",
    title: "Selecciona un dispositivo",
    message: `Selecciona una fila de la tabla antes de ${actionDescription} el dispositivo.`,
  });
}

function openCreateTagModal() {
  if (isTagActionInProgress || hasOpenModal()) {
    return;
  }

  const { signal } = getPageRequestOptions();
  openNewTagModal(() => {
    if (!signal.aborted) return refreshTagsAfterCreate();
  });
}

function openCreateClientModal() {
  if (isTagActionInProgress || hasOpenModal()) {
    return;
  }

  openNewClientModal();
}

function openEditTagModal() {
  if (editTagButton.disabled || hasOpenModal()) {
    return;
  }

  if (selectedTag === null) {
    notifyMissingSelection("modificar");
    return;
  }

  const { signal } = getPageRequestOptions();
  const editModal = createEditTagModal(selectedTag, () => {
    if (!signal.aborted) return loadTags();
  });
  document.body.append(editModal);
  editModal.showModal();
}

function openDeleteTagConfirmation() {
  if (isLoadingTags || isTagActionInProgress || hasOpenModal()) {
    return;
  }

  if (selectedTag === null) {
    notifyMissingSelection("borrar");
    return;
  }

  const tagIdToDelete = selectedTag.id;
  const { signal } = getPageRequestOptions();
  const tagType = selectedTag.tag_type || "Sin tipo";
  const confirmModal = createConfirmModal(
    "Borrar dispositivo",
    `¿Estás seguro de que deseas borrar el dispositivo "${tagType}" (ID ${tagIdToDelete})?`,
    async () => {
      // El bloqueo cubre el borrado y la recarga de la tabla.
      isTagActionInProgress = true;
      updateTagActionButtons();

      try {
        await deleteTag(tagIdToDelete);
        if (signal.aborted) return;
        await loadTags();
        if (signal.aborted) return;
        showNotification({
          type: "success",
          title: "Dispositivo borrado",
          message: "El dispositivo se ha borrado correctamente.",
        });
      } finally {
        if (!signal.aborted) {
          isTagActionInProgress = false;
          updateTagActionButtons();
        }
      }
    },
  );

  document.body.append(confirmModal);
}
