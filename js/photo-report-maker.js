(() => {
"use strict";

/* =================
   GLOBAL VARIABLES
================= */

let reportItems = [];
let selectedFiles = [];
let isExporting = false;
let previewZoom = 1;
let showAllAttachedImages = false;
const ATTACHED_IMAGES_LIMIT = 9;

const $ = id => document.getElementById(id);

const imageInput = $("imageInput");
const addEntriesBtn = $("addEntriesBtn");
const previewPages = $("previewPages");
const selectedFilesDisplay = $("selectedFiles");

/* =========================
   IMAGE FILE HANDLING
========================= */

imageInput.addEventListener("change", () => {
  selectedFiles = Array.from(imageInput.files || []);

  selectedFilesDisplay.textContent = selectedFiles.length
    ? selectedFiles.length + " image(s) selected: " + selectedFiles.map(f => f.name).join(", ")
    : "No images selected";
});

function readImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Unable to read " + file.name));

    reader.readAsDataURL(file);
  });
}

addEntriesBtn.addEventListener("click", async () => {
  if (isExporting) return;

  if (!selectedFiles.length) {
    alert("Please select at least one image.");
    return;
  }

  const title = $("itemTitle").value.trim();
  const remark = $("itemRemark").value.trim();

  addEntriesBtn.disabled = true;
  addEntriesBtn.textContent = "⏳ Adding images...";

  try {
    for (const file of selectedFiles) {
      if (!file.type.startsWith("image/")) continue;

      const dataUrl = await readImageFile(file);

      reportItems.push({
        id: (crypto.randomUUID
          ? crypto.randomUUID()
          : String(Date.now()) + Math.random()),
        title,
        remark,
        image: dataUrl,
        rotation: 0,
        filename: file.name
      });
    }

    $("itemTitle").value = "";
    $("itemRemark").value = "";
    imageInput.value = "";
    selectedFiles = [];
    selectedFilesDisplay.textContent = "No images selected";

    renderAll();

  } catch (err) {
    alert("Error adding images: " + err.message);

  } finally {
    addEntriesBtn.disabled = false;
    addEntriesBtn.textContent = "＋ Add Images to Report";
  }
});

/* =========================
   REPORT SETTINGS
========================= */

const PAPER_SIZES_MM = {
  a4: [210, 297],
  a3: [297, 420],
  letter: [215.9, 279.4],
  legal: [215.9, 355.6],
  tabloid: [279.4, 431.8]
};

function getPageDimensions(settings) {
  const base = PAPER_SIZES_MM[settings.paperSize] || PAPER_SIZES_MM.a4;
  const isLandscape = settings.orientation === "landscape";
  return {
    width: isLandscape ? base[1] : base[0],
    height: isLandscape ? base[0] : base[1]
  };
}

function getSettings() {
  return {
    orientation: $("pageOrientation").value,
    paperSize: $("paperSize").value,
    rows: Math.max(1, Math.min(10, parseInt($("rowsPerPage").value) || 1)),
    cols: Math.max(1, Math.min(5, parseInt($("colsPerPage").value) || 1)),
    border: $("pageBorder").value,
    fit: $("imageFit").value,
    imageBorder: $("imageBorder").checked,
    header: $("reportHeader").value.trim(),
    footer: $("reportFooter").value.trim(),
    pageNumbers: $("showPageNumbers").checked,
    showDate: $("showDate").checked
  };
}

[
  "pageOrientation",
  "paperSize",
  "rowsPerPage",
  "colsPerPage",
  "pageBorder",
  "imageFit",
  "imageBorder",
  "reportHeader",
  "reportFooter",
  "showPageNumbers",
  "showDate"
].forEach(id => {
  $(id).addEventListener("input", renderAll);
  $(id).addEventListener("change", renderAll);
});

