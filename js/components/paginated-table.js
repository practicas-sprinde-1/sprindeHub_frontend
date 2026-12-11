import { showNotification } from "./notifications.js";

export function createPaginatedTable(options) {
  const tableBody = options.tableBody;
  const searchInput = options.searchInput;
  const recordsPerPageSelect = options.recordsPerPageSelect;
  const previousPageButton = options.previousPageButton;
  const nextPageButton = options.nextPageButton;
  const pageInformation = options.pageInformation;

  searchInput.value = readSearchFromUrl();

  const tableState = {
    search: getNormalizedSearch(),
    currentPage: 1,
    pageSize: Number(recordsPerPageSelect.value),
    totalItems: null,
    loadedItems: 0,
    filters: {},
  };

  if (options.initialFilters !== undefined) {
    tableState.filters = options.initialFilters;
  }

  let latestRequestId = 0;
  let searchTimeout;

  function readSearchFromUrl() {
    return new URLSearchParams(window.location.search).get("search") ?? "";
  }

  function getNormalizedSearch() {
    return searchInput.value.trim().toLowerCase();
  }

  function restoreSearchFromUrl() {
    searchInput.value = readSearchFromUrl();
    if (getNormalizedSearch() !== tableState.search) {
      resetTable();
    }
  }

  function disablePaginationButtons() {
    previousPageButton.disabled = true;
    nextPageButton.disabled = true;
  }

  function updatePagination() {
    previousPageButton.disabled = tableState.currentPage === 1;
    if (tableState.totalItems === null) {
      pageInformation.textContent = `Página ${tableState.currentPage}`;
      nextPageButton.disabled = tableState.loadedItems < tableState.pageSize;
      return;
    }

    let totalPages = Math.ceil(tableState.totalItems / tableState.pageSize);
    if (totalPages === 0) {
      totalPages = 1;
    }

    pageInformation.textContent = `Página ${tableState.currentPage} de ${totalPages} (${tableState.totalItems} registros)`;
    nextPageButton.disabled = tableState.currentPage >= totalPages;
  }

  async function load(
    page = tableState.currentPage,
    requestOptions = options.getRequestOptions?.(),
  ) {
    const signal = requestOptions?.signal;
    if (signal?.aborted) return;

    const requestId = ++latestRequestId;
    const isCurrentRequest = () =>
      requestId === latestRequestId && !signal?.aborted;
    const pageSize = tableState.pageSize;
    const offset = (page - 1) * pageSize;

    disablePaginationButtons();

    if (options.onLoad !== undefined) {
      options.onLoad();
    }

    try {
      const response = await options.loadPage({
        limit: pageSize,
        offset: offset,
        search: tableState.search,
        filters: tableState.filters,
        requestOptions,
      });

      // Si el usuario ha pedido otros datos, esta respuesta ya no se muestra.
      if (!isCurrentRequest()) {
        return;
      }

      const items = response.items;
      const totalRecords = response.total ?? null;
      const responsePageSize = response.limit ?? pageSize;
      const responseOffset = response.offset ?? offset;

      // Si el offset supera el total de registros, se recalcula la nueva última página válida.
      if (
        totalRecords !== null &&
        responseOffset > 0 &&
        responseOffset >= totalRecords
      ) {
        const lastPage = Math.max(1, Math.ceil(totalRecords / responsePageSize));
        return load(lastPage, requestOptions);
      }

      // Si no hay información de registros, te redirige a una página anterior
      if (totalRecords === null && responseOffset > 0 && items.length === 0) {
        return load(page - 1, requestOptions);
      }

      const rows = [];
      for (const item of items) {
        const row = await options.createRow(item, requestOptions);

        if (!isCurrentRequest()) {
          return;
        }

        rows.push(row);
      }

      tableBody.replaceChildren(...rows);
      tableState.currentPage =
        Math.floor(responseOffset / responsePageSize) + 1;
      tableState.pageSize = responsePageSize;
      tableState.totalItems = totalRecords;
      tableState.loadedItems = items.length;
      options.onLoadSuccess?.(items, tableState.search);
    } catch (error) {
      if (!isCurrentRequest()) {
        return;
      }

      if (options.onLoadError) {
        pageInformation.textContent = "";
        options.onLoadError(error);
        return;
      }

      showNotification({
        type: "error",
        title: options.errorTitle,
        message: error.message,
      });
    } finally {
      if (isCurrentRequest()) options.onLoadEnd?.();
    }

    if (isCurrentRequest()) updatePagination();
  }

  function reload() {
    searchInput.value = readSearchFromUrl();
    pageInformation.textContent = "";

    if (getNormalizedSearch() !== tableState.search) {
      return resetTable();
    }

    clearTimeout(searchTimeout);
    tableBody.replaceChildren();
    return load();
  }

  function resetTable() {
    clearTimeout(searchTimeout);
    updateSearchUrl();
    tableState.search = getNormalizedSearch();
    tableState.currentPage = 1;
    tableState.totalItems = null;
    tableState.loadedItems = 0;
    tableBody.replaceChildren();
    return load(1);
  }

  function setFilters(filters) {
    tableState.filters = {
      ...tableState.filters,
      ...filters,
    };

    return resetTable();
  }

  function updateSearchUrl() {
    const url = new URL(window.location.href);
    const search = searchInput.value.trim();
    if (url.searchParams.get("search") === (search || null)) {
      return;
    }
    if (search) {
      url.searchParams.set("search", search);
    } else {
      url.searchParams.delete("search");
    }
    window.history.replaceState(window.history.state, "", url);
  }

  function handleSearchInput() {
    updateSearchUrl();
    clearTimeout(searchTimeout);

    // Ignora la petición anterior mientras espera a que el usuario termine de escribir.
    latestRequestId += 1;
    disablePaginationButtons();
    searchTimeout = setTimeout(resetTable, 500);
  }

  function handlePageSizeChange() {
    tableState.pageSize = Number(recordsPerPageSelect.value);
    resetTable();
  }

  async function changePage(page, button) {
    if (button.disabled) return;

    const requestOptions = options.getRequestOptions?.();
    await load(page, requestOptions);
    if (requestOptions?.signal?.aborted) return;
    window.scrollTo(0, 0);
  }

  searchInput.addEventListener("input", handleSearchInput);
  window.addEventListener("pagehide", () => clearTimeout(searchTimeout));
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && options.getRequestOptions) {
      // La cabecera comprueba la sesión antes de recargar la tabla.
      return;
    }

    restoreSearchFromUrl();
  });
  recordsPerPageSelect.addEventListener("change", handlePageSizeChange);
  previousPageButton.addEventListener("click", () => {
    changePage(tableState.currentPage - 1, previousPageButton);
  });
  nextPageButton.addEventListener("click", () => {
    changePage(tableState.currentPage + 1, nextPageButton);
  });

  return { load, reload, setFilters };
}
