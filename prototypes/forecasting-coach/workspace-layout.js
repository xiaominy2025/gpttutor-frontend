// Pointer capture, starting snapshots, edge reserve, and keyboard increments
// adapted from Optimization Coach model-layout.js (998ea44e).
const gap = 20;
const edgeGap = 12;
const minimumConfiguration = 250;
const minimumTable = 320;
const minimumHeight = 180;
const step = 24;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function setupWorkspaceLayout(by) {
  const workspace = document.querySelector(".workspace");
  const preview = by("preview");
  const divider = by("workspace-divider");
  const corner = by("resize-data-panel");
  const restore = by("restore-layout");
  const zoomOut = by("zoom-out");
  const zoomIn = by("zoom-in");
  const desktop = matchMedia("(min-width: 821px)");
  const defaultShare = Number(getComputedStyle(workspace).getPropertyValue("--configuration-default-share"));
  let share, height, extra = 0, zoom = 100, gesture;

  function dimensions() {
    const box = workspace.getBoundingClientRect();
    const room = Math.max(0, document.documentElement.clientWidth - box.right - edgeGap);
    const defaultLeft = (box.width - gap) * defaultShare;
    const left = clamp(share == null ? defaultLeft : share * box.width,
      minimumConfiguration, Math.max(minimumConfiguration, box.width - gap - minimumTable));
    return { width: box.width, room, left, extra: Math.min(extra, room) };
  }

  function render() {
    const { width, left, extra: outward } = dimensions();
    workspace.style.setProperty("--configuration-width", left + "px");
    preview.style.setProperty("--preview-extra", outward + "px");
    if (height == null) preview.style.removeProperty("--preview-height");
    else preview.style.setProperty("--preview-height", height + "px");
    divider.hidden = !desktop.matches || preview.hidden || !preview.open;
    divider.style.setProperty("--divider-height", preview.offsetHeight + "px");
    divider.setAttribute("aria-valuenow", Math.round(100 * left / (width + outward)));
    restore.disabled = share == null && height == null && extra === 0;
  }

  function restoreDimensions() {
    share = height = undefined;
    extra = 0;
    render();
  }

  function zoomTable(value) {
    zoom = clamp(value, 60, 150);
    preview.style.setProperty("--table-zoom", zoom / 100);
    by("table-zoom").value = zoom + "%";
    zoomOut.disabled = zoom === 60;
    zoomIn.disabled = zoom === 150;
  }

  const tableViewport = () => preview.querySelector("#preview-body:not([hidden]) .preview-grid, #method-sheet-body:not([hidden]) .preview-grid");
  function setDivider(left) {
    const { width } = dimensions();
    share = clamp(left, minimumConfiguration, Math.max(minimumConfiguration, width - gap - minimumTable)) / width;
  }

  function setCorner(start, dx, dy) {
    if (dx || start.horizontal) {
      const { room } = dimensions();
      const wanted = start.extra + dx;
      extra = clamp(wanted, 0, room);
      const overflow = Math.max(0, wanted - room);
      if (overflow || start.overflow) setDivider(start.left - overflow);
      start.overflow = overflow > 0;
      start.horizontal = true;
    }
    if (dy || start.vertical) {
      height = Math.max(minimumHeight, start.height + dy);
      start.vertical = true;
    }
  }

  function changeLayout(change) {
    const table = tableViewport();
    const scroll = table && { left: table.scrollLeft, top: table.scrollTop };
    change();
    render();
    if (scroll) {
      table.scrollLeft = scroll.left;
      table.scrollTop = scroll.top;
    }
  }

  function controls(target, isDivider) {
    target.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !desktop.matches || (!isDivider && !tableViewport())) return;
      gesture = { target, id: event.pointerId, x: event.clientX, y: event.clientY,
        ...dimensions(), height: tableViewport()?.getBoundingClientRect().height ?? minimumHeight };
      target.setPointerCapture(event.pointerId);
    });
    target.addEventListener("pointermove", event => {
      if (gesture?.target !== target || gesture.id !== event.pointerId || !target.hasPointerCapture(event.pointerId)) return;
      changeLayout(() => {
        const dx = event.clientX - gesture.x;
        if (isDivider) setDivider(gesture.left + dx);
        else setCorner(gesture, dx, event.clientY - gesture.y);
      });
    });
    target.addEventListener("lostpointercapture", () => { gesture = undefined; });
    target.addEventListener("keydown", event => {
      const direction = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
      if ((!direction && !(isDivider && event.key === "Home")) || (isDivider && direction?.[1])) return;
      event.preventDefault();
      changeLayout(() => {
        if (!direction) share = undefined;
        else if (isDivider) setDivider(dimensions().left + direction[0]);
        else setCorner({ ...dimensions(), height: tableViewport()?.getBoundingClientRect().height ?? minimumHeight }, ...direction);
      });
    });
  }

  controls(divider, true);
  controls(corner, false);
  divider.addEventListener("dblclick", () => changeLayout(() => { share = undefined; }));
  restore.addEventListener("click", () => changeLayout(restoreDimensions));
  zoomOut.addEventListener("click", () => zoomTable(zoom - 10));
  zoomIn.addEventListener("click", () => zoomTable(zoom + 10));
  preview.addEventListener("toggle", render);
  desktop.addEventListener("change", render);
  const contentBlocks = workspace.querySelectorAll(".panel-content");
  function markContentEnds() {
    for (const content of contentBlocks) {
      const panel = content.parentElement;
      const padding = parseFloat(getComputedStyle(panel).paddingBottom);
      const remaining = panel.getBoundingClientRect().bottom - content.getBoundingClientRect().bottom - padding;
      content.toggleAttribute("data-content-end", desktop.matches && panel.open &&
        panel.getClientRects().length > 0 && remaining > 32);
    }
  }
  const observer = new ResizeObserver(() => {
    render();
    markContentEnds();
  });
  for (const content of contentBlocks) {
    observer.observe(content);
    observer.observe(content.parentElement);
  }
  observer.observe(workspace);
  observer.observe(preview);
  observer.observe(document.documentElement);
  render();
  return { reset: () => { restoreDimensions(); zoomTable(100); } };
}
