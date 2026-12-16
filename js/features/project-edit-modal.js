import { getLightClients } from "../api/client.api.js";
import {
  deleteCommand,
  modifyCommand,
  setCommand,
} from "../api/command.api.js";
import { deleteDomain, modifyDomain, setDomain } from "../api/domain.api.js";
import {
  deleteEnvironment,
  modifyEnvironment,
  setEnvironment,
} from "../api/environment.api.js";
import { deleteLink, modifyLink, setLink } from "../api/link.api.js";
import { deleteNote, modifyNote, setNote } from "../api/note.api.js";
import {
  archiveProject,
  getProjectById,
  modifyProject,
  restoreProject,
} from "../api/project.api.js";
import {
  deleteRepository,
  modifyRepository,
  setRepository,
} from "../api/repository.api.js";
import {
  deleteService,
  modifyService,
  setService,
} from "../api/service.api.js";
import { getInputsByName, showFieldErrors } from "../components/field-errors.js";
import { showNotification } from "../components/notifications.js";
import { configureUrlInput, validateUrlInput } from "../utils/project-url.js";

const SAVE_ERROR_DURATION = 7000;

//Se utiliza un array de tuplas [valor, etiqueta] en lugar de un objeto para
// facilitar la iteración y desestructuración directa al crear los <option> en createSelect().
const ENVIRONMENT_TYPES = [
  ["development", "Development"],
  ["test", "Test"],
  ["staging", "Staging"],
  ["production", "Production"],
];

const REPOSITORY_TYPES = [
  ["backend", "Backend"],
  ["frontend", "Frontend"],
  ["devops", "Devops"],
  ["qa", "QA"],
];

export async function createEditModalProject(project, onSaveSuccess) {
  const overlay = createElement("div", "modal-overlay");
  const modal = createElement("section", "project-edit-modal");
  const clients = await getLightClients("clients");
  const projectForm = createProjectForm(project, clients);
  const projectSections = buildProjectSections(project);

  const closeModal = async () => {
    overlay.remove();
    if (projectSections.some((section) => section.hasSavedChanges)) {
      await refreshProjectView(project, onSaveSuccess);
    }
  };

  const title = createElement("h1", "modal-title");
  title.textContent = `Editando proyecto: ${project.name}`;

  const closeButton = createButton("×", "modal-close-button");
  closeButton.addEventListener("click", closeModal);

  const cancelButton = createButton("Cancelar", "modal-cancel-button");
  cancelButton.addEventListener("click", closeModal);

  const saveButton = createButton("Guardar", "modal-save-button");
  const buttons = [saveButton, closeButton, cancelButton];
  saveButton.addEventListener("click", async () => {
    if (saveButton.disabled) return;

    for (const button of buttons) button.disabled = true;
    try {
      await saveProject(project, projectForm, clients, onSaveSuccess, overlay);
    } finally {
      for (const button of buttons) button.disabled = false;
    }
  });

  const modalActions = createElement("div", "modal-actions");
  modalActions.append(saveButton, cancelButton);

  modal.append(
    closeButton,
    title,
    createProjectField("Nombre del proyecto", projectForm.name),
    createProjectField("Descripción", projectForm.description),
    createProjectField("Cliente", projectForm.client),
    createStatusField(projectForm.status),
    ...projectSections.map((section) => section.element),
    modalActions,
  );
  overlay.append(modal);

  return overlay;
}

