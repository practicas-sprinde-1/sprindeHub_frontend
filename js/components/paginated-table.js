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

  async function load(page = tableState.currentPage) {
    latestRequestId += 1;
    const requestId = latestRequestId;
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
      });

      // Si el usuario ha pedido otros datos, esta respuesta ya no se muestra.
      if (requestId !== latestRequestId) {
        return;
      }

      const items = response.items;
      let totalRecords = null;
      let responsePageSize = pageSize;
      let responseOffset = offset;

      if (response.total !== undefined) {
        totalRecords = response.total;
      }
      if (response.limit !== undefined) {
        responsePageSize = response.limit;
      }
      if (response.offset !== undefined) {
        responseOffset = response.offset;
      }

      // Si el offset supera el total de registros, se recalcula la nueva última página válida.
      if (
        totalRecords !== null &&
        responseOffset > 0 &&
        responseOffset >= totalRecords
      ) {
        let lastPage = Math.ceil(totalRecords / responsePageSize);
        if (lastPage === 0) {
          lastPage = 1;
        }
        return load(lastPage);
      }

      // Si no hay información de registros, te redirige a una página anterior
      if (totalRecords === null && responseOffset > 0 && items.length === 0) {
        return load(page - 1);
      }

      const rows = [];
      for (const item of items) {
        const row = await options.createRow(item);

        if (requestId !== latestRequestId) {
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
    } catch (error) {
      if (requestId !== latestRequestId) {
        return;
      }

      if (options.onLoadError) {
        options.onLoadError(error);
      } else {
        showNotification({
          type: "error",
          title: options.errorTitle,
          message: error.message,
        });
      }
    } finally {
      if (requestId === latestRequestId && options.onLoadEnd !== undefined) {
        options.onLoadEnd();
      }
    }

    updatePagination();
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

  async function showPreviousPage() {
    if (previousPageButton.disabled) {
      return;
    }

    await load(tableState.currentPage - 1);
    window.scrollTo(0, 0);
  }

  async function showNextPage() {
    if (nextPageButton.disabled) {
      return;
    }

    await load(tableState.currentPage + 1);
    window.scrollTo(0, 0);
  }

  searchInput.addEventListener("input", handleSearchInput);
  window.addEventListener("pageshow", restoreSearchFromUrl);
  recordsPerPageSelect.addEventListener("change", handlePageSizeChange);
  previousPageButton.addEventListener("click", showPreviousPage);
  nextPageButton.addEventListener("click", showNextPage);

  return {
    load: load,
    setFilters: setFilters,
  };
}