function escapeHTML(str) {
  return String(str || "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function splitIntoPages(items, capacity) {
  const pages = [];

  for (let i = 0; i < items.length; i += capacity) {
    pages.push(items.slice(i, i + capacity));
  }

  return pages;
}

function getDateString() {
  return new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function getCapacity(settings) {
  return settings.rows * settings.cols;
}

/* =========================
   PREVIEW ZOOM
========================= */

function updateZoomLabel() {
  const label = $("zoomLevel");

  if (label) {
    label.textContent = Math.round(previewZoom * 100) + "%";
  }
}

function setPreviewZoom(value) {
  previewZoom = Math.max(0.5, Math.min(1.5, value));
  updateZoomLabel();
  scalePreviewPages();
}

$("zoomInBtn").addEventListener("click", () => {
  setPreviewZoom(previewZoom + 0.1);
});

$("zoomOutBtn").addEventListener("click", () => {
  setPreviewZoom(previewZoom - 0.1);
});

$("zoomResetBtn").addEventListener("click", () => {
  setPreviewZoom(1);
});

// Move the preview viewport horizontally when a page is wider than the screen.
const previewViewport = document.querySelector(".preview-area");
$("panLeftBtn").addEventListener("click", () => {
  if (previewViewport) previewViewport.scrollBy({ left: -320, behavior: "smooth" });
});
$("panRightBtn").addEventListener("click", () => {
  if (previewViewport) previewViewport.scrollBy({ left: 320, behavior: "smooth" });
});

updateZoomLabel();

/* =========================
   CREATE A4 REPORT PAGE
========================= */

function createReportPage(items, pageIndex, totalPages, settings, exportMode = false) {
  const page = document.createElement("div");

  page.className = `report-page ${settings.border} ${settings.fit} ${settings.imageBorder ? "" : "no-image-border"}`;
  page.dataset.page = String(pageIndex + 1);

    const dimensions = getPageDimensions(settings);
  page.style.width = dimensions.width + "mm";
  page.style.height = dimensions.height + "mm";

  const header = settings.header
    ? `<div class="report-header">${escapeHTML(settings.header)}</div>`
    : `<div class="report-header" style="padding-top:6mm;padding-bottom:2mm;"></div>`;

  const footerText = [];

  if (settings.footer) footerText.push(escapeHTML(settings.footer));
  if (settings.showDate) footerText.push("Date: " + getDateString());

  const footer = footerText.length
    ? `<div class="report-footer">${footerText.join(" | ")}</div>`
    : `<div class="report-footer"></div>`;

  const pageNumber = settings.pageNumbers
    ? `<div class="page-number">Page ${pageIndex + 1} of ${totalPages}</div>`
    : "";

  page.innerHTML = `
    <div class="page-border"></div>

    ${header}

    <div class="report-content"
      style="grid-template-columns:repeat(${settings.cols},minmax(0,1fr));grid-template-rows:repeat(${settings.rows},minmax(0,1fr));">

      ${items.map(item => `
            <div class="report-item" data-photo-id="${item.id}" draggable="${!exportMode ? "true" : "false"}">

              <div class="report-image-wrap">

                <img
                  class="report-image ${settings.imageBorder ? "" : "no-image-border"}"
                  src="${item.image}"
                  alt="${escapeHTML(item.title || "Photo")}"
                  style="transform: rotate(${Number(item.rotation || 0)}deg); transition: transform .2s ease;"
                >

                ${!exportMode ? `
                  <div class="photo-action-overlay">
                    <div class="photo-action-buttons">

                      <button type="button"
                        class="photo-action-btn rotate-photo-btn"
                        data-action="rotate"
                        data-id="${item.id}">
                        ↻ Rotate 90°
                      </button>

                      <button type="button"
                        class="photo-action-btn edit-photo-btn"
                        data-action="edit"
                        data-id="${item.id}">
                        ✏️ Edit Details
                      </button>

                      <button type="button"
                        class="photo-action-btn replace-photo-btn"
                        data-action="replace"
                        data-id="${item.id}">
                        🔄 Replace
                      </button>

                      <button type="button"
                        class="photo-action-btn delete-photo-btn"
                        data-action="delete"
                        data-id="${item.id}">
                        🗑 Delete
                      </button>

                    </div>

                    <input type="file"
                      class="overlay-replace-file"
                      data-id="${item.id}"
                      accept="image/*"
                      hidden>
                  </div>
                ` : ""}

              </div>

              ${item.title
                ? `<div class="report-item-title">${escapeHTML(item.title)}</div>`
                : ""}

              ${item.remark
                ? `<div class="report-remark"><span class="report-remark-label">Remark:</span> ${escapeHTML(item.remark)}</div>`
                : ""}

            </div>
          `).join("")}

    </div>

    ${pageNumber}
    ${footer}
  `;

  if (exportMode) {
    page.style.margin = "0";
    page.style.boxShadow = "none";
  }

  return page;
}

/* =========================
   RENDER PREVIEW
========================= */

function renderPreview() {
  const settings = getSettings();
  const capacity = getCapacity(settings);
  const pages = splitIntoPages(reportItems, capacity);

  $("totalImages").textContent = "Images: " + reportItems.length;
  $("totalPages").textContent = "Pages: " + pages.length;
  $("pageCapacity").textContent = "Per page: " + capacity;
  $("previewPageCount").textContent = pages.length + " page(s)";

  previewPages.innerHTML = "";

  if (!reportItems.length) {
    previewPages.innerHTML = `
      <div class="empty-state" style="background:white;max-width:650px;width:100%;">
        <div class="empty-icon">📄</div>
        <strong>Your report preview will appear here</strong>
        <span>Add images to start creating your report.</span>
      </div>`;

    return;
  }

  pages.forEach((items, index) => {
    previewPages.appendChild(
      createReportPage(items, index, pages.length, settings)
    );
  });

  scalePreviewPages();
}

function scalePreviewPages() {
  const area = $("previewPages");
  if (!area) return;

  const pages = area.querySelectorAll(".report-page");
  if (!pages.length) return;

  const container = area.closest(".preview-area") || area;
  const styles = window.getComputedStyle(container);
  const horizontalPadding =
    (parseFloat(styles.paddingLeft) || 0) +
    (parseFloat(styles.paddingRight) || 0);
  const availableWidth = Math.max(100, container.clientWidth - horizontalPadding - 8);
  const settings = getSettings();
  const dimensions = getPageDimensions(settings);
  const pageWidth = dimensions.width * 3.779527559;

  // Fit the complete sheet into the preview viewport on desktop and mobile.
  // Zoom can enlarge it again; the preview area remains horizontally scrollable.
  const fitScale = Math.min(1, availableWidth / pageWidth);
  const scale = fitScale * previewZoom;

  pages.forEach(page => {
    page.style.transform = `scale(${scale})`;
    page.style.transformOrigin = "top center";

    const originalHeight = dimensions.height * 3.779527559;
    page.style.marginBottom = `${originalHeight * (scale - 1)}px`;
  });
}

function renderAll() {
  renderPreview();
}

$("refreshPreviewBtn").addEventListener("click", renderAll);
window.addEventListener("resize", scalePreviewPages);
/* =========================
   BUILD EXPORT PAGES
   PDF IMAGE VISIBILITY FIX
========================= */

function buildExportPages() {
  const settings = getSettings();

  const pages = splitIntoPages(
    reportItems,
    getCapacity(settings)
  );

  const wrapper = document.createElement("div");

  wrapper.style.position = "fixed";
  wrapper.style.left = "0";
  wrapper.style.top = "0";
  const exportDimensions = getPageDimensions(settings);
  wrapper.style.width = exportDimensions.width + "mm";
  wrapper.style.margin = "0";
  wrapper.style.padding = "0";
  wrapper.style.background = "#ffffff";
  wrapper.style.zIndex = "999999";
  wrapper.style.display = "block";
  wrapper.style.visibility = "visible";
  wrapper.style.opacity = "1";
  wrapper.style.pointerEvents = "none";

  pages.forEach((items, index) => {
    const page = createReportPage(
      items,
      index,
      pages.length,
      settings,
      true
    );

    page.style.width = exportDimensions.width + "mm";
    page.style.minWidth = exportDimensions.width + "mm";
    page.style.height = exportDimensions.height + "mm";
    page.style.minHeight = exportDimensions.height + "mm";
    page.style.maxHeight = exportDimensions.height + "mm";
    page.style.transform = "none";
    page.style.transformOrigin = "top left";
    page.style.margin = "0";
    page.style.boxShadow = "none";
    page.style.background = "#ffffff";
    page.style.visibility = "visible";
    page.style.opacity = "1";
    page.style.overflow = "hidden";

    page.style.breakAfter =
      index < pages.length - 1 ? "page" : "auto";

    page.style.pageBreakAfter =
      index < pages.length - 1 ? "always" : "auto";

    page.querySelectorAll("img").forEach(img => {
      img.loading = "eager";
      img.decoding = "sync";
      img.style.display = "block";
      img.style.visibility = "visible";
      img.style.opacity = "1";
      img.style.maxWidth = "100%";
      img.style.maxHeight = "100%";
    });

    wrapper.appendChild(page);
  });

  document.body.appendChild(wrapper);

  return wrapper;
}

/* =========================
   WAIT FOR ALL IMAGES
========================= */

async function waitForImages(container) {
  const images = Array.from(container.querySelectorAll("img"));

  if (!images.length) {
    throw new Error("No photos found in the report.");
  }

  for (let i = 0; i < images.length; i++) {
    const img = images[i];

    if (!img.src) {
      throw new Error("Photo " + (i + 1) + " has no image source.");
    }

    img.loading = "eager";

    try {
      if (typeof img.decode === "function") {
        await img.decode();
      } else {
        await new Promise((resolve, reject) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }

          img.onload = resolve;
          img.onerror = () => reject(
            new Error("Photo " + (i + 1) + " could not load.")
          );
        });
      }
    } catch (error) {
      throw new Error(
        "Photo " + (i + 1) + " could not load or decode. Please add it again."
      );
    }

    if (!img.complete || img.naturalWidth === 0) {
      throw new Error(
        "Photo " + (i + 1) + " is not ready for PDF export."
      );
    }
  }

  return true;
}