async function saveProject(project, form, clients, onSaveSuccess, overlay) {
  const name = form.name.value.trim();
  if (!name) {
    form.name.setCustomValidity("El campo no debe estar vacío");
    form.name.reportValidity();
    return;
  }

  const isActive = form.status.value === "true";
  const previousClientId = project.client_id;
  const clientId = form.client.value ? Number(form.client.value) : null;
  const changes = { name, description: form.description.value.trim() };
  // El cliente archivado puede conservarse si no cambia la asignación.
  if (clientId !== previousClientId) changes.client_id = clientId;

  let dataSaved = false;
  try {
    Object.assign(project, await modifyProject(changes, project.id));
    dataSaved = true;
    if (project.client_id !== previousClientId) {
      project.client =
        clients.find((client) => client.id === project.client_id) ?? null;
    }

    if (project.is_active !== isActive) {
      const saved = isActive
        ? await restoreProject(project.id)
        : await archiveProject(project.id);
      project.is_active = saved.is_active;
    }
  } catch (error) {
    if (!dataSaved) {
      const controls = Object.values(form);
      const fields = getInputsByName(controls);
      if (showFieldErrors(error, fields)) {
        return;
      }

      showNotification({
        type: "error",
        title: "No se ha podido modificar el proyecto",
        message: error.message,
        duration: SAVE_ERROR_DURATION,
      });
      return;
    }

    overlay.remove();
    showNotification({
      type: "warning",
      title: "Proyecto guardado parcialmente",
      message: `Los datos se guardaron, pero no se pudo confirmar el cambio de estado. ${error.message}`,
      duration: SAVE_ERROR_DURATION,
    });
    await refreshProjectView(project, onSaveSuccess, true);
    return;
  }

  overlay.remove();
  showNotification({
    type: "success",
    title: "Proyecto modificado",
    message: "Los cambios se han guardado correctamente.",
  });
  await refreshProjectView(project, onSaveSuccess);
}

async function refreshProjectView(project, onSaveSuccess, reload = false) {
  try {
    if (reload) Object.assign(project, await getProjectById(project.id));
    await onSaveSuccess(project);
  } catch {
    showNotification({
      type: "error",
      title: "No se ha podido actualizar la vista del proyecto",
      message: "Recarga la página para consultar el estado guardado.",
      duration: SAVE_ERROR_DURATION,
    });
  }
}

function createProjectForm(project, clients) {
  const name = createInput("text", project.name, "name");
  name.required = true;
  name.addEventListener("input", () => name.setCustomValidity(""));
  const description = createInput(
    "text",
    project.description,
    "description",
    "Descripción del proyecto",
  );
  const currentClientId = project.client_id;
  const selectedClientValue = currentClientId ?? "";
  const clientOptions = [];

  const isCurrentClientListed = clients.some((client) => {
    return client.id === currentClientId;
  });

  // Añade primero el cliente archivado o la opción «No asignado».
  if (!isCurrentClientListed) {
    const currentClientName = project.client?.name ?? "No asignado";
    clientOptions.push([selectedClientValue, currentClientName]);
  }

  for (const client of clients) {
    clientOptions.push([client.id, client.name]);
  }

  const client = createSelect(clientOptions, selectedClientValue, "client_id");
  const status = createSelect(
    [
      ["true", "Activo"],
      ["false", "Inactivo"],
    ],
    project.is_active,
    "is_active",
  );

  return { name, description, client, status };
}

function createProjectField(labelText, inputElement) {
  const field = createElement("div", "project-edit-field");
  field.append(createLabel(labelText, inputElement), inputElement);
  return field;
}

function createStatusField(statusSelect) {
  const field = createElement("div", "project-edit-field");
  const statusContainer = createElement("div", "project-status-container");
  const indicator = createElement("span", "project-status-indicator");

  const updateIndicator = () => {
    const isActive = statusSelect.value === "true";
    indicator.classList.toggle("project-status-indicator--active", isActive);
    indicator.classList.toggle("project-status-indicator--inactive", !isActive);
  };

  statusSelect.addEventListener("change", updateIndicator);
  updateIndicator();
  statusContainer.append(indicator, statusSelect);
  field.append(createLabel("Estado", statusSelect), statusContainer);
  return field;
}

function buildProjectSections(project) {
  return [
    createTypedUrlSection({
      title: "Entornos",
      addLabel: "Añadir entorno",
      notFoundMessage: "Entorno no encontrado",
      list: project.environments,
      projectId: project.id,
      typeOptions: ENVIRONMENT_TYPES,
      createItem: setEnvironment,
      updateItem: modifyEnvironment,
      deleteItem: deleteEnvironment,
    }),
    createTypedUrlSection({
      title: "Repositorios",
      addLabel: "Añadir repositorio",
      notFoundMessage: "Repositorio no encontrado",
      list: project.repositories,
      projectId: project.id,
      typeOptions: REPOSITORY_TYPES,
      createItem: setRepository,
      updateItem: modifyRepository,
      deleteItem: deleteRepository,
    }),
    createServiceSection(project.services, project.id),
    createDomainSection(project.domains, project.id),
    createCommandSection(project.commands, project.id),
    createLinkSection(project.links, project.id),
    createNoteSection(project.notes, project.id),
  ];
}

