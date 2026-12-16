import { getLightClients } from "../api/client.api.js";
import { setFullProject } from "../api/project.api.js";
import { showFieldErrors } from "../components/field-errors.js";
import {
  createHeader,
  getPageRequestOptions,
  loadSessionWithRetry,
} from "../components/header.js";
import { showNotification } from "../components/notifications.js";
import { hasWriterRole } from "../utils/writer-role.js";
import { configureUrlInput, validateUrlInput } from "../utils/project-url.js";

await start();

async function start() {
  const currentUser = await loadSessionWithRetry();
  if (!currentUser) return;

  if (!hasWriterRole(currentUser)) {
    sessionStorage.setItem("projectWriteDenied", "true");
    window.location.replace("../index.html");
    return;
  }

  const form = document.querySelector("#project-form");
  const loadExistingClients = configureProjectForm(form, currentUser);
  document.querySelector("#header-container").append(
    createHeader(currentUser, "./profile.html", loadExistingClients),
  );
  form.hidden = false;
}

export function configureProjectForm(form, currentUser) {
  const loadExistingClients = configureClientSelection(form, currentUser.role === "ADMIN");
  configureCollectionSections(form);
  form.noValidate = true;
  form.addEventListener("submit", (event) => submitProject(event, form));
  return loadExistingClients;
}

function configureCollectionSections(form) {
  form.querySelectorAll('[data-action="add-item"]').forEach((button) => {
    button.addEventListener("click", () => {
      addCollectionItem(button.closest("[data-collection]"));
    });
  });

  form.addEventListener("click", (event) => {
    const removeButton = event.target.closest('[data-action="remove-item"]');

    if (!removeButton) return;

    removeButton.closest(".collection-item").remove();
  });
}

async function submitProject(event, form) {
  event.preventDefault();
  const clientSelect = form.elements["existing-client-id"];
  if (clientSelect.required && clientSelect.disabled) return;
  const { signal } = getPageRequestOptions();

  if (!validateRequiredFields(form)) {
    return;
  }

  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  const project = buildProjectData(form);
  const fields = getProjectFields(form);
  const submittedValues = {};
  for (const [name, field] of Object.entries(fields)) {
    submittedValues[name] = field.value;
  }

  try {
    await setFullProject(project);
    if (!signal.aborted) window.location.href = "../index.html";
  } catch (error) {
    if (signal.aborted) return;

    // Un error solo corresponde al valor que se envió al servidor.
    const unchangedFields = {};
    for (const [name, field] of Object.entries(fields)) {
      if (field.value === submittedValues[name]) {
        unchangedFields[name] = field;
      }
    }

    if (showFieldErrors(error, unchangedFields)) {
      return;
    }

    showNotification({
      type: "error",
      title: "No se pudo guardar el proyecto",
      message: error.message,
      duration: 7000,
    });
  }
}

function getProjectFields(form) {
  const fields = {
    name: form.elements["project-name"],
    description: form.elements.description,
    client_id: form.elements["existing-client-id"],
    "client.name": form.elements["client-name"],
    "client.cif": form.elements.cif,
    "client.phone": form.elements.phone,
  };

  // Conservar la fila enviada aunque se eliminen otras durante la petición.
  const sections = form.querySelectorAll("[data-collection]");
  for (const section of sections) {
    const collection = section.dataset.collection;
    const rows = section.querySelectorAll(".collection-item");
    for (const [index, row] of rows.entries()) {
      const rowPath = `${collection}.${index}`;
      for (const input of row.querySelectorAll("[data-field]")) {
        const fieldPath = `${rowPath}.${input.dataset.field}`;
        fields[fieldPath] = input;
      }
    }
  }

  return fields;
}

function getUrlErrorElement(input) {
  const item = input.closest(".collection-item");
  return item.querySelector(".project-url-error");
}

function validateRequiredFields(form) {
  const requiredFields = form.querySelectorAll("[required]:not(:disabled)");

  for (const field of requiredFields) {
    if (field.type === "url") {
      const errorElement = getUrlErrorElement(field);
      if (!validateUrlInput(field, errorElement)) return false;
      continue;
    }

    if (field.value.trim() === "") {
      showNotification({
        type: "warning",
        title: "Campos obligatorios",
        message: "Completa todos los campos antes de guardar el proyecto.",
      });
      field.focus();
      return false;
    }
  }

  return true;
}

function buildProjectData(form) {
  const projectData = {
    name: form.elements["project-name"].value.trim(),
    description: form.elements.description.value.trim() || null,
    is_active: true,
    environments: getCollectionData(form, "environments"),
    repositories: getCollectionData(form, "repositories"),
    services: getCollectionData(form, "services"),
    domains: getCollectionData(form, "domains"),
    commands: getCollectionData(form, "commands"),
    links: getCollectionData(form, "links"),
    notes: getCollectionData(form, "notes"),
  };
  const selectedClientId = Number(form.elements["existing-client-id"].value);

  if (selectedClientId) {
    projectData.client_id = selectedClientId;
    return projectData;
  }

  projectData.client = {
    name: form.elements["client-name"].value.trim(),
    cif: form.elements.cif.value.trim() || null,
    phone: form.elements.phone.value.trim(),
  };

  return projectData;
}

