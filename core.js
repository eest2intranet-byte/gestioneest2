// ============================================================================
// CORE.JS — Base, Estado Global, Navegación, Escudo/Canvas y Config Personal
// ============================================================================

const DEFAULT_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbysbbhvPSA3iPtB_CPt7bFZSHiJW_CsjOks9wskHLwaae1mHc-lJMNA_4HOKJHJ8-BPvA/exec";

const ESCUDO_EEST2_SVG = "data:image/svg+xml;utf8," + encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 340">
    <path d="M40 25 L280 25 L292 50 C282 140 282 225 160 288 C38 225 38 140 28 50 Z" fill="#ffffff" stroke="#000000" stroke-width="11" stroke-linejoin="round"/>
    <g transform="translate(135,125)" fill="#cbd5e1" stroke="#000000" stroke-width="3">
      <circle r="54"/>
      <circle r="34" fill="#ffffff"/>
      <line x1="-34" y1="0" x2="34" y2="0" stroke-width="8"/>
      <line x1="0" y1="-34" x2="0" y2="34" stroke-width="8"/>
      <circle r="64" fill="none" stroke="#000000" stroke-width="12" stroke-dasharray="14 11"/>
    </g>
    <g stroke="#000000" stroke-width="10" fill="none" stroke-linecap="round">
      <line x1="168" y1="62" x2="95" y2="205"/>
      <line x1="142" y1="74" x2="182" y2="96"/>
      <path d="M62 155 C60 205 95 228 135 212" stroke-width="11"/>
      <polygon points="56,145 45,172 74,167" fill="#000000" stroke="none"/>
      <polygon points="145,212 118,202 126,229" fill="#000000" stroke="none"/>
    </g>
    <g transform="translate(235,135)">
      <path d="M0 95 Q5 20 -8 -65" stroke="#b45309" stroke-width="4" fill="none"/>
      <ellipse cx="-4" cy="-40" rx="6" ry="13" transform="rotate(-20 -4 -40)" fill="#f59e0b" stroke="#92400e" stroke-width="1.5"/>
      <ellipse cx="6" cy="-25" rx="6" ry="13" transform="rotate(20 6 -25)" fill="#f59e0b" stroke="#92400e" stroke-width="1.5"/>
      <ellipse cx="-2" cy="-10" rx="6" ry="13" transform="rotate(-20 -2 -10)" fill="#f59e0b" stroke="#92400e" stroke-width="1.5"/>
      <ellipse cx="7" cy="5" rx="6" ry="13" transform="rotate(20 7 5)" fill="#f59e0b" stroke="#92400e" stroke-width="1.5"/>
      <ellipse cx="-1" cy="20" rx="6" ry="13" transform="rotate(-20 -1 20)" fill="#f59e0b" stroke="#92400e" stroke-width="1.5"/>
      <ellipse cx="7" cy="35" rx="6" ry="13" transform="rotate(20 7 35)" fill="#f59e0b" stroke="#92400e" stroke-width="1.5"/>
    </g>
    <g transform="translate(135,180) rotate(-14)">
      <path d="M0 0 L48 -10 L48 45 L0 55 Z" fill="#f8fafc" stroke="#1e293b" stroke-width="3"/>
      <path d="M48 -10 L96 0 L96 55 L48 45 Z" fill="#f1f5f9" stroke="#1e293b" stroke-width="3"/>
    </g>
    <text x="160" y="314" font-family="Arial, sans-serif" font-size="18" font-weight="bold" text-anchor="middle" fill="#000">E.E.S.T. N°2 de San Fernando</text>
    <text x="160" y="335" font-family="Arial, sans-serif" font-size="15.5" font-weight="bold" text-anchor="middle" fill="#000">"Pbro. Dr. Manuel de San Ginés"</text>
  </svg>