function createTypedUrlSection(sectionOptions) {
  const {
    title,
    addLabel,
    notFoundMessage,
    list,
    projectId,
    typeOptions,
    createItem,
    updateItem,
    deleteItem,
  } = sectionOptions;

  return createEditableListSection({
    title,
    addLabel,
    notFoundMessage,
    list,
    createEmptyItem: () => ({ type: "", url: "", project_id: projectId }),
    createItem,
    updateItem,
    deleteItem,
    createEditorSections: (item) => {
      const type = createSelect(typeOptions, item.type || typeOptions[0][0]);
      type.name = "type";
      const url = createInput("url", item.url, "url", "Introduce una url válida");
      return {
        inputElements: [type, url],
        getChanges: () => ({
          type: type.value.trim(),
          url: url.value.trim(),
        }),
      };
    },
    createReadContent: (item) =>
      createExternalLink(item.url, `${item.type}: ${item.url}`),
  });
}

function createServiceSection(services, projectId) {
  return createEditableListSection({
    title: "Servicios",
    addLabel: "Añadir servicio",
    notFoundMessage: "Servicio no encontrado",
    list: services,
    createEmptyItem: () => ({ project_id: projectId, name: "" }),
    createItem: setService,
    updateItem: modifyService,
    deleteItem: deleteService,
    createEditorSections: (service, saveError) => {
      const nameInput = createInput(
        "text",
        service.name,
        "name",
        "Nombre del servicio",
      );
      nameInput.required = true;
      nameInput.addEventListener("input", () => {
        nameInput.removeAttribute("aria-invalid");
        saveError.textContent = "";
      });

      return {
        inputElements: [nameInput],
        getChanges: () => ({ name: nameInput.value.trim() }),
        validateChanges: (changes) =>
          validateServiceName(changes.name, nameInput, saveError),
      };
    },
    createReadContent: (service) => createTextElement("span", service.name),
  });
}

function validateServiceName(name, nameInput, saveError) {
  if (name !== "") return true;

  saveError.textContent =
    "El nombre del servicio es obligatorio y no puede contener únicamente espacios.";
  nameInput.setAttribute("aria-invalid", "true");
  nameInput.focus();
  return false;
}

function createDomainSection(domains, projectId) {
  return createEditableListSection({
    title: "Dominios",
    addLabel: "Añadir dominio",
    notFoundMessage: "Dominio no encontrado",
    list: domains,
    createEmptyItem: () => ({ project_id: projectId, url: "" }),
    createItem: setDomain,
    updateItem: modifyDomain,
    deleteItem: deleteDomain,
    createEditorSections: (domain) => {
      const url = createInput("url", domain.url, "url", "URL del dominio");
      return {
        inputElements: [url],
        getChanges: () => ({ url: url.value.trim() }),
      };
    },
    createReadContent: (domain) => createExternalLink(domain.url, domain.url),
  });
}

function createCommandSection(commands, projectId) {
  return createEditableListSection({
    title: "Comandos",
    addLabel: "Añadir comando",
    notFoundMessage: "Comando no encontrado",
    list: commands,
    createEmptyItem: () => ({
      project_id: projectId,
      name: "",
      instruction: "",
    }),
    createItem: setCommand,
    updateItem: (_command, id, changes) => {
      if (changes.name !== undefined || changes.instruction !== undefined) {
        return modifyCommand(changes, id);
      }
    },
    deleteItem: deleteCommand,
    createEditorSections: (command) => {
      const name = createInput("text", command.name, "name", "Nombre del comando");
      const instruction = document.createElement("textarea");
      instruction.name = "instruction";
      instruction.value = command.instruction;
      instruction.placeholder = "Instrucción";
      instruction.rows = 4;
      const initialInstruction = instruction.value;

      return {
        inputElements: [name, instruction],
        getChanges: () => {
          const changes = {};
          const newName = name.value.trim();
          const newInstruction = instruction.value;

          if (newName !== command.name) {
            changes.name = newName;
          }
          if (newInstruction !== initialInstruction) {
            changes.instruction = newInstruction.trim() ? newInstruction : "";
          }
          return changes;
        },
      };
    },
    createReadContent: (command) =>
      createContentGroup([
        createTextElement("strong", command.name),
        createTextElement("code", command.instruction),
      ]),
  });
}

