const STORAGE_KEY = "migraine-crisis-log-v1";
const AUTO_PDF_KEY = "migraine-auto-pdf-generated-months-v1";
const AUTO_PDF_ENABLED_KEY = "migraine-auto-pdf-enabled-v1";

const form = document.getElementById("entry-form");
const monthFilter = document.getElementById("month-filter");
const historyBody = document.getElementById("history-body");
const totalCrisis = document.getElementById("total-crisis");
const avgIntensity = document.getElementById("avg-intensity");
const totalHours = document.getElementById("total-hours");
const dailyList = document.getElementById("daily-list");
const exportPdfBtn = document.getElementById("export-pdf-btn");
const autoPdfEnabled = document.getElementById("auto-pdf-enabled");
const pdfStatus = document.getElementById("pdf-status");
const installAppBtn = document.getElementById("install-app-btn");
const installStatus = document.getElementById("install-status");
let installPromptEvent = null;

function readEntries() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch (error) {
    return [];
  }
}

function saveEntries(entries) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function getCurrentMonth() {
  return new Date().toISOString().slice(0, 7);
}

function getSelectedMonth() {
  return monthFilter.value || getCurrentMonth();
}

function filterEntriesByMonth(entries, month) {
  return entries.filter((entry) => entry.date.startsWith(month));
}

function getPreviousMonth(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  const previous = new Date(year, monthNumber - 2, 1);
  const previousYear = previous.getFullYear();
  const previousMonth = String(previous.getMonth() + 1).padStart(2, "0");
  return `${previousYear}-${previousMonth}`;
}

function getMonthLabel(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  const monthDate = new Date(year, monthNumber - 1, 1);
  return monthDate.toLocaleDateString("es-ES", {
    month: "long",
    year: "numeric"
  });
}

function monthHasEnded(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  const endOfSelectedMonth = new Date(year, monthNumber, 0, 23, 59, 59, 999);
  return Date.now() >= endOfSelectedMonth.getTime();
}

function isAutoPdfEnabled() {
  const rawValue = localStorage.getItem(AUTO_PDF_ENABLED_KEY);
  if (rawValue === null) {
    return true;
  }
  return rawValue === "true";
}

function updatePdfControls() {
  const selectedMonth = getSelectedMonth();
  const isEnded = monthHasEnded(selectedMonth);
  exportPdfBtn.disabled = false;
  const baseMessage = isEnded
    ? "Mes cerrado: puedes generar el PDF."
    : "PDF manual disponible. El auto-PDF se ejecuta al cerrar el mes.";
  const autoMessage = isAutoPdfEnabled()
    ? "Auto-PDF activado."
    : "Auto-PDF desactivado.";
  pdfStatus.textContent = `${baseMessage} ${autoMessage}`;
}

function readGeneratedMonths() {
  try {
    return JSON.parse(localStorage.getItem(AUTO_PDF_KEY)) || [];
  } catch (error) {
    return [];
  }
}

function saveGeneratedMonths(months) {
  localStorage.setItem(AUTO_PDF_KEY, JSON.stringify(months));
}

function setAutoPdfEnabled(enabled) {
  localStorage.setItem(AUTO_PDF_ENABLED_KEY, String(enabled));
}

function isIosDevice() {
  const userAgent = navigator.userAgent || navigator.vendor || "";
  const isClassicIos = /iPad|iPhone|iPod/.test(userAgent);
  const isIpadOsDesktopMode =
    navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return isClassicIos || isIpadOsDesktopMode;
}

function downloadPdfFile(doc, filename) {
  if (isIosDevice()) {
    const blob = doc.output("blob");
    const url = URL.createObjectURL(blob);
    const openedTab = window.open(url, "_blank");
    if (!openedTab) {
      window.location.href = url;
    }
    pdfStatus.textContent = `PDF listo: ${filename}. En iOS usa Compartir > Guardar en Archivos.`;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }

  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  pdfStatus.textContent = `PDF descargado: ${filename}`;
  return true;
}

