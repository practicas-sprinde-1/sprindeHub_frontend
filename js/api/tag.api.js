import {
  getData,
  getPaginatedData,
  sendData,
  modifyData,
  deleteData,
} from "./methods.js";
import { API_BASE_URL } from "./config.js";

export async function getTags(limit = 20, offset = 0, search = "", options) {
  return getPaginatedData(
    "tags",
    limit,
    offset,
    search,
    "No se han podido obtener los dispositivos.",
    options,
  );
}

export async function getTagsByClientId(
  clientId,
  limit = 100,
  offset = 0,
  options,
) {
  return getPaginatedData(
    `tags/client/${clientId}`,
    limit,
    offset,
    "",
    "No se han podido obtener los dispositivos del cliente.",
    options,
  );
}

export async function getClientTagsPage(clientId, page, options) {
  const pageSize = 20;
  const offset = (page - 1) * pageSize;
  // La API no devuelve el total. Un registro extra indica si hay otra página.
  const tags = await getTagsByClientId(clientId, pageSize + 1, offset, options);
  return { items: tags.slice(0, pageSize), hasMore: tags.length > pageSize };
}

export async function getTagById(id) {
  return getData(
    `${API_BASE_URL}/tags/${id}`,
    "No se ha podido obtener el dispositivo con ese id.",
  );
}

export async function setTag(tag) {
  return sendData(
    `${API_BASE_URL}/tags`,
    tag,
    "No se ha podido guardar el dispositivo.",
  );
}

export async function modifyTag(tag, id) {
  return modifyData(
    `${API_BASE_URL}/tags/${id}`,
    tag,
    "No se ha podido modificar el dispositivo.",
  );
}

export async function deleteTag(id) {
  return deleteData(
    `${API_BASE_URL}/tags/${id}`,
    "No se ha podido borrar el dispositivo.",
  );
}