function createLinkSection(links, projectId) {
  return createEditableListSection({
    title: "Documentación",
    addLabel: "Añadir documentación",
    notFoundMessage: "Link no encontrado",
    list: links,
    createEmptyItem: () => ({ project_id: projectId, title: "", url: "" }),
    createItem: setLink,
    updateItem: modifyLink,
    deleteItem: deleteLink,
    createEditorSections: (link) => {
      const title = createInput("text", link.title, "title", "Título");
      const url = createInput("url", link.url, "url", "URL de documentación");
      return {
        inputElements: [title, url],
        getChanges: () => ({
          title: title.value.trim(),
          url: url.value.trim(),
        }),
      };
    },
    createReadContent: (link) =>
      createContentGroup([
        createTextElement("strong", link.title),
        createExternalLink(link.url, link.url),
      ]),
  });
}

function createNoteSection(notes, projectId) {
  const section = createEditableListSection({
    title: "Notas",
    addLabel: "Añadir nota",
    notFoundMessage: "Nota no encontrado",
    list: notes,
    createEmptyItem: () => ({
      project_id: projectId,
      description: "",
      content: "",
    }),
    createItem: setNote,
    updateItem: modifyNote,
    deleteItem: deleteNote,
    createEditorSections: (note) => {
      const description = createInput(
        "text",
        note.description,
        "description",
        "Título de la nota",
      );
      const content = document.createElement("textarea");
      content.name = "content";
      content.value = note.content;
      content.placeholder = "Contenido de la nota";
      content.rows = 4;
      return {
        inputElements: [description, content],
        getChanges: () => ({
          description: description.value.trim(),
          content: content.value.trim(),
        }),
      };
    },
    createReadContent: (note) =>
      createContentGroup([
        createTextElement("strong", note.description),
        createTextElement("p", note.content),
      ]),
  });
  section.element.classList.add("project-notes-section");
  return section;
}

function createEditableListSection(sectionOptions) {
  const element = document.createElement("section");
  const deleteStatus = createElement("p", "project-item-delete-status");
  deleteStatus.setAttribute("role", "status");
  const editableSection = {
    ...sectionOptions,
    element,
    deleteStatus,
    hasSavedChanges: false,
  };
  const title = createTextElement("h3", sectionOptions.title);
  const list = document.createElement("ul");
  const addButton = createButton(sectionOptions.addLabel, "modal-add-button");

  addButton.addEventListener("click", () => {
    const listItem = document.createElement("li");
    list.append(listItem);
    renderItemEditor(
      listItem,
      editableSection.createEmptyItem(),
      editableSection,
      true,
    );
  });

  editableSection.list.forEach((item) => {
    const listItem = document.createElement("li");
    renderItemReadView(listItem, item, editableSection);
    list.append(listItem);
  });

  element.append(title, list, deleteStatus, addButton);
  return editableSection;
}

