import { requireCachedUser } from "../api/methods.js";
import { createPaginatedTable } from "../components/paginated-table.js";
import { getClientById } from "../api/client.api.js";
import { getCommandById } from "../api/command.api.js";
import { getDomainById } from "../api/domain.api.js";
import { getEnvironmentById } from "../api/environment.api.js";
import { getLinkById } from "../api/link.api.js";
import { getLogAuthors, getLogsPage } from "../api/log.api.js";
import { getNoteById } from "../api/note.api.js";
import { getProjectById } from "../api/project.api.js";
import { getRepositoryById } from "../api/repository.api.js";
import { getServiceById } from "../api/service.api.js";
import { getTagById } from "../api/tag.api.js";
import { createHeader, getPageRequestOptions } from "../components/header.js";
import { createLogsFilterBar } from "../components/logs-filter-bar.js";
import { showNotification } from "../components/notifications.js";

const ENTITY_LOADERS = {
  CLIENT: getClientById,
  PROJECT: getProjectById,
  COMMAND: getCommandById,
  DOMAIN: getDomainById,
  ENVIRONMENT: getEnvironmentById,
  LINK: getLinkById,
  NOTE: getNoteById,
  REPOSITORY: getRepositoryById,
  SERVICE: getServiceById,
  TAG: getTagById,
};

const logsTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const currentUser = requireCachedUser();
const canViewLogs = currentUser && checkUserAccess(currentUser);

const tableBody = document.querySelector("#logs-table-body");
const tableStatusMessage = document.querySelector("#logs-status");
const searchInput = document.querySelector("#input-logs");
const filtersContainer = document.querySelector("#filters-container");
const recordsPerPageSelect = document.querySelector("#records-per-page");
const previousPageButton = document.querySelector("#previous-page");
const nextPageButton = document.querySelector("#next-page");
const pageInformation = document.querySelector("#page-information");

function refreshRestoredLogs() {
  return logsTable.reload();
}

function checkUserAccess(currentUser) {
  const headerContainer = document.querySelector("#header-container");
  const isAdmin = currentUser.role === "ADMIN";
  let onRestore;
  if (isAdmin) {
    onRestore = refreshRestoredLogs;
  }

  const header = createHeader(currentUser, "./profile.html", onRestore);
  headerContainer.append(header);

  if (isAdmin) return true;

  showNotification({
    type: "error",
    title: "Acceso no autorizado",
    message: "No tienes acceso a esta página. Contacta con un administrador.",
    duration: 5000,
  });

  setTimeout(() => {
    window.location.href = "../index.html";
  }, 1500);
  return false;
}

function createCell(text = "") {
  const cell = document.createElement("td");
  cell.textContent = text;
  return cell;
}

function createEntityLink({ href, text }) {
  const link = document.createElement("a");
  link.href = href;
  link.className = "project-link";
  link.textContent = text;
  return link;
}

function getEntityLabel(log, entity) {
  if (entity === null) return "Entidad eliminada";
  if (!entity) return `Detalle no disponible (#${log.affected_entity_id})`;

  if (log.affected_entity === "TAG") {
    const brand = entity.brand?.trim() ?? "";
    const model = entity.model?.trim() ?? "";
    const label = `${brand} ${model}`.trim();
    return label || `Dispositivo #${log.affected_entity_id}`;
  }

  if (entity.description) return entity.description;
  if (entity.url) return entity.url;
  return entity.name || "";
}

async function getLinksCell(log, entity, entityRequests) {
  const linksCell = createCell();

  if (entity?.project_id) {
    const project = await getPageEntity(
      entityRequests,
      "PROJECT",
      entity.project_id,
    );

    if (project) {
      linksCell.append(
        createEntityLink({
          href: `./project.html?id=${entity.project_id}`,
          text: project.name,
        }),
      );
    } else {
      linksCell.textContent =
        project === null ? "Proyecto eliminado" : "Proyecto no disponible";
    }
  }

  if (log.affected_entity === "CLIENT" && entity != null) {
    linksCell.append(
      createEntityLink({
        href: `./client.html?id=${entity.id}`,
        text: entity.name,
      }),
    );
  }

  if (log.affected_entity === "PROJECT" && entity != null) {
    linksCell.append(
      createEntityLink({
        href: `./project.html?id=${entity.id}`,
        text: entity.name,
      }),
    );
  }

  return linksCell;
}

async function createLogRow({ log, entityRequests }) {
  const entity = await getPageEntity(
    entityRequests,
    log.affected_entity,
    log.affected_entity_id,
  );

  const author = log.actor_username?.trim() ? log.actor_username : "Autor no registrado";
  const userCell = createCell(author);
  const actionCell = createCell(log.action);
  const entityTypeCell = createCell(log.affected_entity);
  const entityCell = createCell(getEntityLabel(log, entity));
  const dateCell = createCell(
    new Date(log.created_at)
      .toLocaleString("es-ES", { timeZone: logsTimeZone })
      .replaceAll("/", "-"),
  );
  const relatedLinksCell = await getLinksCell(log, entity, entityRequests);

  const row = document.createElement("tr");
  row.append(
    userCell,
    actionCell,
    entityTypeCell,
    entityCell,
    dateCell,
    relatedLinksCell,
  );
  return row;
}

async function loadLogsPage(request) {
  const filters = { ...request.filters, timeZone: logsTimeZone };
  const page = await getLogsPage(
    request.limit,
    request.offset,
    request.search,
    filters,
    request.requestOptions,
  );
  const entityRequests = new Map();
  for (const log of page.items) {
    if (log.entity_exists === false) {
      const key = getEntityKey(log.affected_entity, log.affected_entity_id);
      entityRequests.set(key, Promise.resolve(null));
    }
  }

  return {
    ...page,
    items: page.items.map((log) => ({ log, entityRequests })),
  };
}

function handleFiltersChanged(filters) {
  return logsTable.setFilters(filters);
}

async function renderLogsFilters() {
  let authors = [];
  try {
    authors = await getLogAuthors();
  } catch {
    showNotification({
      type: "error",
      title: "No se han podido cargar los autores del historial",
      message: "El filtro de usuario no está disponible.",
    });
  }

  filtersContainer.appendChild(createLogsFilterBar(handleFiltersChanged, authors));
}

const logsTable = canViewLogs && createPaginatedTable({
  tableBody,
  searchInput,
  recordsPerPageSelect,
  previousPageButton,
  nextPageButton,
  pageInformation,
  loadPage: loadLogsPage,
  getRequestOptions: getPageRequestOptions,
  createRow: createLogRow,
  errorTitle: "Error al cargar los registros",
  onLoad: () => showTableStatus("Cargando registros..."),
  onLoadEnd: () => showTableStatus(""),
});

if (canViewLogs) {
  await Promise.all([renderLogsFilters(), logsTable.load()]);
}

function getEntityKey(entityType, entityId) {
  return `${entityType}:${entityId}`;
}

function getPageEntity(entityRequests, entityType, entityId) {
  const key = getEntityKey(entityType, entityId);
  if (!entityRequests.has(key)) {
    entityRequests.set(key, findEntity(entityType, entityId));
  }
  return entityRequests.get(key);
}

export async function findEntity(entityType, entityId) {
  const loadEntity = ENTITY_LOADERS[entityType];
  if (!loadEntity) return undefined;

  try {
    const requestOptions = getPageRequestOptions();
    return await loadEntity(entityId, requestOptions);
  } catch (error) {
    return error?.status === 404 ? null : undefined;
  }
}

function showTableStatus(message) {
  tableStatusMessage.textContent = message;
  tableStatusMessage.hidden = !message;
}