/* =========================
   PDF EXPORT - DIRECT IMAGE RENDERING
========================= */

function loadImageForPdf(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        reject(new Error("Invalid image dimensions."));
        return;
      }

      resolve(img);
    };

    img.onerror = () => {
      reject(new Error("A report photo could not be loaded."));
    };

    img.src = dataUrl;
  });
}

function getPdfImageData(img, widthMm, heightMm, fitMode) {
  // High-resolution PDF rendering
  const scale = 7;

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(widthMm * scale));
  canvas.height = Math.max(1, Math.round(heightMm * scale));

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Could not prepare photo for PDF.");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const boxWidth = canvas.width;
  const boxHeight = canvas.height;

  const imageRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = boxWidth / boxHeight;

  if (fitMode === "fit-cover") {
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;

    if (imageRatio > boxRatio) {
      sw = img.naturalHeight * boxRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / boxRatio;
      sy = (img.naturalHeight - sh) / 2;
    }

    ctx.drawImage(
      img,
      sx, sy, sw, sh,
      0, 0, boxWidth, boxHeight
    );

  } else {
    const ratio = Math.min(
      boxWidth / img.naturalWidth,
      boxHeight / img.naturalHeight
    );

    const drawWidth = img.naturalWidth * ratio;
    const drawHeight = img.naturalHeight * ratio;

    const x = (boxWidth - drawWidth) / 2;
    const y = (boxHeight - drawHeight) / 2;

    ctx.drawImage(img, x, y, drawWidth, drawHeight);
  }

  return canvas.toDataURL("image/jpeg", 0.98);
}

