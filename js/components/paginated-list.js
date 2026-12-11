export function createPaginatedList({
  list,
  status,
  label,
  loadPage,
  createItem,
  emptyMessage,
  errorMessage,
  getRequestOptions,
  canNavigate = () => true,
  onLoadingChange = (isLoading) => {},
}) {
  const controls = document.createElement("nav");
  controls.className = "client-list-pagination";
  controls.setAttribute("aria-label", label);
  const previous = createButton("Anterior");
  const next = createButton("Siguiente");
  const pageNumber = document.createElement("span");
  pageNumber.setAttribute("aria-live", "polite");
  controls.append(previous, pageNumber, next);
  controls.hidden = true;
  list.after(controls);
  status.setAttribute("role", "status");

  let currentPage = 1;
  let hasMore = false;
  let isLoading = false;
  let latestRequest = 0;

  function updateButtons() {
    const disabled = isLoading || !canNavigate();
    previous.disabled = disabled || currentPage === 1;
    next.disabled = disabled || !hasMore;
  }

  async function load(page = currentPage) {
    const requestOptions = getRequestOptions?.();
    const signal = requestOptions?.signal;
    if (signal?.aborted) return null;

    const requestId = ++latestRequest;
    const isCurrentRequest = () => requestId === latestRequest && !signal?.aborted;
    isLoading = true;
    onLoadingChange(true);
    updateButtons();
    status.textContent = "Cargando...";

    try {
      let result = await loadPage(page, requestOptions);
      // Si se borró el último elemento de la página, vuelve a la anterior.
      while (result.items.length === 0 && page > 1 && isCurrentRequest()) {
        page -= 1;
        result = await loadPage(page, requestOptions);
      }
      if (!isCurrentRequest()) return null;

      list.replaceChildren(...result.items.map(createItem));
      currentPage = page;
      hasMore = result.hasMore;
      pageNumber.textContent = `Página ${currentPage}`;
      controls.hidden = currentPage === 1 && !hasMore;
      status.textContent = result.items.length ? "" : emptyMessage;
    } catch (error) {
      if (!isCurrentRequest()) return null;

      status.textContent = errorMessage;
      // La ficha también puede mostrar este error cuando carga sus relaciones.
      return error;
    } finally {
      if (isCurrentRequest()) {
        isLoading = false;
        onLoadingChange(false);
        updateButtons();
      }
    }

    return null;
  }

  function clear() {
    latestRequest += 1;
    isLoading = false;
    list.replaceChildren();
    status.textContent = "";
    controls.hidden = true;
  }

  previous.addEventListener("click", () => load(currentPage - 1));
  next.addEventListener("click", () => load(currentPage + 1));

  return { load, updateButtons, clear };
}

function createButton(text) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  return button;
}