`);

function cargarLogosEscudoEEST2() {
  document.querySelectorAll(".school-logo-eest2").forEach(img => {
    img.src = "logo.png";
    img.onerror = function() {
      this.onerror = null;
      this.src = ESCUDO_EEST2_SVG;
    };
  });
  if (typeof cargarImagenEscudoEEST2Canvas === "function") {
    cargarImagenEscudoEEST2Canvas();
  }
}

let scriptUrl = localStorage.getItem("eest2_script_url") || DEFAULT_SCRIPT_URL;
let primeraCargaApp = true;
let deferredPrompt = null;

// Limpiar cualquier contraseña guardada de versiones anteriores
localStorage.removeItem("eest2_auth_pass");

function escHtml(str) {
  return String(str === undefined || str === null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const LETRAS_GRUPOS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

function esGrupoSinAsignar(grp) {
  const s = String(grp || "").trim().toUpperCase();
  return !s || s === "SIN ASIGNAR" || s === "SIN GRUPO" || s === "-";
}

function normalizarGrupoLetra(grpRaw) {
  const s = String(grpRaw || "").replace(/\s+/g, " ").trim().toUpperCase();
  if (!s || s === "SIN ASIGNAR" || s === "SIN GRUPO" || s === "-") return "SIN ASIGNAR";
  if (/^[A-Z]$/.test(s)) return "GRUPO " + s;
  const m = s.match(/^(?:GRUPO|GR\.?)\s*([A-Z0-9]+)$/);
  if (m && m[1]) return "GRUPO " + m[1];
  return s;
}

function generarOpcionesGruposHTML(valorActual) {
  const normVal = normalizarGrupoLetra(valorActual);
  let html = `<option value="SIN ASIGNAR" ${normVal === "SIN ASIGNAR" ? "selected" : ""}>SIN ASIGNAR</option>`;
  let encontrado = (normVal === "SIN ASIGNAR");
  LETRAS_GRUPOS.forEach(l => {
    const val = "GRUPO " + l;
    if (normVal === val) encontrado = true;
    html += `<option value="${val}" ${normVal === val ? "selected" : ""}>${val}</option>`;
  });
  if (!encontrado && normVal) {
    html += `<option value="${escHtml(normVal)}" selected>${escHtml(normVal)}</option>`;
  }
  return html;
}

let sesionAuth = {
  usuario: localStorage.getItem("eest2_auth_user") || sessionStorage.getItem("eest2_auth_user") || "",
  token: sessionStorage.getItem("eest2_auth_token") || localStorage.getItem("eest2_auth_token") || ""
};

let preferenciaAppWA = localStorage.getItem("eest2_tipo_app_wa") || "W4B";
let cicloSeleccionado = localStorage.getItem("eest2_ultimo_ciclo") || "";

const nativeFetch = window.fetch.bind(window);
window.fetch = async function(input, init) {
  const url = typeof input === "string" ? input : input.url;
  const esAppsScript = Boolean(url && url.indexOf("script.google.com") !== -1);

  if (esAppsScript && init && init.method && init.method.toUpperCase() === "POST" && init.body) {
    try {
      const parsed = JSON.parse(init.body);
      if (!["login", "solicitarRegistroPersonal", "confirmarRegistroPersonal", "solicitarRecuperacionClave", "confirmarRecuperacionClave"].includes(parsed.accion)) {
        parsed.authToken = sesionAuth.token;
      }
      if (!parsed.ciclo && cicloSeleccionado) parsed.ciclo = cicloSeleccionado;
      init.body = JSON.stringify(parsed);
    } catch (e) {}
  }

  if (!esAppsScript) {
    return nativeFetch(input, init);
  }

  // Reintento automático silencioso si el servidor está ocupado por concurrencia (30+ usuarios)
  const MAX_REINTENTOS = 2;
  for (let intento = 0; intento <= MAX_REINTENTOS; intento++) {
    try {
      const resp = await nativeFetch(input, init);
      if ((resp.status === 429 || resp.status === 503) && intento < MAX_REINTENTOS) {
        await new Promise(r => setTimeout(r, 900 * (intento + 1) + Math.floor(Math.random() * 400)));
        continue;
      }
      if (intento < MAX_REINTENTOS) {
        try {
          const clon = resp.clone();
          const data = await clon.json();
          if (data && data.ocupado) {
            await new Promise(r => setTimeout(r, 1000 * (intento + 1) + Math.floor(Math.random() * 500)));
            continue;
          }
        } catch (e) {}
      }
      return resp;
    } catch (err) {
      if (intento < MAX_REINTENTOS) {
        await new Promise(r => setTimeout(r, 900 * (intento + 1)));
        continue;
      }
      throw err;
    }
  }
  return nativeFetch(input, init);
};

let estado = {
  cicloActual: "",
  estadoCicloActual: "ACTIVO",
  ciclosLectivos: [],
  cursoActual: "",
  cursos: [],
  cursosTotales: [],
  metadatosCursos: {},
  usuarioActual: null,
  usuariosSistema: [],
  codigosAcceso: [],
  materias: [],
  estudiantes: [],
  columnasInasistencias: null,
  historialAsistencias: [],
  horarioParte: null,
  notificacionesCurso: [],
  actasCurso: [],
  pendientesCurso: [],
  esCicloBasico: false
};

let asistenciaActual = {};
let materiasSinProfesorActual = [];
let filasEditorHorarioTemp = [];

let configInformeAlumno = {
  ambito: "TODO",
  filtroMaterias: "TODAS",
  soloCamposCargadosWA: true,
  telefonoPadre: "",
  fechasExtraTeo: "",
  fechasExtraTal: "",
  notaAdicional: ""
};

const MESES_LISTA = [
  "Marzo", "Abril", "Mayo", "Junio", "Julio",
  "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

const DIAS_SEMANA_ORDEN = ["LUNES", "MARTES", "MIÉRCOLES", "JUEVES", "VIERNES"];

const SUB_CAMPOS = [
  { key: "val1", label: "1° Val. Prel.", shortLabel: "1°V", offset: 0, tipo: "val" },
  { key: "cal1", label: "Calif. 1°C", shortLabel: "1°C", offset: 1, tipo: "cal" },
  { key: "val2", label: "2° Val. Prel.", shortLabel: "2°V", offset: 2, tipo: "val" },
  { key: "cal2", label: "Calif. 2°C", shortLabel: "2°C", offset: 3, tipo: "cal" },
  { key: "int1", label: "Intensif. 1°C", shortLabel: "Int1", offset: 4, tipo: "cal" },
  { key: "intDic", label: "Intensif. Dic.", shortLabel: "Dic", offset: 5, tipo: "cal" },
  { key: "intFeb", label: "Intensif. Feb.", shortLabel: "Feb", offset: 6, tipo: "cal" },
  { key: "final", label: "Calif. Final", shortLabel: "Fin", offset: 7, tipo: "cal" }
];

window.addEventListener("DOMContentLoaded", () => {
  aplicarTemaVisual(localStorage.getItem("eest2_theme") || "light", true);
  actualizarEtiquetasVersionApp();
  cargarLogosEscudoEEST2();
  if (typeof inicializarFechaHoy === "function") inicializarFechaHoy();

  const precGuardado = localStorage.getItem("eest2_preceptor") || "";
  const inpPrec = document.getElementById("asistPreceptor");
  if (inpPrec) inpPrec.value = precGuardado;

  sincronizarSelectoresAppWA();

  // La sesión inicial la resuelve supabase-api.js mediante Google OAuth
});

function cambiarPreferenciaAppWA(nuevoTipo) {
  preferenciaAppWA = (nuevoTipo === "PERSONAL") ? "PERSONAL" : "W4B";
  localStorage.setItem("eest2_tipo_app_wa", preferenciaAppWA);
  sincronizarSelectoresAppWA();
}

function obtenerEtiquetaAppWA() {
  return preferenciaAppWA === "PERSONAL" ? "WhatsApp Personal" : "WhatsApp Business";
}

function sincronizarSelectoresAppWA() {
  const selAsist = document.getElementById("asistTipoAppWA");
  if (selAsist) selAsist.value = preferenciaAppWA;

  const selInf = document.getElementById("infTipoAppWA");
  if (selInf) selInf.value = preferenciaAppWA;

  const nombreApp = obtenerEtiquetaAppWA();
  const btnGuardar = document.getElementById("btnSoloGuardarAsistencia");
  if (btnGuardar && !btnGuardar.disabled) btnGuardar.textContent = "💾 Guardar Asistencia";

  const btnSoloAbrir = document.getElementById("btnSoloAbrirWA");
  if (btnSoloAbrir) btnSoloAbrir.textContent = `💬 Enviar texto por ${nombreApp}`;

  const btnEnvAlu = document.getElementById("btnEnviarWAAlumno");
  if (btnEnvAlu) btnEnvAlu.textContent = `💬 Enviar texto por ${nombreApp}`;
}

function ocultarPantallaCargaInicial() {
  const loader = document.getElementById("initialLoaderOverlay");
  if (loader) loader.classList.add("hidden-loader");
}

function actualizarEtiquetaBotonPWA() {
  const btn = document.getElementById("btnInstalarPWA");
  if (!btn) return;
  const esMovil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
  const lbl = btn.querySelector(".btn-pwa-lbl");
  if (esMovil) {
    btn.title = "Instalar App en el Celular";
    if (lbl) lbl.textContent = "Instalar App";
    else btn.textContent = "Instalar App";
  } else {
    btn.title = "Instalar App en la PC";
    if (lbl) lbl.textContent = "Instalar en PC";
    else btn.textContent = "Instalar en PC";
  }
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const btn = document.getElementById("btnInstalarPWA");
  if (btn) {
    actualizarEtiquetaBotonPWA();
    btn.style.display = "inline-flex";
  }
});

function instalarPWA() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then((choiceResult) => {
      if (choiceResult.outcome === "accepted") {
        document.getElementById("btnInstalarPWA").style.display = "none";
      }
      deferredPrompt = null;
    });
  } else {
    const esMovil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
    if (esMovil) {
      alert("Para instalar en iPhone/iPad: Tocá el botón de Compartir en Safari y seleccioná 'Agregar a la pantalla de inicio'. En Android, elegí 'Instalar aplicación' en el menú de Chrome.");
    } else {
      alert("Para instalar en la PC: hacé clic en el ícono de instalación en la barra de direcciones de Chrome o Edge (a la derecha de la URL).");
    }
  }
}

function mostrarToast(msg, duracion = 2800) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg;
  t.style.display = "block";
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.style.display = "none"; }, duracion);
}

let vistaActualApp = localStorage.getItem("eest2_vista_inicial") || "inicio";
const vistasSucias = { inicio: true, asistencia: true, registro: true, parte: true, materia: true, alumno: true, actas: true, planilla: true, personal: true };

function marcarVistasSucias(excluirVista = "") {
  Object.keys(vistasSucias).forEach(k => {
    if (k !== excluirVista) vistasSucias[k] = true;
  });
}

function renderizarVistaSiCorresponde(nombre) {
  if (nombre === "inicio") {
    if (typeof renderVistaHome === "function") renderVistaHome();
  } else if (nombre === "personal") {
    if (typeof renderVistaPersonal === "function") renderVistaPersonal();
  } else if (nombre === "registro") {
    if (typeof renderVistaRegistroMensual === "function") renderVistaRegistroMensual();
  } else if (nombre === "asistencia") {
    if (typeof renderListaAsistencia === "function") renderListaAsistencia();
    if (typeof renderTablaAcumuladoInasistencias === "function") renderTablaAcumuladoInasistencias();
    if (typeof renderHistorialAsistencias === "function") renderHistorialAsistencias();
  } else if (nombre === "parte") {
    if (typeof pdRenderCurrentSelection === "function") pdRenderCurrentSelection();
  } else if (nombre === "materia") {
    if (typeof renderVistaMateria === "function") renderVistaMateria();
  } else if (nombre === "alumno") {
    if (typeof renderVistaAlumno === "function") renderVistaAlumno();
  } else if (nombre === "actas") {
    if (typeof renderVistaActas === "function") renderVistaActas();
  } else if (nombre === "planilla") {
    if (typeof renderTablaCompleta === "function") renderTablaCompleta();
  }
  vistasSucias[nombre] = false;
}

// Limpiar cualquier caché local vieja de cursos que haya quedado guardada
try {
  Object.keys(localStorage).forEach(k => {
    if (k.indexOf("eest2_cache_") === 0) localStorage.removeItem(k);
  });
} catch (e) {}

function mostrarVista(nombre) {
  const permitidas = obtenerPestanasPermitidasActual();
  if (!permitidas.includes(nombre)) {
    nombre = permitidas[0] || "materia";
  }
  vistaActualApp = nombre;
  const btnLogo = document.getElementById("btnLogoInicio");
  if (btnLogo) btnLogo.classList.toggle("is-home-active", nombre === "inicio");
  ["inicio", "asistencia", "registro", "parte", "materia", "alumno", "actas", "planilla", "personal"].forEach(v => {
    const sec = document.getElementById(`vista-${v}`);
    const btn = document.getElementById(`tabBtn-${v}`);
    const permitido = permitidas.includes(v);
    if (sec) sec.classList.toggle("hidden", v !== nombre);
    if (btn) {
      btn.style.display = permitido ? "" : "none";
      btn.classList.toggle("active", v === nombre);
      if (v === nombre && permitido && typeof btn.scrollIntoView === "function") {
        try { btn.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" }); } catch (e) {}
      }
    }
  });
  if (vistasSucias[nombre] || nombre === "parte" || nombre === "actas" || nombre === "inicio" || nombre === "personal" || nombre === "registro") {
    renderizarVistaSiCorresponde(nombre);
  }
}

function actualizarSubtituloHeader() {
  const esFam = esRolFamiliaActual();
  if (esFam) {
    const aluNombre = (estado.estudiantes && estado.estudiantes[0]) ? estado.estudiantes[0].nombre : "";
    document.getElementById("statusSubtitle").textContent = `Portal de Familias — Curso: ${estado.cursoActual.replace(/_/g, " ")} ${aluNombre ? "• " + aluNombre : ""}`;
    primeraCargaApp = false;
  } else {
    const cantActivos = (estado.estudiantes || []).filter(e => !esEstudianteTachado(e)).length;
    const tagCiclo = estado.cicloActual ? `Ciclo ${estado.cicloActual} • ` : "";
    document.getElementById("statusSubtitle").textContent = `${tagCiclo}Curso: ${estado.cursoActual.replace(/_/g, " ")} (${cantActivos} activos)`;
  }
}

async function cargarDatosDesdeSheet(nombreCurso, mostrarSelectorInicial = false) {
  try {
    document.getElementById("statusSubtitle").textContent = "Sincronizando datos...";
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "obtenerDatos",
        curso: nombreCurso || "",
        ciclo: cicloSeleccionado || ""
      })
    });
    const json = await resp.json();
    ocultarPantallaCargaInicial();

    if (!json.ok) {
      if (json.debeCambiarClave) {
        abrirModalCambioClaveObligatorio();
        return false;
      }
      if (json.requiereLogin) {
        sesionAuth.token = "";
        localStorage.removeItem("eest2_auth_token");
        sessionStorage.removeItem("eest2_auth_token");
        document.getElementById("statusSubtitle").textContent = "Sesión requerida";
        mostrarPantallaLogin(json.error || "Iniciá sesión para continuar.");
        return false;
      }
      throw new Error(json.error || "Error al leer datos");
    }

    aplicarDatosRecibidos(json.data, false);
    actualizarSubtituloHeader();
    if (!esRolFamiliaActual() && mostrarSelectorInicial && primeraCargaApp) {
      primeraCargaApp = false;
      abrirModalSelectorCurso(false);
    }
    return true;
  } catch (err) {
    ocultarPantallaCargaInicial();
    document.getElementById("statusSubtitle").textContent = "Error de conexión";
    mostrarToast("Error: " + err.message, 4000);
    return false;
  }
}

function aplicarDatosRecibidos(data, preservarSeleccionPantalla = false) {
  const copiaAsistenciaPrevia = { ...asistenciaActual };
  const copiaSinProfPrevia = [...materiasSinProfesorActual];
  const alumnoSelPrevio = document.getElementById("alumnoSelect")?.value || "";
  const materiaSelPrevia = document.getElementById("materiaSelect")?.value || "";

  if (data && Array.isArray(data.estudiantes) && typeof ordenarEstudiantesPorNumero === "function") {
    ordenarEstudiantesPorNumero(data.estudiantes);
  }

  estado = data;

  if (estado.usuarioActual) {
    const pill = document.getElementById("userSessionPill");
    if (pill) {
      pill.style.display = "inline-flex";
      document.getElementById("lblActiveUserName").textContent = estado.usuarioActual.nombre;
      document.getElementById("lblActiveUserRole").textContent = obtenerRolesActuales().join(" + ") + (rolSimuladoAdmin ? " (SIM)" : "");
    }
    if (estado.usuarioActual.nombre && !esRolFamiliaActual()) {
      document.getElementById("asistPreceptor").value = estado.usuarioActual.nombre;
    }
    const barSim = document.getElementById("adminRoleSimulatorBar");
    if (barSim) {
      barSim.style.display = esAdminRealActual() ? "flex" : "none";
      const selSim = document.getElementById("selSimularRolAdmin");
      if (selSim) selSim.value = rolSimuladoAdmin || "ADMIN";
      const btnVolver = document.getElementById("btnVolverAdminReal");
      if (btnVolver) btnVolver.style.display = rolSimuladoAdmin ? "inline-flex" : "none";
    }
    renderBarraSelectorRolDual();
  }

  const esJefe = esAdminODirectivoActual();
  const esFam = esRolFamiliaActual();

  document.querySelectorAll(".staff-only-ctrl").forEach(el => {
    el.style.display = esFam ? "none" : "";
  });
  const barStaff = document.getElementById("headerStaffControlsBar");
  if (barStaff) barStaff.style.display = esFam ? "none" : "flex";
  const navTabs = document.getElementById("mainNavTabs");
  if (navTabs) navTabs.style.display = esFam ? "none" : "grid";
  const boxSelAlu = document.getElementById("boxSelectorAlumnoStaff");
  if (boxSelAlu) boxSelAlu.style.display = esFam ? "none" : "flex";
  const lblTitAlu = document.getElementById("lblTituloVistaAlumno");
  if (lblTitAlu) {
    lblTitAlu.textContent = esFam
      ? "Portal de Familias"
      : "Legajo del Estudiante";
  }

  if (data.cicloActual) {
    cicloSeleccionado = String(data.cicloActual);
    localStorage.setItem("eest2_ultimo_ciclo", cicloSeleccionado);
  }

  const selCiclo = document.getElementById("cicloSelect");
  if (selCiclo) {
    selCiclo.innerHTML = "";
    (data.ciclosLectivos || []).forEach(c => {
      const opt = document.createElement("option");
      opt.value = c.ciclo;
      const tagEst = c.estado === "CERRADO" ? " [Cerrado]" : (c.estado === "PREPARACION" ? " [En preparación]" : "");
      opt.textContent = `${c.etiqueta}${tagEst}`;
      if (String(c.ciclo) === String(data.cicloActual)) opt.selected = true;
      selCiclo.appendChild(opt);
    });
  }

  const btnUsrs = document.getElementById("btnAdminUsuarios");
  if (btnUsrs) btnUsrs.style.display = (!esFam && esJefe) ? "inline-flex" : "none";
  const btnCiclos = document.getElementById("btnAdminCiclos");
  if (btnCiclos) btnCiclos.style.display = (!esFam && esJefe) ? "inline-flex" : "none";
  const esSoloAdmin = tieneRolActual("ADMIN");
  const btnNC1 = document.getElementById("btnHeaderNuevoCurso");
  if (btnNC1) btnNC1.style.display = (!esFam && esSoloAdmin) ? "inline-flex" : "none";
  const btnNC2 = document.getElementById("btnAbrirFormCrearCurso");
  if (btnNC2) btnNC2.style.display = (!esFam && esSoloAdmin) ? "inline-flex" : "none";

  const lblCursoPD = document.getElementById("pdCursoLabel");
  if (lblCursoPD) lblCursoPD.textContent = (data.cursoActual || "").replace(/_/g, " ");

  poblarSelectorCursosAgrupado(data.cursos || [], data.cursoActual);

  if (typeof actualizarOpcionesTurnoGrupo === "function") actualizarOpcionesTurnoGrupo();

  if (preservarSeleccionPantalla && Object.keys(copiaAsistenciaPrevia).length > 0) {
    asistenciaActual = copiaAsistenciaPrevia;
    materiasSinProfesorActual = copiaSinProfPrevia;
  } else if (typeof cargarParteGuardadoSiExiste === "function") {
    cargarParteGuardadoSiExiste();
  }

  if (typeof poblarSelectorMateriasOrdenado === "function") poblarSelectorMateriasOrdenado(materiaSelPrevia);

  const selAlu = document.getElementById("alumnoSelect");
  if (selAlu) {
    selAlu.innerHTML = "";
    (data.estudiantes || []).forEach(e => {
      const opt = document.createElement("option");
      opt.value = e.filaHoja;
      const marcaTachado = esEstudianteTachado(e) ? " [🚫 TACHADO]" : "";
      opt.textContent = `${e.orden}. ${e.nombre} (${e.grupo})${marcaTachado}`;
      selAlu.appendChild(opt);
    });
    if ([...selAlu.options].some(o => o.value === String(alumnoSelPrevio))) {
      selAlu.value = alumnoSelPrevio;
    } else if (selAlu.options.length > 0) {
      selAlu.selectedIndex = 0;
    }
  }

  const btnOtroHijo = document.getElementById("btnFamiliaVincularOtro");
  if (btnOtroHijo) btnOtroHijo.style.display = esFam ? "inline-flex" : "none";
  if (esFam) {
    mostrarVista("alumno");
    if (typeof renderVistaAlumno === "function") renderVistaAlumno();
    if (typeof mostrarGuiaBienvenidaSiCorresponde === "function") mostrarGuiaBienvenidaSiCorresponde();
    return;
  }

  // Ajustar botones del encabezado según rol(es)
  const btnMisAsig = document.getElementById("btnMisAsignaciones");
  if (btnMisAsig) btnMisAsig.style.display = (!esFam) ? "inline-flex" : "none";

  const puedeEditarMatricula = esPreceptorEnCursoActual() || tieneRolActual("SECRETARIA");
  const tieneCursoAct = Boolean(data.cursoActual && (data.cursos || []).length > 0);
  const puedeConfigHor = esPreceptorEnCursoActual() && tieneCursoAct;
  const btnHor = document.getElementById("btnHeaderHorariosModal");
  if (btnHor) btnHor.style.display = (!esFam && puedeConfigHor) ? "inline-flex" : "none";
  const btnHorSel = document.getElementById("btnSelectorConfigHorario");
  if (btnHorSel) btnHorSel.style.display = puedeConfigHor ? "inline-flex" : "none";

  document.querySelectorAll("#headerStaffControlsBar button").forEach(b => {
    if (b.id === "btnHeaderConfigPersonal") {
      b.style.display = (!esFam) ? "inline-flex" : "none";
    } else if (b.id === "btnHeaderNuevoCurso") {
      b.style.display = (!esFam && esSoloAdmin) ? "inline-flex" : "none";
    } else {
      b.style.display = (!esFam && puedeEditarMatricula) ? "inline-flex" : "none";
    }
  });
  const barraMatPl = document.getElementById("barraGestionMatriculaPlanilla");
  if (barraMatPl) barraMatPl.style.display = (!esFam && puedeEditarMatricula) ? "flex" : "none";

  const tabsPerm = obtenerPestanasPermitidasActual();
  if (!tabsPerm.includes(vistaActualApp)) {
    vistaActualApp = tabsPerm[0] || "materia";
  }

  marcarVistasSucias();
  mostrarVista(vistaActualApp);
  renderTarjetasCursosEnModal();
  sincronizarSelectoresAppWA();
  if (typeof mostrarGuiaBienvenidaSiCorresponde === "function") mostrarGuiaBienvenidaSiCorresponde();
  verificarAreasPreceptorPendientesAlIngresar();
}

function cambiarCurso(nuevoCurso) {
  if (esRolFamiliaActual()) return;
  if (nuevoCurso === "__BUSCAR_OTRO__") {
    const sel = document.getElementById("cursoSelect");
    if (sel && estado.cursoActual) sel.value = estado.cursoActual;
    abrirModalSelectorCurso(false, true);
    return;
  }
  if (nuevoCurso) {
    localStorage.setItem("eest2_ultimo_curso", nuevoCurso);
    cargarDatosDesdeSheet(nuevoCurso, false);
  }
}

function recargarCursoActual() {
  cargarDatosDesdeSheet(estado.cursoActual, false);
}

function configurarUrlManual() {
  if (esRolFamiliaActual()) return;
  const nueva = prompt("URL del WebApp (/exec):", scriptUrl);
  if (nueva && nueva.trim()) {
    scriptUrl = nueva.trim();
    localStorage.setItem("eest2_script_url", scriptUrl);
    cargarDatosDesdeSheet("", false);
  }
}

function irAInicioDesdeLogo() {
  if (esRolFamiliaActual()) return;
  mostrarVista("inicio");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function aplicarTemaVisual(tema, silencioso = false) {
  const t = tema === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", t);
  localStorage.setItem("eest2_theme", t);

  const bLight = document.getElementById("btnTemaClaroCfg");
  const bDark = document.getElementById("btnTemaOscuroCfg");
  if (bLight) bLight.classList.toggle("active", t === "light");
  if (bDark) bDark.classList.toggle("active", t === "dark");

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", t === "dark" ? "#0f172a" : "#1e3a8a");

  if (!silencioso) {
    mostrarToast(t === "dark" ? "🌙 Tema Oscuro activado" : "☀️ Tema Claro activado");
  }
}

function abrirModalConfiguracionPersonal() {
  const modal = document.getElementById("modalConfiguracionPersonal");
  if (!modal) return;
  const esFam = esRolFamiliaActual();

  const inpNom = document.getElementById("cfgPersNombreVisible");
  if (inpNom) inpNom.value = estado.usuarioActual?.nombre || "";

  const temaAct = localStorage.getItem("eest2_theme") || "light";
  aplicarTemaVisual(temaAct, true);

  const boxStaff = document.getElementById("cfgPersSoloStaff");
  if (boxStaff) boxStaff.style.display = esFam ? "none" : "block";

  const btnCargos = document.getElementById("btnCfgIrAMisCargos");
  if (btnCargos) btnCargos.style.display = esFam ? "none" : "inline-flex";

  const selVista = document.getElementById("cfgPersVistaInicial");
  if (selVista) {
    const vGuard = localStorage.getItem("eest2_vista_inicial") || "inicio";
    selVista.value = [...selVista.options].some(o => o.value === vGuard) ? vGuard : "inicio";
  }

  const selWA = document.getElementById("cfgPersAppWA");
  if (selWA) selWA.value = preferenciaAppWA || "W4B";

  const chkGuia = document.getElementById("cfgPersMostrarGuiaInicio");
  if (chkGuia && typeof obtenerClaveGuiaUsuarioActual === "function") {
    const k = obtenerClaveGuiaUsuarioActual();
    chkGuia.checked = k ? (localStorage.getItem(k) !== "1") : true;
  }

  modal.classList.add("open");
}

function cerrarModalConfiguracionPersonal() {
  const modal = document.getElementById("modalConfiguracionPersonal");
  if (modal) modal.classList.remove("open");
}

async function guardarNombreDesdeConfigPersonal() {
  const inp = document.getElementById("cfgPersNombreVisible");
  const limpio = (inp?.value || "").trim();
  if (limpio.length < 2) return mostrarToast("⚠️ El nombre debe tener al menos 2 caracteres.");
  await ejecutarCambioNombreVisibleUI(limpio);
}

function guardarPreferenciaVistaInicial(nuevaVista) {
  localStorage.setItem("eest2_vista_inicial", nuevaVista || "inicio");
  mostrarToast("✅ Pantalla inicial actualizada");
}

function guardarPreferenciaGuiaInicioCfg(mostrar) {
  if (typeof obtenerClaveGuiaUsuarioActual !== "function") return;
  const k = obtenerClaveGuiaUsuarioActual();
  if (!k) return;
  if (mostrar) localStorage.removeItem(k);
  else localStorage.setItem(k, "1");
  mostrarToast(mostrar ? "✅ Se mostrará la guía al iniciar sesión" : "✅ Guía automática desactivada");
}


function limpiarTelefonoParaLlamar(telRaw) {
  const s = String(telRaw || "").trim();
  if (!s) return "";
  const tieneMas = s.startsWith("+");
  const digitos = s.replace(/\D+/g, "");
  if (!digitos) return "";
  return tieneMas ? ("+" + digitos) : digitos;
}

function abrirChatWhatsAppDirecto(telRaw) {
  const telLimpio = String(telRaw || "").replace(/\D+/g, "");
  if (!telLimpio) {
    mostrarToast("⚠️ No hay un número de teléfono válido cargado.");
    return;
  }
  const ua = navigator.userAgent || "";
  const esAndroid = /Android/i.test(ua);
  const esIOS = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const paqueteAndroid = (preferenciaAppWA === "PERSONAL") ? "com.whatsapp" : "com.whatsapp.w4b";
  const numFull = telLimpio.startsWith("54") ? telLimpio : "549" + telLimpio;
  const urlWeb = `https://wa.me/${numFull}`;
  if (esAndroid) {
    window.location.href = `intent://send?phone=${numFull}#Intent;scheme=whatsapp;package=${paqueteAndroid};S.browser_fallback_url=${encodeURIComponent(urlWeb)};end`;
  } else if (esIOS) {
    window.location.href = urlWeb;
  } else {
    window.open(urlWeb, "_blank");
  }
}