function drawPdfPageBorder(pdf, borderStyle) {
  const styles = {
    "border-thin": { width: 0.4, color: "#333333" },
    "border-medium": { width: 1.1, color: "#222222" },
    "border-thick": { width: 2.2, color: "#111111" },
    "border-double": { width: 1.2, color: "#222222" }
  };

  const style = styles[borderStyle];

  if (!style) return;

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  pdf.setDrawColor(style.color);
  pdf.setLineWidth(style.width);
  pdf.rect(8, 8, pageWidth - 16, pageHeight - 16);

  if (borderStyle === "border-double") {
    pdf.setLineWidth(0.4);
    pdf.rect(10, 10, pageWidth - 20, pageHeight - 20);
  }
}

function drawPdfText(pdf, text, x, y, maxWidth, fontSize, align = "left") {
  pdf.setFontSize(fontSize);
  pdf.setTextColor(30, 30, 30);

  const lines = pdf.splitTextToSize(String(text || ""), maxWidth);

  pdf.text(lines, x, y, {
    align,
    baseline: "top"
  });

  return lines.length;
}
async function generateDirectPdf() {
  const jsPDFClass = window.jspdf && window.jspdf.jsPDF;

  if (!jsPDFClass) {
    throw new Error(
      "jsPDF library not found. Please check your HTML library scripts."
    );
  }

  const settings = getSettings();

  const pages = splitIntoPages(
    reportItems,
    getCapacity(settings)
  );

  const pdf = new jsPDFClass({
    orientation: settings.orientation,
    unit: "mm",
    format: settings.paperSize,
    compress: true
  });

  const pageDimensions = getPageDimensions(settings);
  const PAGE_WIDTH = pageDimensions.width;
  const PAGE_HEIGHT = pageDimensions.height;

  const marginX = 13;
  const contentWidth = PAGE_WIDTH - marginX * 2;

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
    if (pageIndex > 0) {
      pdf.addPage(settings.paperSize, settings.orientation);
    }

    const pageItems = pages[pageIndex];

    pdf.setFillColor(255, 255, 255);
    pdf.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, "F");

    drawPdfPageBorder(pdf, settings.border);

    let contentTop = 10;

    if (settings.header) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(12);
      pdf.setTextColor(20, 20, 20);

      const headerLines = pdf.splitTextToSize(
        settings.header,
        contentWidth
      );

      pdf.text(headerLines, PAGE_WIDTH / 2, 15, {
        align: "center"
      });

      contentTop = Math.max(25, 15 + headerLines.length * 6 + 4);
    }

    const footerRequired =
      settings.footer || settings.showDate || settings.pageNumbers;

    const contentBottom = footerRequired ? PAGE_HEIGHT - 28 : PAGE_HEIGHT - 12;
    const contentHeight = contentBottom - contentTop;

    const gap = 4;
    const cellWidth =
      (contentWidth - gap * (settings.cols - 1)) / settings.cols;

    const cellHeight =
      (contentHeight - gap * (settings.rows - 1)) / settings.rows;

    for (let i = 0; i < pageItems.length; i++) {
      const item = pageItems[i];

      const row = Math.floor(i / settings.cols);
      const col = i % settings.cols;

      const x = marginX + col * (cellWidth + gap);
      const y = contentTop + row * (cellHeight + gap);

      if (settings.imageBorder) {
        pdf.setDrawColor(184, 184, 184);
        pdf.setLineWidth(0.25);
        pdf.rect(x, y, cellWidth, cellHeight);
      }

      const titleLines = [];

      if (item.title) {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);

        const lines = pdf.splitTextToSize(
          item.title,
          cellWidth - 6
        );

        titleLines.push(...lines.slice(0, 2));
      }

      const titleHeight = titleLines.length
        ? Math.max(8, titleLines.length * 4 + 2)
        : 0;

      let remarkHeight = 0;
      let remarkLines = [];

      if (item.remark) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);

        remarkLines = pdf.splitTextToSize(
          "Remark: " + item.remark,
          cellWidth - 5
        );

        remarkLines = remarkLines.slice(0, 4);

        remarkHeight = Math.max(
          7,
          remarkLines.length * 3.5 + 3
        );
      }

      const imageX = x + 2;
      const imageY = y + 2;
      const imageWidth = cellWidth - 4;

      const imageHeight = Math.max(
        5,
        cellHeight - titleHeight - remarkHeight - 6
      );

      const pdfSource = await getRotatedImageData(item);
      const img = await loadImageForPdf(pdfSource);

      const imageData = getPdfImageData(
        img,
        imageWidth,
        imageHeight,
        settings.fit
      );

      pdf.addImage(
        imageData,
        "JPEG",
        imageX,
        imageY,
        imageWidth,
        imageHeight,
        undefined,
        "FAST"
      );

      if (titleLines.length) {
        const titleY = imageY + imageHeight + 1;

        pdf.setFillColor(243, 244, 246);
        pdf.rect(
          x + 2,
          titleY,
          cellWidth - 4,
          titleHeight,
          "F"
        );

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(25, 25, 25);

        pdf.text(
          titleLines,
          x + cellWidth / 2,
          titleY + titleHeight / 2,
          {
            align: "center",
            baseline: "middle"
          }
        );
      }

      if (remarkLines.length) {
        const remarkY = y + cellHeight - remarkHeight + 2;

        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdf.setTextColor(40, 40, 40);

        pdf.text(
          remarkLines,
          x + 2,
          remarkY,
          { baseline: "top" }
        );
      }

    }

    const footerParts = [];

    if (settings.footer) footerParts.push(settings.footer);
    if (settings.showDate) footerParts.push("Date: " + getDateString());

    if (settings.pageNumbers) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(100, 100, 100);

      pdf.text(
        "Page " + (pageIndex + 1) + " of " + pages.length,
        PAGE_WIDTH - 14,
        PAGE_HEIGHT - 14,
        { align: "right" }
      );
    }

    if (footerParts.length) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(60, 60, 60);

      pdf.text(
        pdf.splitTextToSize(footerParts.join(" | "), contentWidth),
        PAGE_WIDTH / 2,
        PAGE_HEIGHT - 14,
        { align: "center" }
      );
    }
  }

  pdf.setProperties({
    title: "Photo Report",
    subject: "Photo Documentation Report",
    creator: "Photo Report Maker"
  });

  pdf.setDisplayMode(1, "continuous", "UseNone");

  pdf.save(
    "Photo-Report-" +
    new Date().toISOString().slice(0, 10) +
    ".pdf"
  );
}

