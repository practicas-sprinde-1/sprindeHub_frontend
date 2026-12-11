export function renderDetailError(notice, status, retryButton) {
  if (status === 401) return;

  const messages = {
    403: "No tienes permiso para ver esta ficha.",
    404: "Esta ficha ya no está disponible.",
  };
  notice.textContent =
    messages[status] ?? "No se pudo cargar la ficha. Inténtalo de nuevo.";
  notice.hidden = false;
  if (retryButton) {
    retryButton.hidden = status === 403 || status === 404;
  }
}