function render() {
  const allEntries = readEntries().sort((a, b) => (a.date < b.date ? 1 : -1));
  const monthlyEntries = filterEntriesByMonth(allEntries, getSelectedMonth());

  totalCrisis.textContent = String(monthlyEntries.length);

  const intensitySum = monthlyEntries.reduce(
    (total, entry) => total + entry.intensity,
    0
  );
  const avg = monthlyEntries.length ? intensitySum / monthlyEntries.length : 0;
  avgIntensity.textContent = avg.toFixed(1);

  const hours = monthlyEntries.reduce((total, entry) => total + entry.duration, 0);
  totalHours.textContent = String(hours);

  renderDailyStats(monthlyEntries);
  renderTable(monthlyEntries);
  updatePdfControls();
}

function renderDailyStats(entries) {
  const byDay = entries.reduce((acc, entry) => {
    acc[entry.date] = (acc[entry.date] || 0) + 1;
    return acc;
  }, {});

  const rows = Object.entries(byDay).sort((a, b) => (a[0] > b[0] ? 1 : -1));
  dailyList.innerHTML = "";

  if (!rows.length) {
    dailyList.innerHTML = "<li>No hay crisis registradas para este mes.</li>";
    return;
  }

  rows.forEach(([day, count]) => {
    const li = document.createElement("li");
    li.innerHTML = `<span>${day}</span><strong>${count}</strong>`;
    dailyList.appendChild(li);
  });
}

