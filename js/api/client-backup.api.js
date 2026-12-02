import { API_BASE_URL } from "./config.js";
import { getJsonData, requestWithToken } from "./methods.js";

export async function getClientBackup(clientId, format) {
  const query = new URLSearchParams({ format });
  const response = await requestBackup(
    `/clients/${clientId}/backup?${query}`,
    { method: "GET" },
    "No se ha podido descargar la copia.",
  );

  const contentDisposition = response.headers.get("Content-Disposition");
  const filenameMatch = contentDisposition?.match(/filename="([^"]+)"/i);
  const file = await response.blob();
  const filename = filenameMatch
    ? filenameMatch[1]
    : `cliente-${clientId}-copia.${format}`;

  return { file, filename };
}

export async function requestClientBackupImport(
  file,
  clientId,
  confirmedProjectIds,
) {
  const formData = new FormData();
  formData.set("file", file);
  if (confirmedProjectIds.length > 0) {
    formData.set("confirmed_project_ids", JSON.stringify(confirmedProjectIds));
  }

  let importPath = "/clients/backup/import";
  if (clientId) {
    importPath = `/clients/${clientId}/backup/import`;
  }

  const response = await requestBackup(
    importPath,
    { method: "POST", body: formData },
    "No se ha podido importar la copia.",
  );
  return response.json();
}

async function requestBackup(path, options, defaultMessage) {
  let response;
  try {
    response = await requestWithToken(`${API_BASE_URL}${path}`, options);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        `${defaultMessage} Comprueba la conexión con el servidor.`,
      );
    }

    throw error;
  }

  if (response.ok) {
    return response;
  }

  const errorData = await getJsonData(response);
  const detail = errorData?.detail;
  let message = detail?.message;
  if (typeof detail === "string") {
    message = detail;
  }

  const responseError = new Error(message || defaultMessage);
  responseError.code = detail?.code;
  responseError.location = detail?.location;
  responseError.projects = detail?.projects;
  throw responseError;
}