$("downloadPdfBtn").addEventListener("click", async () => {
  if (!reportItems.length) {
    alert("Please add images to your report first.");
    return;
  }

  if (isExporting) return;

  isExporting = true;

  const button = $("downloadPdfBtn");
  const original = button.textContent;

  button.disabled = true;
  button.textContent = "⏳ Preparing photos...";

  try {
    await generateDirectPdf();

  } catch (err) {
    console.error("Direct PDF export error:", err);

    alert(
      "PDF generation failed:\n\n" +
      (err.message || "Unknown error") +
      "\n\nPlease check the browser console."
    );

  } finally {
    isExporting = false;
    button.disabled = false;
    button.textContent = original;
  }
});
/* =========================
   PHOTO ROTATION + QUALITY HELPERS
========================= */

async function getRotatedImageData(item) {
  const angle = ((Number(item.rotation || 0) % 360) + 360) % 360;
  if (!angle) return item.image;

  const img = await loadImageForPdf(item.image);
  const swap = angle === 90 || angle === 270;

  const canvas = document.createElement("canvas");
  canvas.width = swap ? img.naturalHeight : img.naturalWidth;
  canvas.height = swap ? img.naturalWidth : img.naturalHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not rotate photo.");

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(angle * Math.PI / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

  const mime = item.image.substring(
    item.image.indexOf(":") + 1,
    item.image.indexOf(";")
  );

  return canvas.toDataURL(
    mime && mime.toLowerCase().includes("png") ? "image/png" : "image/jpeg",
    0.98
  );
}

function loadImageForWord(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        reject(new Error("Invalid image dimensions."));
        return;
      }

      resolve(img);
    };

    img.onerror = () => {
      reject(new Error("A report photo could not be loaded."));
    };

    img.src = dataUrl;
  });
}