function renderTable(entries) {
  historyBody.innerHTML = "";

  if (!entries.length) {
    historyBody.innerHTML =
      '<tr><td colspan="5">No hay registros en este mes.</td></tr>';
    return;
  }

  entries.forEach((entry) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${entry.date}</td>
      <td>${entry.intensity}/10</td>
      <td>${entry.duration} h</td>
      <td>${entry.notes || "-"}</td>
      <td><button class="delete-btn" data-id="${entry.id}">Eliminar</button></td>
    `;
    historyBody.appendChild(tr);
  });
}

function generateMonthlyPdf(month = getSelectedMonth()) {
  try {
    const targetMonth =
      typeof month === "string" && /^\d{4}-\d{2}$/.test(month)
        ? month
        : getSelectedMonth();
    const entries = filterEntriesByMonth(readEntries(), targetMonth).sort((a, b) =>
      a.date > b.date ? 1 : -1
    );

    const intensitySum = entries.reduce((total, entry) => total + entry.intensity, 0);
    const avg = entries.length ? (intensitySum / entries.length).toFixed(1) : "0.0";
    const hours = entries.reduce((total, entry) => total + entry.duration, 0);

    const jsPdfApi = window.jspdf;
    if (!jsPdfApi || !jsPdfApi.jsPDF) {
      pdfStatus.textContent = "Error: no se pudo cargar la libreria PDF.";
      return false;
    }

    const doc = new jsPdfApi.jsPDF();
    const monthLabel = getMonthLabel(targetMonth);
    const fileMonth = targetMonth.replace("-", "_");

    doc.setFontSize(16);
    doc.text("Informe mensual de crisis de migraña", 14, 20);
    doc.setFontSize(12);
    doc.text(`Mes: ${monthLabel}`, 14, 30);
    doc.text(`Total de crisis: ${entries.length}`, 14, 38);
    doc.text(`Intensidad promedio: ${avg}`, 14, 46);
    doc.text(`Horas totales: ${hours}`, 14, 54);

    let y = 66;
    doc.setFontSize(11);
    doc.text("Detalle de registros:", 14, y);
    y += 8;

    if (!entries.length) {
      doc.text("No hay registros para este mes.", 14, y);
    } else {
      entries.forEach((entry) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
        }
        const note = entry.notes ? entry.notes : "-";
        const line = `${entry.date} | Int: ${entry.intensity}/10 | Dur: ${entry.duration}h | Notas: ${note}`;
        const wrapped = doc.splitTextToSize(line, 180);
        doc.text(wrapped, 14, y);
        y += wrapped.length * 6 + 2;
      });
    }

    return downloadPdfFile(doc, `migranas_${fileMonth}.pdf`);
  } catch (error) {
    pdfStatus.textContent = "Error al generar el PDF. Intenta de nuevo.";
    return false;
  }
}

function tryAutoGenerateLastMonthPdf() {
  if (!isAutoPdfEnabled()) {
    return;
  }

  const currentMonth = getCurrentMonth();
  const previousMonth = getPreviousMonth(currentMonth);
  const generatedMonths = readGeneratedMonths();

  if (generatedMonths.includes(previousMonth)) {
    return;
  }

  const previousMonthEntries = filterEntriesByMonth(readEntries(), previousMonth);
  if (!previousMonthEntries.length) {
    return;
  }

  const generated = generateMonthlyPdf(previousMonth);
  if (!generated) {
    return;
  }

  saveGeneratedMonths([...generatedMonths, previousMonth]);
  pdfStatus.textContent = `PDF de ${getMonthLabel(previousMonth)} generado automaticamente.`;
}

function initializePwaInstall() {
  if (!("serviceWorker" in navigator)) {
    installStatus.textContent = "Tu navegador no soporta modo app instalable.";
    return;
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPromptEvent = event;
    installAppBtn.hidden = false;
    installStatus.textContent = "Puedes instalar esta app en tu dispositivo.";
  });

  window.addEventListener("appinstalled", () => {
    installPromptEvent = null;
    installAppBtn.hidden = true;
    installStatus.textContent = "App instalada correctamente.";
  });

  if (window.matchMedia("(display-mode: standalone)").matches) {
    installStatus.textContent = "La app ya esta abierta en modo instalado.";
  } else {
    installStatus.textContent =
      "Abre esta pagina en localhost o HTTPS para instalarla.";
  }
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  try {
    await navigator.serviceWorker.register("./service-worker.js");
  } catch (error) {
    installStatus.textContent = "No se pudo activar el modo offline.";
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const formData = new FormData(form);
  const entry = {
    id: crypto.randomUUID(),
    date: formData.get("date"),
    intensity: Number(formData.get("intensity")),
    duration: Number(formData.get("duration")),
    notes: String(formData.get("notes") || "").trim()
  };

  if (!entry.date || entry.intensity < 1 || entry.intensity > 10 || entry.duration < 1) {
    return;
  }

  const entries = readEntries();
  entries.push(entry);
  saveEntries(entries);
  form.reset();
  render();
});

monthFilter.addEventListener("change", render);
exportPdfBtn.addEventListener("click", () => {
  pdfStatus.textContent = "Generando PDF...";
  generateMonthlyPdf();
});
autoPdfEnabled.addEventListener("change", () => {
  setAutoPdfEnabled(autoPdfEnabled.checked);
  render();
});
installAppBtn.addEventListener("click", async () => {
  if (!installPromptEvent) {
    installStatus.textContent =
      "La instalacion no esta disponible en este navegador.";
    return;
  }

  installPromptEvent.prompt();
  const result = await installPromptEvent.userChoice;
  installStatus.textContent =
    result.outcome === "accepted"
      ? "Instalacion aceptada."
      : "Instalacion cancelada.";
  installPromptEvent = null;
  installAppBtn.hidden = true;
});

historyBody.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement)) {
    return;
  }

  const entryId = target.dataset.id;
  if (!entryId) {
    return;
  }

  const entries = readEntries().filter((entry) => entry.id !== entryId);
  saveEntries(entries);
  render();
});

monthFilter.value = getCurrentMonth();
autoPdfEnabled.checked = isAutoPdfEnabled();
document.getElementById("date").valueAsDate = new Date();
tryAutoGenerateLastMonthPdf();
render();
initializePwaInstall();
registerServiceWorker();