function renderItemEditor(listItem, item, editableSection, isNew = false) {
  const saveError = createElement("p", "project-item-save-error");
  saveError.setAttribute("role", "alert");
  const { inputElements, getChanges, validateChanges } =
    editableSection.createEditorSections(item, saveError);
  const urlInput = inputElements.find((input) => input.type === "url");
  const saveButton = createButton("Guardar", "modal-save-button");
  const cancelButton = createButton("Cancelar");

  if (urlInput) {
    configureUrlInput(urlInput, saveError);
  }

  cancelButton.addEventListener("click", () => {
    if (isNew) {
      listItem.remove();
      return;
    }
    renderItemReadView(listItem, item, editableSection);
  });

  saveButton.addEventListener("click", async () => {
    if (saveButton.disabled) return;

    saveError.textContent = "";
    if (urlInput && !validateUrlInput(urlInput, saveError)) {
      return;
    }

    try {
      const changes = getChanges();
      if (validateChanges && !validateChanges(changes)) {
        return;
      }

      saveButton.disabled = true;
      cancelButton.disabled = true;
      const savedItem = await updateListItem(
        item,
        changes,
        editableSection,
        isNew,
      );
      editableSection.hasSavedChanges = true;
      renderItemReadView(listItem, savedItem, editableSection);
    } catch (error) {
      const fields = getInputsByName(inputElements);
      if (showFieldErrors(error, fields)) {
        return;
      }

      saveError.textContent =
        error.message || "No se ha podido guardar el recurso.";
    } finally {
      saveButton.disabled = false;
      cancelButton.disabled = false;
    }
  });

  listItem.replaceChildren(...inputElements, saveError, saveButton, cancelButton);
}

function renderItemReadView(listItem, item, editableSection) {
  const editButton = createButton("Editar");
  editButton.addEventListener("click", () => {
    renderItemEditor(listItem, item, editableSection);
  });

  const deleteButton = createDeleteButton(
    listItem,
    item,
    editableSection,
    editButton,
  );
  listItem.replaceChildren(
    editableSection.createReadContent(item),
    editButton,
    deleteButton,
  );
}

async function updateListItem(item, changes, editableSection, isNew) {
  const updatedItem = { ...item, ...changes };
  if (isNew) {
    const createdItem = await editableSection.createItem(updatedItem);
    editableSection.list.push(createdItem);
    return createdItem;
  }

  await editableSection.updateItem(updatedItem, item.id, changes);
  Object.assign(item, updatedItem);
  return item;
}

function createDeleteButton(listItem, item, editableSection, editButton) {
  const deleteButton = createButton("Eliminar");
  const { deleteStatus } = editableSection;
  deleteButton.addEventListener("click", async () => {
    if (deleteButton.disabled) return;

    deleteStatus.textContent = "";
    editButton.disabled = true;
    deleteButton.disabled = true;
    try {
      await editableSection.deleteItem(item.id);
    } catch (error) {
      if (
        error.status !== 404 ||
        error.message !== editableSection.notFoundMessage
      ) {
        const detail = error.message ? ` ${error.message}` : "";
        deleteStatus.textContent = `No se ha podido eliminar el recurso.${detail}`;
        return;
      }

      deleteStatus.textContent = "El recurso ya se había eliminado.";
    } finally {
      editButton.disabled = false;
      deleteButton.disabled = false;
    }

    const itemIndex = editableSection.list.indexOf(item);
    if (itemIndex !== -1) {
      editableSection.list.splice(itemIndex, 1);
    }

    editableSection.hasSavedChanges = true;
    listItem.remove();
  });
  return deleteButton;
}

function createElement(tagName, className) {
  const element = document.createElement(tagName);
  if (className) element.classList.add(className);
  return element;
}

function createTextElement(tagName, text) {
  const element = document.createElement(tagName);
  element.textContent = text;
  return element;
}

function createContentGroup(children) {
  const content = document.createElement("div");
  content.append(...children);
  return content;
}

function createButton(text, className) {
  const button = createElement("button", className);
  button.type = "button";
  button.textContent = text;
  return button;
}

function createInput(type, value, name = "", placeholder = "") {
  const input = document.createElement("input");
  input.type = type;
  input.value = value;
  input.name = name;
  input.placeholder = placeholder;
  return input;
}

function createSelect(options, selectedValue, name = "") {
  const select = document.createElement("select");
  select.name = name;
  options.forEach(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.append(option);
  });
  select.value = selectedValue;
  return select;
}

function createLabel(text, input) {
  const label = document.createElement("label");
  input.id = input.name;
  label.htmlFor = input.name;
  label.textContent = text;
  return label;
}

function createExternalLink(url, text) {
  const link = document.createElement("a");
  link.href = url;
  link.textContent = text;
  link.target = "_blank"; //Nueva pestaña
  link.rel = "noreferrer"; //Oculta el rastro de origen
  return link;
}