function dataUrlToUint8Array(dataUrl) {
  const base64 = dataUrl.split(",")[1];

  if (!base64) {
    throw new Error("Invalid image data.");
  }

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

async function createWordImage(
  item,
  maxWidth,
  maxHeight,
  ImageRun,
  showBorder = true
) {
  const wordSource = await getRotatedImageData(item);
  const img = await loadImageForWord(wordSource);

  const ratio = Math.min(
    maxWidth / img.naturalWidth,
    maxHeight / img.naturalHeight,
    1
  );

  const width = Math.max(1, Math.round(img.naturalWidth * ratio));
  const height = Math.max(1, Math.round(img.naturalHeight * ratio));

  let imageData = dataUrlToUint8Array(wordSource);

  let mime = wordSource.substring(
    wordSource.indexOf(":") + 1,
    wordSource.indexOf(";")
  );

  let imageType = mime.toLowerCase().includes("png")
    ? "png"
    : "jpg";

  if (showBorder) {
    const canvas = document.createElement("canvas");

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");

    if (!ctx) {
      throw new Error("Could not prepare Word image.");
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    ctx.drawImage(img, 0, 0, width, height);

    ctx.strokeStyle = "#505050";
    ctx.lineWidth = Math.max(1, Math.round(width / 500));
    ctx.strokeRect(
      0,
      0,
      width - ctx.lineWidth,
      height - ctx.lineWidth
    );

    const borderedDataUrl = canvas.toDataURL("image/png");

    imageData = dataUrlToUint8Array(borderedDataUrl);
    imageType = "png";
  }

  return new ImageRun({
    data: imageData,
    transformation: {
      width,
      height
    },
    type: imageType
  });
}
async function generateWordDocument() {
  if (!window.docx) {
    throw new Error(
      "DOCX library not found. Please check the docx script in HTML."
    );
  }

  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    ImageRun,
    Table,
    TableRow,
    TableCell,
    AlignmentType,
    WidthType,
    VerticalAlign,
    BorderStyle,
    PageBreak,
    PageOrientation
  } = window.docx;

  const settings = getSettings();

  const pages = splitIntoPages(
    reportItems,
    getCapacity(settings)
  );

  const wordDimensions = getPageDimensions(settings);
  const pageWidth = Math.round(wordDimensions.width / 25.4 * 1440);
  const pageHeight = Math.round(wordDimensions.height / 25.4 * 1440);
  const margin = 720;

  const contentWidth = pageWidth - margin * 2;
  const contentHeight = pageHeight - margin * 2;

  const columnWidth = Math.floor(contentWidth / settings.cols);

  const maxImageWidth = Math.max(
    40,
    Math.floor(columnWidth / 15) - 20
  );

  const maxImageHeight = Math.max(
    40,
    Math.floor(contentHeight / settings.rows / 15) - 65
  );

  const border = {
    top: {
      style: BorderStyle.SINGLE,
      size: 4,
      color: "999999"
    },
    bottom: {
      style: BorderStyle.SINGLE,
      size: 4,
      color: "999999"
    },
    left: {
      style: BorderStyle.SINGLE,
      size: 4,
      color: "999999"
    },
    right: {
      style: BorderStyle.SINGLE,
      size: 4,
      color: "999999"
    }
  };

  const children = [];

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
    const pageItems = pages[pageIndex];

    if (pageIndex > 0) {
      children.push(
        new Paragraph({
          children: [new PageBreak()]
        })
      );
    }

    if (settings.header) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 240 },
          children: [
            new TextRun({
              text: settings.header,
              bold: true,
              size: 28
            })
          ]
        })
      );
    }

    const tableRows = [];

    for (let i = 0; i < pageItems.length; i += settings.cols) {
      const rowItems = pageItems.slice(
        i,
        i + settings.cols
      );

      const cells = [];

      for (let col = 0; col < settings.cols; col++) {
        const item = rowItems[col];

        if (!item) {
          cells.push(
            new TableCell({
              width: {
                size: columnWidth,
                type: WidthType.DXA
              },
              borders: border,
              children: [
                new Paragraph({ children: [] })
              ]
            })
          );

          continue;
        }

        const wordImage = await createWordImage(
          item,
          maxImageWidth,
          maxImageHeight,
          ImageRun,
          settings.imageBorder
        );

        const cellContent = [];

        cellContent.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: {
              after: 100
            },
            children: [wordImage]
          })
        );

        if (item.title) {
          cellContent.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: {
                before: 80,
                after: 120
              },
              children: [
                new TextRun({
                  text: item.title,
                  bold: true,
                  size: 20
                })
              ]
            })
          );
        }

        // Remark
        if (item.remark) {
          cellContent.push(
            new Paragraph({
              spacing: {
                before: 60,
                after: 80
              },
              children: [
                new TextRun({
                  text: "Remark: ",
                  bold: true,
                  size: 18
                }),
                new TextRun({
                  text: item.remark,
                  size: 18
                })
              ]
            })
          );
        }

        cells.push(
          new TableCell({
            width: {
              size: columnWidth,
              type: WidthType.DXA
            },
            margins: {
              top: 100,
              bottom: 100,
              left: 100,
              right: 100
            },
            verticalAlign: VerticalAlign.TOP,
            borders: border,
            children: cellContent
          })
        );
      }

      tableRows.push(
        new TableRow({
          cantSplit: true,
          children: cells
        })
      );
    }

    children.push(
      new Table({
        width: {
          size: contentWidth,
          type: WidthType.DXA
        },
        columnWidths: Array(settings.cols).fill(columnWidth),
        layout: window.docx.TableLayoutType.FIXED,
        rows: tableRows
      })
    );
        // Footer
    const footerParts = [];

    if (settings.footer) {
      footerParts.push(settings.footer);
    }

    if (settings.showDate) {
      footerParts.push("Date: " + getDateString());
    }

    if (settings.pageNumbers) {
      footerParts.push(
        "Page " + (pageIndex + 1) + " of " + pages.length
      );
    }

    if (footerParts.length) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: {
            before: 240
          },
          children: [
            new TextRun({
              text: footerParts.join(" | "),
              size: 18
            })
          ]
        })
      );
    }
  }

  // docx@8.5.0 applies the orientation by swapping the supplied
  // portrait-based page dimensions internally. Pass the paper's base
  // (portrait) dimensions here; use the already-oriented dimensions above
  // only for calculating the report content/table sizes.
  const basePaperDimensions =
    PAPER_SIZES_MM[settings.paperSize] || PAPER_SIZES_MM.a4;
  const wordBaseWidth = Math.round(basePaperDimensions[0] / 25.4 * 1440);
  const wordBaseHeight = Math.round(basePaperDimensions[1] / 25.4 * 1440);

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: wordBaseWidth,
              height: wordBaseHeight,
              orientation: settings.orientation === "landscape"
                ? PageOrientation.LANDSCAPE
                : PageOrientation.PORTRAIT
            },
            margin: {
              top: margin,
              right: margin,
              bottom: margin,
              left: margin
            }
          }
        },
        children
      }
    ]
  });

  const blob = await Packer.toBlob(doc);

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;

  link.download =
    "Photo-Report-" +
    new Date().toISOString().slice(0, 10) +
    ".docx";

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 5000);
}