function construirMiniAccionesTelefonoHTML(telRaw, etiqueta = "") {
  const telLlamar = limpiarTelefonoParaLlamar(telRaw);
  if (!telLlamar) return "";
  const telEsc = escHtml(telLlamar).replace(/'/g, "\\'");
  const lbl = etiqueta ? ` (${etiqueta})` : "";
  return `<span class="quick-tel-actions">
    <a href="tel:${escHtml(telLlamar)}" class="btn-quick-icon btn-quick-call" title="Llamar a ${escHtml(telRaw)}${escHtml(lbl)}">📞</a>
    <button type="button" class="btn-quick-icon btn-quick-wa" title="Abrir WhatsApp con ${escHtml(telRaw)}${escHtml(lbl)}" onclick="abrirChatWhatsAppDirecto('${telEsc}')">💬</button>
  </span>`;
}

function construirBotonesContactoRapidoHTML(tel1, tel2) {
  const t1 = limpiarTelefonoParaLlamar(tel1);
  const t2 = limpiarTelefonoParaLlamar(tel2);
  if (!t1 && !t2) return "";

  const bloques = [];
  if (t1) {
    const t1Esc = escHtml(t1).replace(/'/g, "\\'");
    bloques.push(`
      <div class="qc-item">
        <span class="qc-label">Tutor 1: <strong>${escHtml(tel1)}</strong></span>
        <div class="qc-btns">
          <a href="tel:${escHtml(t1)}" class="btn-quick-call" title="Llamar a Tutor 1">📞 Llamar</a>
          <button type="button" class="btn-quick-wa" title="Enviar WhatsApp a Tutor 1" onclick="abrirChatWhatsAppDirecto('${t1Esc}')">💬 WhatsApp</button>
        </div>
      </div>
    `);
  }
  if (t2) {
    const t2Esc = escHtml(t2).replace(/'/g, "\\'");
    bloques.push(`
      <div class="qc-item">
        <span class="qc-label">Tutor 2: <strong>${escHtml(tel2)}</strong></span>
        <div class="qc-btns">
          <a href="tel:${escHtml(t2)}" class="btn-quick-call" title="Llamar a Tutor 2">📞 Llamar</a>
          <button type="button" class="btn-quick-wa" title="Enviar WhatsApp a Tutor 2" onclick="abrirChatWhatsAppDirecto('${t2Esc}')">💬 WhatsApp</button>
        </div>
      </div>
    `);
  }
  return `<div class="quick-contact-bar">${bloques.join("")}</div>`;
}


let _cacheEscudoCanvasPromise = null;
let _escudoCanvasSyncImg = null;

function obtenerEscudoCanvasSync() {
  if (_escudoCanvasSyncImg && _escudoCanvasSyncImg.complete && (_escudoCanvasSyncImg.naturalWidth || _escudoCanvasSyncImg.width)) {
    return _escudoCanvasSyncImg;
  }
  const domImg = document.querySelector(".school-logo-eest2");
  if (domImg && domImg.complete && domImg.naturalWidth > 0) {
    _escudoCanvasSyncImg = domImg;
    return domImg;
  }
  return null;
}

function cargarImagenEscudoEEST2Canvas() {
  const listo = obtenerEscudoCanvasSync();
  if (listo) return Promise.resolve(listo);
  if (_cacheEscudoCanvasPromise) return _cacheEscudoCanvasPromise;
  _cacheEscudoCanvasPromise = new Promise((resolve) => {
    const cargar = (src, esFallback) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      let resuelto = false;
      const fin = (val) => {
        if (resuelto) return;
        resuelto = true;
        if (val) _escudoCanvasSyncImg = val;
        resolve(val);
      };
      const t = setTimeout(() => {
        if (!esFallback) cargar(ESCUDO_EEST2_SVG, true);
        else fin(null);
      }, 2500);
      img.onload = () => {
        clearTimeout(t);
        fin(img);
      };
      img.onerror = () => {
        clearTimeout(t);
        if (!esFallback) cargar(ESCUDO_EEST2_SVG, true);
        else fin(null);
      };
      img.src = src;
    };
    cargar("logo.png", false);
  });
  return _cacheEscudoCanvasPromise;
}

function dibujarEscudoHeaderCanvas(ctx, x, y, size, img, conFondoBlanco = true) {
  if (!img) return;
  ctx.save();
  if (conFondoBlanco) {
    ctx.fillStyle = "#ffffff";
    const r = 6;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + size - r, y);
    ctx.quadraticCurveTo(x + size, y, x + size, y + r);
    ctx.lineTo(x + size, y + size - r);
    ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);
    ctx.lineTo(x + r, y + size);
    ctx.quadraticCurveTo(x, y + size, x, y + size - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
  }
  const pad = conFondoBlanco ? 3 : 0;
  const maxD = size - pad * 2;
  const ratio = (img.naturalWidth || img.width || 1) / (img.naturalHeight || img.height || 1);
  let dw = maxD, dh = maxD;
  if (ratio > 1) dh = maxD / ratio;
  else dw = maxD * ratio;
  const dx = x + (size - dw) / 2;
  const dy = y + (size - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

function dibujarMarcaAguaEscudoCanvas(ctx, W, H, img, topOffset = 68, alpha = 0.055) {
  if (!img) return;
  const areaH = Math.max(80, H - topOffset - 24);
  const maxDim = Math.min((W - 80) * 0.36, areaH * 0.72, 230);
  if (maxDim < 40) return;
  const ratio = (img.naturalWidth || img.width || 1) / (img.naturalHeight || img.height || 1);
  let dw = maxDim, dh = maxDim;
  if (ratio > 1) dh = maxDim / ratio;
  else dw = maxDim * ratio;
  const dx = (W - dw) / 2;
  const dy = topOffset + (areaH - dh) / 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}


const APP_VERSION = "v56";

function actualizarEtiquetasVersionApp() {
  document.querySelectorAll("[data-app-version]").forEach((el) => {
    el.textContent = APP_VERSION;
  });
}

async function forzarActualizacionPWA() {
  const btn = document.getElementById("btnForzarActPWA");
  try {
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Actualizando..."; }
    mostrarToast("⏳ Limpiando caché y buscando última versión...", 3500);
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch (e) {
    console.warn("Error al limpiar caché PWA:", e);
  }
  const url = new URL(window.location.href);
  url.searchParams.set("v", String(Date.now()));
  window.location.replace(url.toString());
}


function aplicarColumnaNombreFijaEnTabla(tabla) {
  if (!tabla || tabla.dataset.stickyApplied === "1") return;
  const firstHeadRow = tabla.querySelector("thead tr:first-child");
  if (!firstHeadRow) return;

  const ths = Array.from(firstHeadRow.children).filter(el => el.tagName === "TH" || el.tagName === "TD");
  if (ths.length < 3) return;

  let colIdx = -1;
  let pos = 0;
  let targetTh = null;

  const esColumnaNombre = (txt) => {
    const t = String(txt || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .trim();
    return (
      t.indexOf("ESTUDIANTE") !== -1 ||
      t.indexOf("ALUMNO") !== -1 ||
      t.indexOf("APELLIDO") !== -1 ||
      t === "NOMBRE" ||
      t.indexOf("NOMBRE Y") !== -1 ||
      t.indexOf("DOCENTE") !== -1 ||
      t.indexOf("PERSONAL") !== -1
    );
  };

  for (const th of ths) {
    const span = Number(th.colSpan) || 1;
    if (esColumnaNombre(th.textContent)) {
      colIdx = pos;
      targetTh = th;
      break;
    }
    pos += span;
  }

  if (colIdx === -1 || !targetTh) return;

  tabla.classList.add("has-sticky-col");
  targetTh.classList.add("sticky-col-name");

  const marcarFilas = (rows) => {
    rows.forEach(tr => {
      let cPos = 0;
      const cells = Array.from(tr.children).filter(el => el.tagName === "TD" || el.tagName === "TH");
      for (const cell of cells) {
        const span = Number(cell.colSpan) || 1;
        if (cPos <= colIdx && colIdx < cPos + span) {
          cell.classList.add("sticky-col-name");
          break;
        }
        cPos += span;
      }
    });
  };

  marcarFilas(Array.from(tabla.querySelectorAll("tbody > tr")));
  marcarFilas(Array.from(tabla.querySelectorAll("tfoot > tr")));
  tabla.dataset.stickyApplied = "1";
}

function aplicarColumnasFijasEnTodasLasTablas() {
  document.querySelectorAll(".table-wrap table.app-table").forEach(aplicarColumnaNombreFijaEnTabla);
}

(function iniciarObservadorTablasSticky() {
  let timerSticky = null;
  const programar = () => {
    clearTimeout(timerSticky);
    timerSticky = setTimeout(aplicarColumnasFijasEnTodasLasTablas, 60);
  };
  window.addEventListener("DOMContentLoaded", () => {
    aplicarColumnasFijasEnTodasLasTablas();
    if (typeof MutationObserver !== "undefined" && document.body) {
      const obs = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.addedNodes && m.addedNodes.length > 0) {
            programar();
            break;
          }
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  });
})();
