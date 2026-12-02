import {
  getClientBackup,
  requestClientBackupImport,
} from "../api/client-backup.api.js";
import { showNotification } from "../components/notifications.js";

const IMPORT_NOTICE_KEY = "createdClientBackup";
const IMPORTING_MESSAGE = "Importando…";
const BACKUP_DOWNLOAD_ROLES = ["ADMIN", "USER", "GUEST"];
const BACKUP_RESTORE_ROLES = ["ADMIN", "USER"];

export function configureClientBackupActions(client, role, onRestore) {
  const actions = document.querySelector(".client-backup-actions");
  const downloadButtons = actions.querySelectorAll("[data-backup-format]");
  const restoreButton = actions.querySelector("[data-backup-import]");
  const statusMessage = actions.querySelector("[data-backup-status]");
  const actionButtons = [...downloadButtons, restoreButton];

  actions.hidden = !BACKUP_DOWNLOAD_ROLES.includes(role);
  restoreButton.hidden = !BACKUP_RESTORE_ROLES.includes(role);
  restoreButton.onclick = () =>
    openClientBackupImportDialog({ client, onRestore });

  for (const downloadButton of downloadButtons) {
    downloadButton.onclick = () => {
      const format = downloadButton.dataset.backupFormat;
      return exportClientBackup(
        client.id,
        format,
        actionButtons,
        statusMessage,
      );
    };
  }
}

async function exportClientBackup(
  clientId,
  format,
  actionButtons,
  statusMessage,
) {
  const formatLabel = format.toUpperCase();
  setBackupActionsDisabled(actionButtons, true);
  statusMessage.textContent = `Exportando ${formatLabel}…`;

  try {
    const { file, filename } = await getClientBackup(clientId, format);
    downloadBackupFile(file, filename);
    statusMessage.textContent = `Descarga ${formatLabel} iniciada.`;
  } catch (error) {
    statusMessage.textContent = error.message;
  } finally {
    setBackupActionsDisabled(actionButtons, false);
  }
}

function setBackupActionsDisabled(actionButtons, isDisabled) {
  for (const button of actionButtons) {
    button.disabled = isDisabled;
  }
}

//Automatiza la descarga del archivo
function downloadBackupFile(file, filename) {
  const downloadUrl = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  //Lo borra después de 1 segundo
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}

export function openClientBackupImportDialog({ client, onRestore } = {}) {
  if (
    document.querySelector(".modal-overlay, .confirm-overlay, dialog[open]")
  ) {
    return;
  }

  const modal = createClientBackupImportDialog(client);

  modal.fileInput.addEventListener("change", () => {
    showImportStatus(modal, "");
    clearProjectChoices(modal);
  });

  modal.cancelButton.addEventListener("click", () => modal.dialog.close());
  modal.dialog.addEventListener("close", () => modal.dialog.remove());
  modal.dialog.addEventListener("cancel", (event) => {
    if (modal.submitButton.disabled) {
      event.preventDefault();
    }
  });
  modal.form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await submitClientBackupImport(modal, client, onRestore);
  });

  document.body.append(modal.dialog);
  modal.dialog.showModal();
}

function createClientBackupImportDialog(client) {
  const dialog = document.createElement("dialog");
  dialog.classList.add("client-backup-modal");

  const title = document.createElement("h2");

  const description = document.createElement("p");

  if (client) {
    title.textContent = "Importar copia";
    description.textContent =
      `Se actualizará la ficha de ${client.name} y su estado. ` +
      "La copia sustituirá sus dispositivos y los recursos de los proyectos incluidos.";
  } else {
    title.textContent = "Crear cliente desde copia";
    description.textContent =
      "Selecciona la copia para crear un cliente con sus datos y relaciones.";
  }

  const { fileField, fileInput, selectFileButton } = createImportFileField();
  const { projectFieldset, projectCheckboxContainer } = createProjectField();
  const { actions, cancelButton, submitButton } = createImportActions();

  const statusMessage = document.createElement("p");
  statusMessage.classList.add("client-backup-message");
  statusMessage.setAttribute("role", "status");

  const form = document.createElement("form");
  form.append(fileField, projectFieldset, statusMessage, actions);
  dialog.append(title, description, form);

  return {
    dialog,
    form,
    fileInput,
    selectFileButton,
    projectFieldset,
    projectCheckboxContainer,
    statusMessage,
    cancelButton,
    submitButton,
  };
}

function createImportFileField() {
  const fileField = document.createElement("div");
  fileField.classList.add("client-backup-file-field");

  const fileInput = document.createElement("input");
  fileInput.id = "client-backup-file";
  fileInput.type = "file";
  fileInput.accept = ".json,.csv";
  fileInput.hidden = true;

  const selectFileButton = createBackupButton(
    "button",
    "Seleccionar archivo JSON o CSV",
  );
  selectFileButton.autofocus = true;
  selectFileButton.addEventListener("click", () => fileInput.click());

  const noFileMessage = "Ningún archivo seleccionado";
  const fileName = document.createElement("span");
  fileName.setAttribute("role", "status");
  fileName.textContent = noFileMessage;

  fileInput.addEventListener("change", () => {
    fileName.textContent = fileInput.files[0]?.name ?? noFileMessage;
  });

  fileField.append(fileInput, selectFileButton, fileName);
  return { fileField, fileInput, selectFileButton };
}