$("downloadDocBtn").addEventListener("click", async () => {
  if (!reportItems.length) {
    alert("Please add images to your report first.");
    return;
  }

  if (isExporting) return;

  isExporting = true;

  const button = $("downloadDocBtn");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "Preparing DOCX document...";

  try {
    await generateWordDocument();

  } catch (error) {
    console.error("Word export error:", error);

    alert(
      "Word export failed:\n\n" +
      (error.message || "Unknown error") +
      "\n\nPlease check the browser console."
    );

  } finally {
    isExporting = false;
    button.disabled = false;
    button.textContent = originalText;
  }
});

/* =========================
   DRAG & DROP PHOTO REORDER (SWAP)
========================= */

(function addPhotoDragStyles() {
  if (document.getElementById("photo-drag-swap-styles")) return;

  const style = document.createElement("style");
  style.id = "photo-drag-swap-styles";

  style.textContent = `
    #previewPages .report-item[draggable="true"] {
      cursor: grab;
    }

    #previewPages .report-item.photo-dragging {
      opacity: .45;
      cursor: grabbing;
    }

    #previewPages .report-item.photo-drop-target {
      outline: 3px dashed #1764df;
      outline-offset: 2px;
      border-radius: 6px;
    }
  `;

  document.head.appendChild(style);
})();

let draggedPhotoId = null;

// Drag start
previewPages.addEventListener("dragstart", function (e) {
  const reportItem = e.target.closest(
    ".report-item[draggable='true']"
  );

  const imageWrap = e.target.closest(".report-image-wrap");

  // Drag photo only, not action buttons
  if (
    !reportItem ||
    !imageWrap ||
    e.target.closest("button, input")
  ) {
    e.preventDefault();
    return;
  }

  draggedPhotoId = reportItem.dataset.photoId;

  reportItem.classList.add("photo-dragging");

  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", draggedPhotoId);
  }
});