function addCollectionItem(fieldset) {
  const templateId = fieldset.dataset.template;
  const template = document.querySelector(`#${templateId}`);
  const list = fieldset.querySelector(".collection-list");
  const newItem = template.content.cloneNode(true);
  const urlInput = newItem.querySelector('[data-field="url"]');
  if (urlInput) {
    const errorElement = getUrlErrorElement(urlInput);
    configureUrlInput(urlInput, errorElement);
  }

  list.append(newItem);
}

function getCollectionData(form, collectionName) {
  const fieldset = form.querySelector(`[data-collection="${collectionName}"]`);
  const items = fieldset.querySelectorAll(".collection-item");

  return Array.from(items).map((item) => {
    const fields = item.querySelectorAll("[data-field]");
    const itemData = {};

    fields.forEach((field) => {
      const name = field.dataset.field;
      itemData[name] = name === "instruction" ? field.value : field.value.trim();
    });

    return itemData;
  });
}

function configureClientSelection(form, canCreateClient) {
  const clientSection = getClientSection(form);
  const { existingClientSelect, useExistingClientButton, retryButton, status } =
    clientSection;
  const submitButton = form.querySelector("#save-project");
  let selectedClientId = "";

  if (canCreateClient) {
    clientSection.cancelSelectionButton.addEventListener("click", () => {
      selectedClientId = "";
      showNewClientFields(clientSection);
      updateSubmitButton();
    });

    useExistingClientButton.addEventListener("click", () => {
      showExistingClientSelect(clientSection);
      updateSubmitButton();
    });
  } else {
    useExistingClientButton.hidden = true;
    clientSection.cancelSelectionButton.hidden = true;
    showExistingClientSelect(clientSection);
    existingClientSelect.addEventListener("change", updateSubmitButton);
  }

  retryButton.addEventListener("click", loadExistingClients);
  loadExistingClients();
  return loadExistingClients;

  async function loadExistingClients() {
    const requestOptions = getPageRequestOptions();
    const { signal } = requestOptions;
    if (signal.aborted) return;
    if (!existingClientSelect.disabled) {
      selectedClientId = existingClientSelect.value;
    }
    existingClientSelect.replaceChildren(new Option("Selecciona un cliente", ""));
    existingClientSelect.disabled = true;
    useExistingClientButton.disabled = true;
    retryButton.hidden = true;
    updateSubmitButton();
    status.textContent = "Cargando clientes existentes…";

    try {
      const clients = await loadAvailableClients(requestOptions);
      if (signal.aborted) return;

      if (!canCreateClient && clients.length === 0) {
        selectedClientId = "";
        status.textContent = "No tienes clientes asignados para crear un proyecto.";
        retryButton.hidden = false;
        return;
      }

      populateClientSelect(existingClientSelect, clients);
      const selectionAvailable = clients.some(
        (client) => String(client.id) === selectedClientId,
      );
      status.textContent = "";
      if (selectedClientId && !selectionAvailable) {
        selectedClientId = "";
        status.textContent =
          "El cliente seleccionado ya no está disponible. Selecciona otro cliente.";
      }

      existingClientSelect.value = selectedClientId;
      existingClientSelect.disabled = false;
      useExistingClientButton.disabled = false;
      updateSubmitButton();
    } catch {
      if (signal.aborted) return;
      status.textContent = "No se han podido cargar los clientes existentes.";
      retryButton.hidden = false;
    }
  }

  function updateSubmitButton() {
    submitButton.disabled =
      (existingClientSelect.required && existingClientSelect.disabled) ||
      (!canCreateClient && !existingClientSelect.value);
  }
}

function getClientSection(form) {
  const newClientFields = form.querySelector("#new-client-fields");

  return {
    cancelSelectionButton: form.querySelector("#cancel-existing-client"),
    useExistingClientButton: form.querySelector("#use-existing-client"),
    existingClientContainer: form.querySelector("#existing-client-container"),
    existingClientSelect: form.querySelector("#existing-client-select"),
    retryButton: form.querySelector("#retry-existing-clients"),
    status: form.querySelector("#existing-client-status"),
    newClientFields,
    newClientInputs: newClientFields.querySelectorAll("input"),
  };
}

function showNewClientFields(clientSection) {
  clientSection.existingClientContainer.hidden = true;
  clientSection.existingClientSelect.required = false;
  clientSection.existingClientSelect.value = "";
  clientSection.newClientFields.hidden = false;

  clientSection.newClientInputs.forEach((input) => {
    input.disabled = false;
    input.value = "";
  });
}

function showExistingClientSelect(clientSection) {
  clientSection.existingClientContainer.hidden = false;
  clientSection.existingClientSelect.required = true;
  clientSection.newClientFields.hidden = true;

  clientSection.newClientInputs.forEach((input) => {
    input.disabled = true;
  });
}

async function loadAvailableClients(requestOptions) {
  const clients = await getLightClients("clients", requestOptions);

  return clients.filter((client) => client.id && client.name);
}

function populateClientSelect(select, clients) {
  clients.forEach((client) => {
    const option = document.createElement("option");

    option.value = client.id;
    option.textContent = client.name;
    select.append(option);
  });
}