function createProjectField() {
  const projectFieldset = document.createElement("fieldset");
  projectFieldset.hidden = true;

  const legend = document.createElement("legend");
  legend.textContent = "Confirma los proyectos que se deben vincular";

  const projectCheckboxContainer = document.createElement("div");

  projectFieldset.append(legend, projectCheckboxContainer);
  return { projectFieldset, projectCheckboxContainer };
}

function createImportActions() {
  const cancelButton = createBackupButton("button", "Cancelar");
  const submitButton = createBackupButton("submit", "Importar");

  const actions = document.createElement("div");
  actions.classList.add("modal-actions");
  actions.append(cancelButton, submitButton);

  return { actions, cancelButton, submitButton };
}

function createBackupButton(type, text) {
  const button = document.createElement("button");
  button.classList.add("client-backup-button");
  button.type = type;
  button.textContent = text;
  return button;
}

async function submitClientBackupImport(modal, client, onRestore) {
  if (modal.submitButton.disabled) {
    return;
  }

  const file = modal.fileInput.files[0];
  if (!file) {
    showImportStatus(modal, "Selecciona un archivo JSON o CSV.", true);
    modal.selectFileButton.focus();
    return;
  }

  const confirmedProjectIds = getConfirmedProjectIds(
    modal.projectCheckboxContainer,
  );
  setImportInProgress(modal, true);
  showImportStatus(modal, IMPORTING_MESSAGE);

  let result;
  try {
    result = await requestClientBackupImport(
      file,
      client?.id,
      confirmedProjectIds,
    );
  } catch (error) {
    showImportError(modal, error, confirmedProjectIds);
    return;
  } finally {
    setImportInProgress(modal, false);
  }

  modal.dialog.close();
  await finishClientBackupImport(result, client, onRestore);
}

function getConfirmedProjectIds(projectCheckboxContainer) {
  const checkedInputs =
    projectCheckboxContainer.querySelectorAll("input:checked");
  const projectIds = [];
  for (const input of checkedInputs) {
    projectIds.push(Number(input.value));
  }

  return projectIds;
}

function setImportInProgress(modal, isImporting) {
  modal.submitButton.disabled = isImporting;
  modal.cancelButton.disabled = isImporting;
  modal.selectFileButton.disabled = isImporting;
  modal.fileInput.disabled = isImporting;
  modal.projectFieldset.disabled = isImporting;
  modal.submitButton.textContent = isImporting ? IMPORTING_MESSAGE : "Importar";
}

function showImportStatus(modal, message, isError = false) {
  modal.statusMessage.classList.toggle("client-backup-message--error", isError);
  modal.statusMessage.textContent = message;
}

function showImportError(modal, error, confirmedProjectIds) {
  const location = error.location ? ` (${error.location})` : "";
  showImportStatus(modal, `${error.message}${location}`, true);

  if (error.code === "unassigned_projects" && error.projects?.length) {
    showProjectChoices(modal, error.projects, confirmedProjectIds);
    return;
  }

  if (error.location === "projects") {
    clearProjectChoices(modal);
  }
}

function showProjectChoices(modal, projects, confirmedProjectIds) {
  modal.projectFieldset.hidden = false;
  const projectCheckboxLabels = projects.map((project) => {
    const isChecked = confirmedProjectIds.includes(project.id);
    return createProjectCheckboxLabel(project, isChecked);
  });
  modal.projectCheckboxContainer.replaceChildren(...projectCheckboxLabels);
}

function clearProjectChoices(modal) {
  modal.projectCheckboxContainer.replaceChildren();
  modal.projectFieldset.hidden = true;
}

function createProjectCheckboxLabel(project, isChecked) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.value = project.id;
  input.checked = isChecked;
  input.required = true;
  label.append(input, document.createTextNode(project.name));
  return label;
}

async function finishClientBackupImport(result, client, onRestore) {
  if (!client) {
    sessionStorage.setItem(IMPORT_NOTICE_KEY, JSON.stringify(result));
    window.location.assign(`./client.html?id=${result.client_id}`);
    return;
  }

  showImportSuccess(result, "Copia restaurada");
  try {
    await onRestore();
  } catch {
    showNotification({
      type: "info",
      title: "Recarga la ficha",
      message: "La copia se aplicó. Recarga para consultar los cambios.",
    });
  }
}

export function showCreatedClientBackupNotice(clientId) {
  const storedImportResult = sessionStorage.getItem(IMPORT_NOTICE_KEY);
  if (!storedImportResult) {
    return;
  }

  const result = JSON.parse(storedImportResult);
  if (result.client_id !== clientId) {
    return;
  }

  sessionStorage.removeItem(IMPORT_NOTICE_KEY);
  showImportSuccess(result, "Cliente creado desde copia");
}

function showImportSuccess(result, title) {
  showNotification({
    type: "success",
    title,
    message: `Altas ${result.created}, cambios ${result.updated}, bajas ${result.deleted}, vinculaciones ${result.linked}.`,
  });
}