// Highlight drop target
previewPages.addEventListener("dragover", function (e) {
  const targetItem = e.target.closest(
    ".report-item[draggable='true']"
  );

  if (
    !draggedPhotoId ||
    !targetItem ||
    targetItem.dataset.photoId === draggedPhotoId
  ) {
    return;
  }

  e.preventDefault();

  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = "move";
  }

  previewPages
    .querySelectorAll(".photo-drop-target")
    .forEach(el => {
      el.classList.remove("photo-drop-target");
    });

  targetItem.classList.add("photo-drop-target");
});

// Swap two photos
previewPages.addEventListener("drop", function (e) {
  const targetItem = e.target.closest(
    ".report-item[draggable='true']"
  );

  if (!draggedPhotoId || !targetItem) return;

  e.preventDefault();

  const targetPhotoId = targetItem.dataset.photoId;

  if (
    !targetPhotoId ||
    targetPhotoId === draggedPhotoId
  ) {
    return;
  }

  const fromIndex = reportItems.findIndex(
    item => String(item.id) === String(draggedPhotoId)
  );

  const toIndex = reportItems.findIndex(
    item => String(item.id) === String(targetPhotoId)
  );

  if (fromIndex < 0 || toIndex < 0) return;

  // Swap entire photo records.
  // Image, title, remark and rotation remain together.
  [
    reportItems[fromIndex],
    reportItems[toIndex]
  ] = [
    reportItems[toIndex],
    reportItems[fromIndex]
  ];

  draggedPhotoId = null;

  // Refresh preview and page layout
  renderAll();
});

// Clean drag styling
previewPages.addEventListener("dragend", function () {
  draggedPhotoId = null;

  previewPages
    .querySelectorAll(
      ".photo-dragging, .photo-drop-target"
    )
    .forEach(el => {
      el.classList.remove(
        "photo-dragging",
        "photo-drop-target"
      );
    });
});

/* =========================================
   A4 PREVIEW PHOTO ACTIONS - OVERLAY
========================================= */

previewPages.addEventListener("click", async function (e) {
  const actionButton = e.target.closest("[data-action]");
  const photoWrap = e.target.closest(".report-image-wrap");
  const photoItem = photoWrap
    ? photoWrap.closest(".report-item")
    : null;

  if (actionButton) {
    e.stopPropagation();

    const id = actionButton.dataset.id;
    const itemIndex = reportItems.findIndex(
      item => String(item.id) === String(id)
    );

    if (itemIndex === -1) return;

    const item = reportItems[itemIndex];
    const action = actionButton.dataset.action;

    // ROTATE PHOTO CLOCKWISE 90 DEGREES
    if (action === "rotate") {
      item.rotation = ((Number(item.rotation || 0) + 90) % 360);
      renderAll();
      return;
    }

    // EDIT TITLE & REMARK
    if (action === "edit") {
      const newTitle = prompt("Edit photo title:", item.title || "");
      if (newTitle === null) return;

      const newRemark = prompt("Edit photo remark:", item.remark || "");
      if (newRemark === null) return;

      item.title = newTitle.trim();
      item.remark = newRemark.trim();

      renderAll();
      return;
    }

    // DELETE PHOTO
    if (action === "delete") {
      if (confirm(`Delete photo ${itemIndex + 1}?`)) {
        reportItems.splice(itemIndex, 1);
        renderAll();
      }
      return;
    }

    // REPLACE PHOTO
    if (action === "replace") {
      const wrapper = actionButton.closest(".photo-action-overlay");
      const fileInput = wrapper.querySelector(".overlay-replace-file");

      fileInput.click();
      return;
    }
  }

  // Tap photo to show/hide overlay
  if (photoItem) {
    const alreadyVisible = photoItem.classList.contains(
      "photo-actions-visible"
    );

    // Hide overlays on all photos first
    previewPages.querySelectorAll(".photo-actions-visible")
      .forEach(el => el.classList.remove("photo-actions-visible"));

    // Toggle the tapped photo
    if (!alreadyVisible) {
      photoItem.classList.add("photo-actions-visible");
    }
  }
});

// REPLACEMENT FILE SELECTED
previewPages.addEventListener("change", async function (e) {
  const fileInput = e.target.closest(".overlay-replace-file");
  if (!fileInput) return;

  const file = fileInput.files?.[0];
  const id = fileInput.dataset.id;

  if (!file || !file.type.startsWith("image/")) return;

  const index = reportItems.findIndex(
    item => String(item.id) === String(id)
  );

  if (index === -1) return;

  try {
    const imageData = await readImageFile(file);

    reportItems[index].image = imageData;
    reportItems[index].rotation = 0;
    reportItems[index].filename = file.name;

    renderAll();

  } catch (error) {
    alert("Photo replacement failed: " + error.message);

  } finally {
    fileInput.value = "";
  }
});

/* =========================
   INITIALIZE
========================= */

renderAll();

})();