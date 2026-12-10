// ============================================================================
// CALIFICACIONES.JS — Notas, Taller CB, Planilla General, Intensificación y Cola
// ============================================================================

function obtenerMapaTiposMateriasLocal() {
  try {
    return JSON.parse(localStorage.getItem("eest2_tipos_materias") || "{}");
  } catch (e) {
    return {};
  }
}

function esMateriaDeTaller(mat) {
  if (!mat) return false;
  const clave = `${estado.cursoActual || "curso"}_${mat.indice}`;
  const mapaManual = obtenerMapaTiposMateriasLocal();
  if (mapaManual[clave]) {
    return mapaManual[clave] === "TALLER";
  }

  if (mat.esSubTallerCB || mat.esResumenTallerCB) return true;

  const nom = String(mat.nombre || "").toLowerCase();
  const bloquesSheet = (estado.horarioParte && estado.horarioParte.bloques) || [];
  const coincidenciaSheet = bloquesSheet.find(b =>
    b.materia && nom.indexOf(b.materia.toLowerCase()) !== -1
  );
  if (coincidenciaSheet) {
    return coincidenciaSheet.modalidad === "TALLER" || Boolean(coincidenciaSheet.esTaller);
  }

  const palabrasTaller = [
    "taller", "máquinas", "maquinas", "automatismo", "instalaciones",
    "energía", "energia", "diseño y proc", "procesamiento mec", "proc. mec",
    "procedimientos téc", "procedimientos tec", "proc. tec",
    "lenguajes tec", "leng. tec", "sistemas tec", "sist. tec",
    "prácticas prof", "practicas prof", "entorno"
  ];
  return palabrasTaller.some(p => nom.indexOf(p) !== -1);
}

const ORDEN_FORMACION_GENERAL_CS = [
  "LITERATURA",
  "INGLES",
  "EDUCACION FISICA",
  "SALUD Y ADOLESCENCIA",
  "POLITICA Y CIUDADANIA",
  "FILOSOFIA",
  "HISTORIA",
  "GEOGRAFIA",
  "ARTE"
];

const ORDEN_TALLER_CB_OFICIAL = [
  "PROCEDIMIENTOS TECNICOS",
  "LENGUAJES TECNOLOGICOS",
  "SISTEMAS TECNOLOGICOS"
];

function obtenerListaOrdenCalificadorActual() {
  const meta = typeof obtenerMetaCurso === "function" ? obtenerMetaCurso(estado.cursoActual) : null;
  let anio = (meta && meta.anio >= 1 && meta.anio <= 7) ? meta.anio : 0;
  if (!anio && typeof detectarAnioDesdeNombreCurso === "function") {
    anio = detectarAnioDesdeNombreCurso(estado.cursoActual) || 0;
  }
  let esp = (meta && meta.modalidad && meta.modalidad !== "SIN_CLASIFICAR") ? meta.modalidad : "";
  if (!esp) {
    if (anio >= 1 && anio <= 3) esp = "CICLO_BASICO";
    else if (typeof detectarEspecialidadCurso === "function") esp = detectarEspecialidadCurso(estado.cursoActual, estado.materias);
  }

  let listaCat = [];
  if (esp && anio && typeof obtenerMateriasCatalogo === "function") {
    listaCat = obtenerMateriasCatalogo(esp, anio) || [];
  }

  const normFG = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9 ]/gi, "").replace(/\s+/g, " ").trim().toUpperCase();

  if (anio >= 4 && listaCat.length > 0) {
    const fg = [];
    const resto = [];
    listaCat.forEach(item => {
      const k = normFG(item.nombre);
      const idxFG = ORDEN_FORMACION_GENERAL_CS.indexOf(k);
      if (idxFG !== -1) fg.push({ item, idxFG });
      else resto.push(item);
    });
    fg.sort((x, y) => x.idxFG - y.idxFG);
    return [...fg.map(x => x.item.nombre), ...resto.map(x => x.nombre)];
  }

  if (anio >= 1 && anio <= 3 && listaCat.length > 0) {
    return listaCat.map(x => x.nombre);
  }

  return [...ORDEN_FORMACION_GENERAL_CS, ...ORDEN_TALLER_CB_OFICIAL];
}

function obtenerPosicionCalificadorMateria(mat, listaOficial) {
  if (!mat || !Array.isArray(listaOficial) || listaOficial.length === 0) return 9999;
  const kMat = claveMateriaNormalizada(quitarPrefijoGenericoMateria(mat.nombre));
  if (!kMat) return 9999;

  // 1. Coincidencia exacta normalizada (evita falsos cruces como "Física" vs "Educación Física")
  for (let i = 0; i < listaOficial.length; i++) {
    const kOf = claveMateriaNormalizada(quitarPrefijoGenericoMateria(listaOficial[i]));
    if (kOf && kOf === kMat) return i;
  }

  // 2. Coincidencia flexible (para abreviaturas como "Resis. y Ens. de los Mat.", "Dis. y Proc. Mecánico", "Inst. y Aplic. de la Energía")
  for (let i = 0; i < listaOficial.length; i++) {
    const kOf = claveMateriaNormalizada(quitarPrefijoGenericoMateria(listaOficial[i]));
    if (!kOf) continue;
    if ((kMat === "FISICA" && kOf.includes("EDUCACION")) || (kOf === "FISICA" && kMat.includes("EDUCACION"))) continue;
    if (materiasCoincidenNombre(mat.nombre, listaOficial[i])) return i;
  }

  return 9999;
}

function obtenerMateriasOrdenadasVisualmente() {
  const lista = [...(estado.materias || [])];
  const listaOficial = obtenerListaOrdenCalificadorActual();
  return lista.sort((a, b) => {
    const peso = (m) => {
      if (m.esResumenTallerCB) return 2;
      return esMateriaDeTaller(m) ? 1 : 0;
    };
    const pa = peso(a);
    const pb = peso(b);
    if (pa !== pb) return pa - pb;

    const posA = obtenerPosicionCalificadorMateria(a, listaOficial);
    const posB = obtenerPosicionCalificadorMateria(b, listaOficial);
    if (posA !== posB) return posA - posB;

    return a.indice - b.indice;
  });
}

function poblarSelectorMateriasOrdenado(valorPrevio) {
  const selMat = document.getElementById("materiaSelect");
  if (!selMat) return;
  selMat.innerHTML = "";

  let ordenadas = obtenerMateriasOrdenadasVisualmente();
  if (typeof esModoDocenteEnCursoActual === "function" && esModoDocenteEnCursoActual()) {
    ordenadas = ordenadas.filter(m => typeof puedeEditarNotasMateriaActual === "function" && puedeEditarNotasMateriaActual(m));
  }
  const teo = ordenadas.filter(m => !esMateriaDeTaller(m));
  const tal = ordenadas.filter(m => esMateriaDeTaller(m));

  if (teo.length > 0) {
    const grpTeo = document.createElement("optgroup");
    grpTeo.label = "📘 MATERIAS DE TEORÍA";
    teo.forEach(m => {
      const opt = document.createElement("option");
      opt.value = m.indice;
      opt.textContent = `📘 ${m.nombre}`;
      grpTeo.appendChild(opt);
    });
    selMat.appendChild(grpTeo);
  }

  if (tal.length > 0) {
    const grpTal = document.createElement("optgroup");
    grpTal.label = `${obtenerIconoTallerCurso()} MATERIAS DE TALLER`;
    tal.forEach(m => {
      const opt = document.createElement("option");
      opt.value = m.indice;
      opt.textContent = `${obtenerIconoTallerCurso()} ${m.nombre}`;
      grpTal.appendChild(opt);
    });
    selMat.appendChild(grpTal);
  }

  if (valorPrevio !== undefined && [...selMat.options].some(o => o.value === String(valorPrevio))) {
    selMat.value = valorPrevio;
  }
}

function alternarTipoMateriaTallerTeoria(indiceMat) {
  if (typeof esRolFamiliaActual === "function" && esRolFamiliaActual()) return;
  const mat = (estado.materias || []).find(m => m.indice === Number(indiceMat));
  if (!mat) return;
  const clave = `${estado.cursoActual || "curso"}_${mat.indice}`;
  const mapaManual = obtenerMapaTiposMateriasLocal();
  const actualEsTaller = esMateriaDeTaller(mat);
  mapaManual[clave] = actualEsTaller ? "TEORIA" : "TALLER";
  localStorage.setItem("eest2_tipos_materias", JSON.stringify(mapaManual));

  const matSelPrevia = document.getElementById("materiaSelect")?.value;
  poblarSelectorMateriasOrdenado(matSelPrevia);
  renderVistaMateria();
  renderVistaAlumno();
  renderTablaCompleta();
  mostrarToast(`🔄 "${mat.nombre}" pasada a ${mapaManual[clave] === "TALLER" ? obtenerIconoTallerCurso() + " Taller" : "📘 Teoría"}`);
}

function parsearNotaNumerica(val) {
  if (val === undefined || val === null) return NaN;
  const str = String(val).trim().replace(",", ".");
  const up = str.toUpperCase();
  if (!str || up === "AUS" || up === "CI") return NaN;
  const n = parseFloat(str);
  return (!isNaN(n) && n >= 1 && n <= 10) ? n : NaN;
}

function obtenerColumnaHojaSubCampo(mat, sc) {
  if (!mat || !sc) return -1;
  const ancho = mat.anchoCols || 6;
  if (ancho >= 8) return mat.columnaInicio + sc.offset;
  if (sc.key === "final") return mat.columnaInicio + 5;
  if (sc.key === "intDic" || sc.key === "intFeb") return -1;
  return mat.columnaInicio + sc.offset;
}

function debeIntensificarMateria(objNotas) {
  if (!objNotas) return false;
  const c1 = parsearNotaNumerica(objNotas.cal1);
  const c2 = parsearNotaNumerica(objNotas.cal2);
  const i1 = parsearNotaNumerica(objNotas.int1);
  const c1Up = String(objNotas.cal1 || "").trim().toUpperCase();
  const c2Up = String(objNotas.cal2 || "").trim().toUpperCase();

  const aprobo1C = (!isNaN(c1) && c1 >= 7) || (!isNaN(i1) && i1 >= 7);
  const aprobo2C = (!isNaN(c2) && c2 >= 7);
  if (aprobo1C && aprobo2C) return false;

  const desaprobo1C = !aprobo1C && ((!isNaN(c1) && c1 < 7) || c1Up === "AUS");
  const desaprobo2C = !aprobo2C && ((!isNaN(c2) && c2 < 7) || c2Up === "AUS");
  return desaprobo1C || desaprobo2C;
}

function debeIntensificarFebrero(objNotas) {
  if (!debeIntensificarMateria(objNotas)) return false;
  const nDic = parsearNotaNumerica(objNotas.intDic);
  if (!isNaN(nDic) && nDic >= 4) return false;
  return true;
}

function evaluarEstadoIntensificacionMateria(objNotas) {
  if (!objNotas) return { debeIntensificar: false, detalle: "" };
  const finNum = parsearNotaNumerica(objNotas.final);
  const nDic = parsearNotaNumerica(objNotas.intDic);
  const nFeb = parsearNotaNumerica(objNotas.intFeb);
  if ((!isNaN(finNum) && finNum >= 4) || (!isNaN(nDic) && nDic >= 4) || (!isNaN(nFeb) && nFeb >= 4)) {
    return { debeIntensificar: false, detalle: "" };
  }

  // Solo avisa intensificación cuando el 2° cuatrimestre ya está cerrado (cal2 cargada)
  const c2Raw = String(objNotas.cal2 || "").trim();
  if (!c2Raw || c2Raw === "-") {
    return { debeIntensificar: false, detalle: "" };
  }

  const c1 = parsearNotaNumerica(objNotas.cal1);
  const c2 = parsearNotaNumerica(objNotas.cal2);
  const i1 = parsearNotaNumerica(objNotas.int1);
  const c1Up = String(objNotas.cal1 || "").trim().toUpperCase();
  const c2Up = c2Raw.toUpperCase();

  const aprobo1C = (!isNaN(c1) && c1 >= 7) || (!isNaN(i1) && i1 >= 7);
  const aprobo2C = (!isNaN(c2) && c2 >= 7);
  if (aprobo1C && aprobo2C) {
    return { debeIntensificar: false, detalle: "" };
  }

  const desaprobo1C = !aprobo1C && ((!isNaN(c1) && c1 < 7) || c1Up === "AUS");
  const desaprobo2C = !aprobo2C && ((!isNaN(c2) && c2 < 7) || c2Up === "AUS");
  if (!desaprobo1C && !desaprobo2C) {
    return { debeIntensificar: false, detalle: "" };
  }

  let detalle = "";
  if (desaprobo1C && desaprobo2C) detalle = "1°C y 2°C";
  else if (desaprobo1C) detalle = "1°C";
  else detalle = "2°C";

  return { debeIntensificar: true, detalle: detalle };
}

function obtenerMateriasAIntensificarInforme(est, listaMaterias) {
  const resultado = [];
  const tieneSubTallerEnLista = (listaMaterias || []).some(m => m.esSubTallerCB);
  (listaMaterias || []).forEach(mat => {
    if (tieneSubTallerEnLista && mat.esResumenTallerCB) return;
    const notasMat = (est.notas && est.notas[mat.indice]) || {};
    const ev = evaluarEstadoIntensificacionMateria(notasMat);
    if (ev.debeIntensificar) {
      resultado.push({
        nombre: limpiarNombreMateria(mat.nombre),
        detalle: ev.detalle
      });
    }
  });
  return resultado;
}

function calcularCalificacionFinalMateria(objNotas) {
  if (!objNotas) return "";
  const c1 = parsearNotaNumerica(objNotas.cal1);
  const c2 = parsearNotaNumerica(objNotas.cal2);
  const i1 = parsearNotaNumerica(objNotas.int1);

  let notaEfectiva1C = NaN;
  if (!isNaN(i1) && i1 >= 7) {
    notaEfectiva1C = (!isNaN(c1) && c1 >= 7) ? Math.max(c1, i1) : i1;
  } else if (!isNaN(c1) && c1 >= 7) {
    notaEfectiva1C = c1;
  }

  if (!isNaN(notaEfectiva1C) && notaEfectiva1C >= 7 && !isNaN(c2) && c2 >= 7) {
    const prom = Math.round(((notaEfectiva1C + c2) / 2) * 2) / 2;
    return String(prom);
  }

  // En Diciembre se aprueba con 4 o más
  const nDic = parsearNotaNumerica(objNotas.intDic);
  if (!isNaN(nDic) && nDic >= 4) {
    return String(nDic);
  }

  // En Febrero se aprueba con 4 o más
  const rawFeb = String(objNotas.intFeb || "").trim().toUpperCase();
  const nFeb = parsearNotaNumerica(rawFeb);
  if (!isNaN(nFeb) && nFeb >= 4) {
    return String(nFeb);
  }

  // Si rindió/cerró Febrero sin aprobar (< 4, CI o AUS) -> pendiente de acreditación con 1
  if (rawFeb !== "" && rawFeb !== "-") {
    return "1";
  }

  return "";
}

function calcularResumenSubModulosTallerCB(valoresTresModulos, esValoracion, umbralAprobacion = 7) {
  const limpios = (valoresTresModulos || [])
    .map(v => String(v === undefined || v === null ? "" : v).trim().toUpperCase())
    .filter(Boolean);

  if (limpios.length === 0) return "";

  if (esValoracion) {
    if (limpios.includes("TED")) return "TED";
    if (limpios.includes("TEP")) return "TEP";
    if (limpios.length === 3 && limpios.every(v => v === "TEA")) return "TEA";
    return "";
  }

  const numeros = [];
  let tieneAus = false;
  let tieneCI = false;

  limpios.forEach(v => {
    if (v === "AUS") {
      tieneAus = true;
    } else if (v === "CI") {
      tieneCI = true;
    } else {
      const n = parsearNotaNumerica(v);
      if (!isNaN(n)) numeros.push(n);
    }
  });

  const desaprobadas = numeros.filter(n => n < umbralAprobacion);
  if (desaprobadas.length > 0) {
    return String(Math.max(...desaprobadas));
  }

  if (tieneCI) return "CI";
  if (tieneAus) return "AUS";

  if (numeros.length === 3 && numeros.every(n => n >= umbralAprobacion)) {
    const suma = numeros[0] + numeros[1] + numeros[2];
    return String(Math.round(suma / 3));
  }

  return "";
}

function calcularResumenIntensificacionTallerCB(listaNotasModulos, instancia) {
  const esFeb = instancia === "FEBRERO";
  const keyCampo = esFeb ? "intFeb" : "intDic";

  const pendientes = (listaNotasModulos || []).filter(nM => {
    const finReg = parsearNotaNumerica(calcularCalificacionFinalMateria({ ...nM, intDic: "", intFeb: "" }));
    const aproboReg = !isNaN(finReg) && finReg >= 7;
    if (aproboReg) return false;
    if (esFeb) {
      const nDic = parsearNotaNumerica(nM.intDic);
      if (!isNaN(nDic) && nDic >= 4) return false;
    }
    return true;
  });

  if (pendientes.length === 0) return "";

  const aprobadas = [];
  let huboDesaprobada = false;
  let algunaCargada = false;

  pendientes.forEach(nM => {
    const raw = String(nM[keyCampo] || "").trim().toUpperCase();
    if (!raw || raw === "-") return;
    algunaCargada = true;
    const num = parsearNotaNumerica(raw);
    if (!isNaN(num) && num >= 4) {
      aprobadas.push(num);
    } else {
      huboDesaprobada = true;
    }
  });

  if (!algunaCargada) return "";
  if (huboDesaprobada) return "CI";

  // Si todavía falta cargar alguno de los módulos pendientes, esperar sin marcar CI ni nota final prematura
  if (aprobadas.length < pendientes.length) return "";

  // Todos los módulos que debía intensificar en esta instancia fueron aprobados (>= 4):
  // - 1 módulo: queda la nota de esa última materia aprobada
  // - 2 módulos: queda la mayor nota
  // - 3 módulos: ponderación (promedio redondeado a número entero, sin decimales)
  if (pendientes.length === 1) {
    return String(aprobadas[0]);
  }
  if (pendientes.length === 2) {
    return String(Math.max(aprobadas[0], aprobadas[1]));
  }
  const suma = aprobadas.reduce((acc, v) => acc + v, 0);
  return String(Math.round(suma / aprobadas.length));
}

function recalcularNotasEstudianteLocal(est, matEditada, keyEditada) {
  if (!est || !est.notas || !matEditada) return;
  const notasMat = est.notas[matEditada.indice] || {};

  if (["cal1", "cal2", "int1", "intDic", "intFeb"].includes(keyEditada)) {
    notasMat.final = calcularCalificacionFinalMateria(notasMat);
  }

  if (matEditada.esSubTallerCB) {
    const modulosSub = (estado.materias || []).filter(m => m.esSubTallerCB).slice(0, 3);
    const matResumen = (estado.materias || []).find(m => m.esResumenTallerCB);

    if (modulosSub.length === 3 && matResumen) {
      if (!est.notas[matResumen.indice]) est.notas[matResumen.indice] = {};
      const notasResumen = est.notas[matResumen.indice];
      const listaNotasSub = modulosSub.map(m => (est.notas[m.indice] || {}));

      ["val1", "val2"].forEach(kVal => {
        const vals = listaNotasSub.map(nM => nM[kVal] || "");
        notasResumen[kVal] = calcularResumenSubModulosTallerCB(vals, true, 7);
      });

      ["cal1", "cal2"].forEach(kCal => {
        const cals = listaNotasSub.map(nM => nM[kCal] || "");
        notasResumen[kCal] = calcularResumenSubModulosTallerCB(cals, false, 7);
      });

      const tieneAlgunInt1 = listaNotasSub.some(nM => String(nM.int1 || "").trim() !== "");
      if (tieneAlgunInt1) {
        const calsInt1Efectivas = listaNotasSub.map(nM => {
          const vInt = String(nM.int1 || "").trim();
          if (vInt !== "") return vInt;
          const nCal1 = parsearNotaNumerica(nM.cal1);
          return (!isNaN(nCal1) && nCal1 >= 7) ? String(nM.cal1) : "";
        });
        notasResumen.int1 = calcularResumenSubModulosTallerCB(calsInt1Efectivas, false, 7);
      } else {
        notasResumen.int1 = "";
      }

      // Intensificación Diciembre y Febrero para Taller General CB
      // (1 módulo -> nota de ese módulo | 2 módulos -> mayor nota | 3 módulos -> entero redondeado | si falta aprobar -> CI)
      notasResumen.intDic = calcularResumenIntensificacionTallerCB(listaNotasSub, "DICIEMBRE");
      notasResumen.intFeb = calcularResumenIntensificacionTallerCB(listaNotasSub, "FEBRERO");
      notasResumen.final = calcularCalificacionFinalMateria(notasResumen);
    }
  }
}

function obtenerClaseColorNota(valor) {
  const v = String(valor === undefined || valor === null ? "" : valor).trim().toUpperCase();
  if (!v || v === "-") return "";

  if (v === "TEA") return "val-TEA";
  if (v === "TEP") return "val-TEP";
  if (v === "TED") return "val-TED";
  if (v === "CI") return "val-CI";
  if (v === "AUS") return "cal-rojo";

  const num = parseFloat(v.replace(",", "."));
  if (!isNaN(num)) {
    if (num >= 1 && num <= 3) return "cal-rojo";
    if (num >= 4 && num < 7) return "cal-verde";
    if (num >= 7 && num <= 10) return "cal-azul";
  }
  return "";
}

function limpiarNombreMateria(nombreRaw) {
  return String(nombreRaw || "").replace(/^Materia\s*\d+\s*:\s*/i, "").trim();
}

function construirBannerMigracionDicFebHTML() {
  const tiene6Cols = (estado.materias || []).some(m => (m.anchoCols || 6) < 8);
  if (!tiene6Cols) return "";
  if (typeof esRolFamiliaActual === "function" && esRolFamiliaActual()) return "";
  return `
    <div style="background:#eff6ff; border:1px solid #93c5fd; border-radius:8px; padding:10px 12px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
      <div style="font-size:12px; color:#1e3a8a; font-weight:700;">
        📌 Este curso todavía usa 6 columnas por materia. Actualizalo para habilitar <b>Intensificación Diciembre y Febrero</b> sin perder ninguna nota.
      </div>
      <button type="button" class="btn-main btn-print-blue" style="padding:7px 12px; font-size:12px;" onclick="migrarCursoAColumnasDicFeb()">
        🔄 Habilitar Diciembre y Febrero en este Curso
      </button>
    </div>
  `;
}

async function migrarCursoAColumnasDicFeb() {
  const cursoLimpio = (estado.cursoActual || "").replace(/_/g, " ");
  if (!confirm(`¿Agregar automáticamente las columnas de "Intensificación Dic." e "Intensificación Feb." en todas las materias de ${cursoLimpio}?

Todas las notas e inasistencias ya cargadas se conservan intactas.`)) {
    return;
  }
  try {
    mostrarToast("⏳ Actualizando columnas de Diciembre y Febrero...", 5000);
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "migrarColumnasDicFeb",
        curso: estado.cursoActual
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    mostrarToast("✅ Columnas de Diciembre y Febrero habilitadas en " + cursoLimpio, 4000);
  } catch (err) {
    mostrarToast("⚠️ Error al migrar: " + err.message, 4500);
  }
}

function crearSelectorNotaHTML(filaHoja, colHoja, valorActual, tipo, claveCampo = "", esResumenTaller = false, objNotasMateria = null, soloLecturaRol = false) {
  const v = String(valorActual || "").toUpperCase().trim().replace(",", ".");
  const clColor = obtenerClaseColorNota(v);
  const esCampoFinal = (claveCampo === "final");
  const esCampoInt1 = (claveCampo === "int1");
  const esCampoDic = (claveCampo === "intDic");
  const esCampoFeb = (claveCampo === "intFeb");
  const esFam = (typeof esRolFamiliaActual === "function" && esRolFamiliaActual()) || Boolean(soloLecturaRol);
  const sinColumnaMigrada = (Number(colHoja) === -1);

  let int1BloqueadoPorRegla = false;
  if (esCampoInt1 && objNotasMateria) {
    const valC1 = objNotasMateria.cal1;
    const notaNumC1 = parsearNotaNumerica(valC1);
    const valUpC1 = String(valC1 || "").toUpperCase().trim();
    if ((!isNaN(notaNumC1) && notaNumC1 >= 7) || valUpC1 === "TEA") {
      int1BloqueadoPorRegla = true;
    }
  }

  let dicBloqueadoPorRegla = false;
  if (esCampoDic) {
    dicBloqueadoPorRegla = !debeIntensificarMateria(objNotasMateria);
  }

  let febBloqueadoPorRegla = false;
  if (esCampoFeb) {
    febBloqueadoPorRegla = !debeIntensificarFebrero(objNotasMateria);
  }

  const estaBloqueado = esFam || esCampoFinal || esResumenTaller || sinColumnaMigrada || int1BloqueadoPorRegla || dicBloqueadoPorRegla || febBloqueadoPorRegla;

  let motivoBloqueo = "Se calcula automáticamente";
  if (esFam) motivoBloqueo = "Modo lectura para familias";
  else if (sinColumnaMigrada) motivoBloqueo = "Tocá 'Habilitar Diciembre y Febrero' arriba para activar esta columna";
  else if (esCampoInt1 && int1BloqueadoPorRegla) motivoBloqueo = "Solo disponible si el 1° Cuatrimestre es 6 o menos";
  else if (esCampoDic && dicBloqueadoPorRegla) motivoBloqueo = "Solo se habilita si el estudiante debe intensificar (1°C o 2°C menor a 7)";
  else if (esCampoFeb && febBloqueadoPorRegla) motivoBloqueo = "Solo se habilita si debe intensificar y no aprobó en Diciembre (4 o más)";

  const attrData = `data-nota-fila="${filaHoja}" data-nota-col="${colHoja}" data-nota-key="${claveCampo}" data-nota-resumen="${esResumenTaller ? "1" : "0"}" data-nota-ro="${esFam ? "1" : "0"}"`;
  const attrDisabled = estaBloqueado
    ? `disabled style="cursor:not-allowed; opacity:${(dicBloqueadoPorRegla || febBloqueadoPorRegla || sinColumnaMigrada) ? '0.45' : '0.9'};" title="${motivoBloqueo}"`
    : "";

  if (tipo === "val") {
    return `<select class="${clColor}" ${attrData} ${attrDisabled} onchange="guardarCeldaRemota(${filaHoja}, ${colHoja}, this)">
      <option value="" ${v === "" ? "selected" : ""}>-</option>
      <option value="TEA" ${v === "TEA" ? "selected" : ""}>TEA</option>
      <option value="TEP" ${v === "TEP" ? "selected" : ""}>TEP</option>
      <option value="TED" ${v === "TED" ? "selected" : ""}>TED</option>
    </select>`;
  }

  let opts = `<option value="" ${v === "" ? "selected" : ""}>-</option>`;

  if (esCampoFinal) {
    if (v !== "") {
      opts += `<option value="${v}" selected>${v}</option>`;
    }
    return `<select class="${clColor}" ${attrData} ${attrDisabled}>${opts}</select>`;
  }

  if (esCampoInt1 && !esResumenTaller) {
    const escalaInt1 = ["10", "9", "8", "7"];
    escalaInt1.forEach(n => {
      opts += `<option value="${n}" ${v === n ? "selected" : ""}>${n}</option>`;
    });
    if (v !== "" && !escalaInt1.includes(v)) {
      opts += `<option value="${v}" selected>${v}</option>`;
    }
    return `<select class="${clColor}" ${attrData} ${attrDisabled} onchange="guardarCeldaRemota(${filaHoja}, ${colHoja}, this)">${opts}</select>`;
  }

  if ((esCampoDic || esCampoFeb) && !esResumenTaller) {
    for (let n = 10; n >= 1; n--) {
      opts += `<option value="${n}" ${v === String(n) ? "selected" : ""}>${n}</option>`;
    }
    opts += `<option value="CI" ${v === "CI" ? "selected" : ""}>CI</option>`;
    opts += `<option value="AUS" ${v === "AUS" ? "selected" : ""}>AUS</option>`;
    return `<select class="${clColor}" ${attrData} ${attrDisabled} onchange="guardarCeldaRemota(${filaHoja}, ${colHoja}, this)">${opts}</select>`;
  }

  for (let n = 10; n >= 1; n--) {
    opts += `<option value="${n}" ${v === String(n) ? "selected" : ""}>${n}</option>`;
  }
  opts += `<option value="AUS" ${v === "AUS" ? "selected" : ""}>AUS</option>`;
  return `<select class="${clColor}" ${attrData} ${attrDisabled} onchange="guardarCeldaRemota(${filaHoja}, ${colHoja}, this)">${opts}</select>`;
}

function esNombreDocenteValido(profRaw) {
  const vacios = ["", "-", "—", "S/D", "SIN CARGAR", "SIN PROFESOR", "SIN DOCENTE", "VACANTE", "A CONFIRMAR"];
  const p = String(profRaw || "").trim().toUpperCase();
  return p.length > 0 && !vacios.includes(p);
}

function obtenerDocentesDeMateria(mat, grupoObjetivo = "") {
  if (!mat) return [];
  const bloques = (estado.horarioParte && estado.horarioParte.bloques) || [];
  const coincidentes = bloques.filter(
    b => b && b.materia && materiasCoincidenNombre(mat.nombre, b.materia) && esNombreDocenteValido(b.profesor)
  );
  if (coincidentes.length === 0) return [];

  const extraerUnicos = (lista) => {
    const vistos = new Set();
    const res = [];
    lista.forEach(b => {
      const nom = String(b.profesor || "").trim();
      const k = nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
      if (k && !vistos.has(k)) {
        vistos.add(k);
        res.push(nom);
      }
    });
    return res;
  };

  const grpNorm = grupoObjetivo ? normalizarLetraGrupo(grupoObjetivo) : "";
  if (grpNorm && grpNorm !== "ALL") {
    const delGrupo = coincidentes.filter(b => normalizarLetraGrupo(b.grupo) === grpNorm);
    if (delGrupo.length > 0) return extraerUnicos(delGrupo);
    const generales = coincidentes.filter(b => normalizarLetraGrupo(b.grupo) === "ALL");
    if (generales.length > 0) return extraerUnicos(generales);
    return [];
  }

  return extraerUnicos(coincidentes);
}

function abreviarSubModuloTallerCB(nombre) {
  const n = String(nombre || "").toLowerCase();
  if (n.includes("procedimientos t")) return "PT";
  if (n.includes("lenguajes tecnol") || n.includes("lenguaje tecnol")) return "LT";
  if (n.includes("sistemas tecnol")) return "ST";
  const limp = quitarPrefijoGenericoMateria(nombre);
  return limp.slice(0, 3).toUpperCase() || "MOD";
}

function obtenerSubModulosTallerCBOrdenados() {
  const ordenPref = { PT: 1, LT: 2, ST: 3 };
  return (estado.materias || [])
    .filter(m => m.esSubTallerCB)
    .slice(0, 3)
    .map(m => ({ mat: m, abrev: abreviarSubModuloTallerCB(m.nombre) }))
    .sort((a, b) => (ordenPref[a.abrev] || 9) - (ordenPref[b.abrev] || 9));
}

function construirDocentesResumenTallerCBHTML(grupoObjetivo, esInline = false) {
  const mods = obtenerSubModulosTallerCBOrdenados();
  if (mods.length === 0) {
    return esInline ? "" : `<span class="taller-grupo-docente taller-doc-empty">👩‍🏫 Sin docente cargado en Horarios</span>`;
  }

  let hayAlguno = false;
  const items = mods.map(({ mat, abrev }) => {
    const docs = obtenerDocentesDeMateria(mat, grupoObjetivo);
    if (docs.length > 0) hayAlguno = true;
    return { abrev, nombreFull: limpiarNombreMateria(mat.nombre), txt: docs.length > 0 ? docs.join(" / ") : "S/D", vacio: docs.length === 0 };
  });

  if (!hayAlguno) {
    return esInline ? "" : `<span class="taller-grupo-docente taller-doc-empty">👩‍🏫 Sin docentes cargados en Horarios</span>`;
  }

  if (esInline) {
    return `<div class="taller-cb-docs-inline">${items.map(it =>
      `<span class="tcb-doc-mini ${it.vacio ? 'tcb-doc-sd' : ''}" title="${escHtml(it.nombreFull)}"><b>${it.abrev}:</b> ${escHtml(it.txt)}</span>`
    ).join("")}</div>`;
  }

  return `<div class="taller-cb-docs-wrap">${items.map(it =>
    `<span class="tcb-doc-chip ${it.vacio ? 'tcb-doc-sd' : ''}" title="${escHtml(it.nombreFull)}"><b>${it.abrev}:</b> ${escHtml(it.txt)}</span>`
  ).join("")}</div>`;
}

function construirDesgloseSubModulosTallerCBHTML(est) {
  const mods = obtenerSubModulosTallerCBOrdenados();
  if (!est || mods.length === 0) return "";

  const filasDatos = mods.map(({ mat, abrev }) => ({
    abrev,
    nombreFull: limpiarNombreMateria(mat.nombre),
    notas: (est.notas && est.notas[mat.indice]) || {}
  }));

  const tieneInt1 = filasDatos.some(f => String(f.notas.int1 || "").trim() !== "");
  const tieneDic = filasDatos.some(f => String(f.notas.intDic || "").trim() !== "");
  const tieneFeb = filasDatos.some(f => String(f.notas.intFeb || "").trim() !== "");

  const cols = [
    { key: "val1", lbl: "1°V" },
    { key: "cal1", lbl: "1°C" },
    { key: "val2", lbl: "2°V" },
    { key: "cal2", lbl: "2°C" }
  ];
  if (tieneInt1) cols.push({ key: "int1", lbl: "I1" });
  if (tieneDic) cols.push({ key: "intDic", lbl: "Dic" });
  if (tieneFeb) cols.push({ key: "intFeb", lbl: "Feb" });

  let head = `<tr><th class="tcb-col-mod">Mód.</th>${cols.map(c => `<th>${c.lbl}</th>`).join("")}</tr>`;
  let body = filasDatos.map(f => {
    const tds = cols.map(c => {
      const v = String(f.notas[c.key] || "").trim();
      const cl = obtenerClaseColorNota(v);
      return `<td class="${cl || 'tcb-empty'}">${v ? escHtml(v) : "-"}</td>`;
    }).join("");
    return `<tr><th class="tcb-col-mod" title="${escHtml(f.nombreFull)}">${f.abrev}</th>${tds}</tr>`;
  }).join("");

  return `
    <div class="taller-cb-desglose">
      <div class="tcb-desglose-lbl">Desglose por módulo (PT: Proc. Téc. · LT: Leng. Tec. · ST: Sist. Tec.)</div>
      <table class="tcb-mini-table">
        <thead>${head}</thead>
        <tbody>${body}</tbody>
      </table>
    </div>
  `;
}

function compararNombresGrupoAlfabeticamente(gA, gB) {
  const sinA = typeof esGrupoSinAsignar === "function" ? esGrupoSinAsignar(gA) : (gA === "SIN ASIGNAR");
  const sinB = typeof esGrupoSinAsignar === "function" ? esGrupoSinAsignar(gB) : (gB === "SIN ASIGNAR");
  if (sinA && !sinB) return 1;
  if (!sinA && sinB) return -1;
  return String(gA || "").localeCompare(String(gB || ""), "es", { numeric: true, sensitivity: "base" });
}

function renderVistaMateria() {
  const cont = document.getElementById("contenedorTarjetasMateria");
  if (!cont) return;
  const mostrarTachados = document.getElementById("chkMostrarTachadosMateria")?.checked;
  const idxMat = parseInt(document.getElementById("materiaSelect")?.value || "0", 10);
  const esModoDoc = typeof esModoDocenteEnCursoActual === "function" && esModoDocenteEnCursoActual();
  const puedeGestionarCurso = typeof esPreceptorEnCursoActual === "function" ? esPreceptorEnCursoActual() : true;
  const btnRecMat = document.getElementById("btnRecalcularNotasMateria");
  if (btnRecMat) {
    const permRec = puedeGestionarCurso || (typeof tieneRolActual === "function" && tieneRolActual("SECRETARIA"));
    btnRecMat.style.display = permRec ? "inline-flex" : "none";
  }

  const mat = (estado.materias || []).find(m => m.indice === idxMat);
  if (!mat) {
    cont.innerHTML = esModoDoc
      ? `<div style="padding:14px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; color:#1e3a8a; font-size:13px;">
          No tenés materias asignadas en este curso todavía. Tocá <b>🎯 Mis Cargos</b> arriba para elegir tus cursos y materias.
        </div>`
      : "<p>Sin materias.</p>";
    return;
  }

  const soloLecturaMat = typeof puedeEditarNotasMateriaActual === "function" ? !puedeEditarNotasMateriaActual(mat) : false;
  const esTal = esMateriaDeTaller(mat);
  const esResumenTaller = Boolean(mat.esResumenTallerCB);
  const docentesGenerales = !esTal ? obtenerDocentesDeMateria(mat) : [];
  const txtDocenteGeneral = docentesGenerales.length > 0
    ? escHtml(docentesGenerales.join(" / "))
    : `<span style="opacity:0.75; font-weight:600;">Sin docente cargado en Horarios</span>`;

  let html = (puedeGestionarCurso ? construirBannerMigracionDicFebHTML() : "") + `
    <div class="section-divider-banner ${esTal ? 'divider-taller' : 'divider-teoria'}" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
      <div style="display:flex; flex-direction:column; gap:3px;">
        <span>${esTal ? obtenerIconoTallerCurso() + ' Materia de Taller' : '📘 Materia de Teoría'}: ${escHtml(mat.nombre)}</span>
        ${!esTal ? `<span class="mat-docente-banner-sub">👩‍🏫 Docente: <strong>${txtDocenteGeneral}</strong></span>` : ''}
      </div>
      <span class="tag-tipo-mat ${esTal ? 'tag-tipo-taller' : 'tag-tipo-teoria'}"
        onclick="alternarTipoMateriaTallerTeoria(${mat.indice})">
        Cambiar a ${esTal ? '📘 Teoría' : obtenerIconoTallerCurso() + ' Taller'}
      </span>
    </div>
  `;

  const visibles = (estado.estudiantes || []).filter(est => mostrarTachados || !esEstudianteTachado(est));

  const renderTarjetaEstudianteMateria = (est) => {
    const tachado = esEstudianteTachado(est);
    const notasMat = (est.notas && est.notas[mat.indice]) || {};
    const grpMostrar = typeof normalizarGrupoLetra === "function" ? normalizarGrupoLetra(est.grupo) : (est.grupo || "SIN ASIGNAR");

    let card = `<div class="grade-card ${tachado ? 'card-tachada' : ''} ${esResumenTaller ? 'resumen-taller-card' : ''}">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
        <strong class="${tachado ? 'stu-name tachado-text' : ''}" style="font-size:13px;">
          ${est.orden}. ${escHtml(est.nombre)} ${esResumenTaller ? ' 🔧 (Promedio Ciclo Básico)' : ''}
        </strong>
        <div style="display:flex; gap:5px; align-items:center;">
          <span class="badge badge-grp">${escHtml(grpMostrar)}</span>
          ${puedeGestionarCurso ? `<button class="btn-outline" style="padding:3px 7px; font-size:10.5px;" title="Editar N° Orden / Nombre / Grupo" onclick="editarDatosEstudiante(${est.filaHoja})">✏️</button>
          ${tachado
            ? `<button class="btn-success-outline" style="padding:3px 7px; font-size:10.5px;" onclick="alternarEstadoTachado(${est.filaHoja})">✅</button>`
            : `<button class="btn-danger-outline" style="padding:3px 7px; font-size:10.5px;" onclick="alternarEstadoTachado(${est.filaHoja})">🚫</button>`
          }` : ""}
        </div>
      </div>
      <div class="grade-inputs-grid">`;

    SUB_CAMPOS.forEach(sc => {
      const colHoja = obtenerColumnaHojaSubCampo(mat, sc);
      const etiquetaCampo = (sc.key === "final") ? `${sc.label} (Auto)` : sc.label;
      card += `<div class="mini-field">
        <label>${etiquetaCampo}</label>
        <div>${crearSelectorNotaHTML(est.filaHoja, colHoja, notasMat[sc.key], sc.tipo, sc.key, esResumenTaller, notasMat, soloLecturaMat)}</div>
      </div>`;
    });
    card += `</div>${esResumenTaller ? construirDesgloseSubModulosTallerCBHTML(est) : ""}</div>`;
    return card;
  };

  if (visibles.length === 0) {
    html += `<p style="padding:12px; color:var(--muted); font-size:12.5px;">No hay estudiantes para mostrar.</p>`;
    cont.innerHTML = html;
    return;
  }

  if (esTal) {
    // Agrupar por grupo normalizado (contemplando estudiantes agregados al final de la lista)
    const mapaGrupos = new Map();
    visibles.forEach(est => {
      const grpKey = typeof normalizarGrupoLetra === "function"
        ? normalizarGrupoLetra(est.grupo)
        : (String(est.grupo || "").trim().toUpperCase() || "SIN ASIGNAR");
      if (!mapaGrupos.has(grpKey)) mapaGrupos.set(grpKey, []);
      mapaGrupos.get(grpKey).push(est);
    });

    // Orden alfabético por nombre de grupo (ej: GRUPO E -> GRUPO F, GRUPO H -> GRUPO I; SIN ASIGNAR al final)
    const clavesOrdenadas = Array.from(mapaGrupos.keys()).sort(compararNombresGrupoAlfabeticamente);

    clavesOrdenadas.forEach(grpKey => {
      const alumnosGrp = mapaGrupos.get(grpKey) || [];
      // Dentro de cada grupo respetar el N° de orden (el estudiante nuevo queda al final de su grupo)
      ordenarEstudiantesPorNumero(alumnosGrp);

      const esSinGrp = typeof esGrupoSinAsignar === "function" ? esGrupoSinAsignar(grpKey) : (grpKey === "SIN ASIGNAR");
      let docHTML = "";
      if (esSinGrp) {
        docHTML = `<span class="taller-grupo-docente taller-doc-warn">⚠️ Sin grupo asignado</span>`;
      } else if (esResumenTaller) {
        docHTML = construirDocentesResumenTallerCBHTML(grpKey, false);
      } else {
        const docentesGrp = obtenerDocentesDeMateria(mat, grpKey);
        docHTML = docentesGrp.length > 0
          ? `<span class="taller-grupo-docente">👩‍🏫 Docente: <strong>${escHtml(docentesGrp.join(" / "))}</strong></span>`
          : `<span class="taller-grupo-docente taller-doc-empty">👩‍🏫 Sin docente cargado en Horarios</span>`;
      }

      html += `
        <div class="taller-grupo-section ${esSinGrp ? 'taller-grupo-sin-asignar' : ''}">
          <div class="taller-grupo-header">
            <div class="taller-grupo-title">
              <span>${esSinGrp ? '⚠️' : obtenerIconoTallerCurso()} ${escHtml(grpKey)}</span>
              <span class="taller-grupo-count">${alumnosGrp.length} estudiante${alumnosGrp.length === 1 ? '' : 's'}</span>
            </div>
            ${docHTML}
          </div>
          <div class="taller-grupo-body">
            ${alumnosGrp.map(est => renderTarjetaEstudianteMateria(est)).join("")}
          </div>
        </div>
      `;
    });
  } else {
    visibles.forEach(est => {
      html += renderTarjetaEstudianteMateria(est);
    });
  }

  cont.innerHTML = html;
}

function renderTablaCompleta() {
  const cont = document.getElementById("contenedorTablaCompleta");
  if (!cont) return;
  const mostrarTachados = document.getElementById("chkMostrarTachadosPlanilla")?.checked;
  const puedeEditarCurso = !(typeof esRolFamiliaActual === "function" && esRolFamiliaActual()) && (
    (typeof esPreceptorEnCursoActual === "function" && esPreceptorEnCursoActual()) ||
    (typeof tieneRolActual === "function" && tieneRolActual("SECRETARIA"))
  );

  const mats = obtenerMateriasOrdenadasVisualmente();

  let html = (puedeEditarCurso ? construirBannerMigracionDicFebHTML() : "") + `<table class="app-table"><thead><tr>
    <th rowspan="2">Ord</th><th rowspan="2">Estudiante</th><th rowspan="2">Grp</th>${puedeEditarCurso ? '<th rowspan="2">Acción</th>' : ''}`;
  mats.forEach(m => {
    const esTal = esMateriaDeTaller(m);
    const esResTal = Boolean(m.esResumenTallerCB);
    const bgHeader = esResTal
      ? "background:#1e3a8a; color:#ffffff;"
      : (esTal ? "background:#e8f0fe; color:#0d47a1;" : "background:#f1f5f9; color:#1e293b;");
    html += `<th colspan="8" style="${bgHeader}">${esTal ? obtenerIconoTallerCurso() + ' ' : '📘 '}${m.nombre}</th>`;
  });
  html += `</tr><tr>`;
  mats.forEach(() => { html += `<th>1°V</th><th>1°C</th><th>2°V</th><th>2°C</th><th>Int1</th><th>Dic</th><th>Feb</th><th>Fin</th>`; });
  html += `</tr></thead><tbody>`;

  (estado.estudiantes || []).forEach(est => {
    const tachado = esEstudianteTachado(est);
    if (tachado && !mostrarTachados) return;

    html += `<tr class="${tachado ? 'fila-tachada' : ''}">
      <td ${puedeEditarCurso ? `style="cursor:pointer; font-weight:800; color:#1e3a8a; text-decoration:underline;" title="Tocá para cambiar el N° de Orden" onclick="editarDatosEstudiante(${est.filaHoja})"` : `style="font-weight:800;"`}>${est.orden}</td>
      <td class="td-left"><div>${est.nombre}</div>${(typeof formatearBadgeMovimientoEstudiante === "function" && formatearBadgeMovimientoEstudiante(est)) ? `<div style="margin-top:2px;">${formatearBadgeMovimientoEstudiante(est)}</div>` : ""}</td>
      <td>${est.grupo}</td>
      ${puedeEditarCurso ? `<td>
        <div style="display:flex; gap:3px; justify-content:center;">
          <button type="button" class="btn-outline" style="padding:2px 5px; font-size:10px;" title="Editar Orden / Nombre / Grupo" onclick="editarDatosEstudiante(${est.filaHoja})">✏️</button>
          <button type="button" class="${tachado ? 'btn-success-outline' : 'btn-danger-outline'}" style="padding:2px 5px; font-size:10px;" onclick="alternarEstadoTachado(${est.filaHoja})">${tachado ? '✅' : '🚫'}</button>
        </div>
      </td>` : ''}`;

    mats.forEach(m => {
      const nm = (est.notas && est.notas[m.indice]) || {};
      SUB_CAMPOS.forEach(sc => {
        const celda = obtenerCeldaRindexValorYClase(nm, sc.key);
        html += `<td class="${celda.cls}">${celda.txt}</td>`;
      });
    });
    html += `</tr>`;
  });
  html += `</tbody></table>`;
  cont.innerHTML = html;
}



const filtroIntensifCurso = {
  vista: "ESTUDIANTE", // ESTUDIANTE | MATERIA
  area: "TODAS",       // TODAS | TEORIA | TALLER
  materiaIdx: "TODAS",
  busqueda: ""
};

function cambiarSubTabPlanilla(tabKey) {
  const validas = ["general", "intensificacion"];
  const k = validas.includes(tabKey) ? tabKey : "general";
  window._planillaSubTabActual = k;
  validas.forEach(t => {
    const panel = document.getElementById(`planillaPanel-${t}`);
    const btn = document.getElementById(`planillaSubBtn-${t}`);
    if (panel) panel.classList.toggle("hidden", t !== k);
    if (btn) {
      btn.classList.toggle("active", t === k);
      btn.setAttribute("aria-selected", t === k ? "true" : "false");
    }
  });
  if (k === "intensificacion") renderResumenIntensificacionCurso();
}

function evaluarIntensificacionDetalladaMateria(objNotas) {
  if (!objNotas) return null;
  const finNum = parsearNotaNumerica(objNotas.final);
  const nDic = parsearNotaNumerica(objNotas.intDic);
  const nFeb = parsearNotaNumerica(objNotas.intFeb);
  if ((!isNaN(finNum) && finNum >= 4) || (!isNaN(nDic) && nDic >= 4) || (!isNaN(nFeb) && nFeb >= 4)) {
    return null;
  }

  const c1 = parsearNotaNumerica(objNotas.cal1);
  const c2 = parsearNotaNumerica(objNotas.cal2);
  const i1 = parsearNotaNumerica(objNotas.int1);
  const c1Up = String(objNotas.cal1 || "").trim().toUpperCase();
  const c2Raw = String(objNotas.cal2 || "").trim();
  const c2Up = c2Raw.toUpperCase();
  const dicUp = String(objNotas.intDic || "").trim().toUpperCase();

  const aprobo1C = (!isNaN(c1) && c1 >= 7) || (!isNaN(i1) && i1 >= 7);
  const aprobo2C = (!isNaN(c2) && c2 >= 7);
  if (aprobo1C && aprobo2C) return null;

  const desaprobo1C = !aprobo1C && ((!isNaN(c1) && c1 < 7) || c1Up === "AUS");
  const desaprobo2C = !aprobo2C && ((!isNaN(c2) && c2 < 7) || c2Up === "AUS");
  if (!desaprobo1C && !desaprobo2C) return null;

  const febUp = String(objNotas.intFeb || "").trim().toUpperCase();
  const tramo = (desaprobo1C && desaprobo2C) ? "1°C y 2°C" : (desaprobo1C ? "1°C" : "2°C");
  let instancia = "Dic. / Feb.";
  if (febUp && febUp !== "-") {
    instancia = "Pendiente (1)";
  } else if ((!isNaN(nDic) && nDic < 4) || dicUp === "CI" || dicUp === "AUS") {
    instancia = "Febrero";
  } else if (!c2Raw || c2Raw === "-") {
    instancia = "Int. 1°C";
  }

  const notasRef = [];
  if (c1Up && c1Up !== "-") notasRef.push(`1°C:${c1Up}`);
  if (c2Up && c2Up !== "-") notasRef.push(`2°C:${c2Up}`);
  if (dicUp && dicUp !== "-") notasRef.push(`Dic:${dicUp}`);
  if (febUp && febUp !== "-") notasRef.push(`Feb:${febUp}`);

  return {
    tramo,
    instancia,
    notasTxt: notasRef.join(" · ")
  };
}

function obtenerResumenIntensificacionCurso() {
  const matsAll = obtenerMateriasOrdenadasVisualmente();
  const tieneSubTaller = matsAll.some(m => m.esSubTallerCB);
  const matsEvaluar = matsAll.filter(m => !(tieneSubTaller && m.esResumenTallerCB));
  const activos = (estado.estudiantes || []).filter(e => !esEstudianteTachado(e));

  const estudiantesConIntensif = [];
  let totalSinIntensif = 0;
  let totalMateriasAcum = 0;

  activos.forEach(est => {
    const listaMats = [];
    matsEvaluar.forEach(mat => {
      const nm = (est.notas && est.notas[mat.indice]) || {};
      const det = evaluarIntensificacionDetalladaMateria(nm);
      if (det) {
        const esTal = esMateriaDeTaller(mat);
        const docs = typeof obtenerDocentesDeMateria === "function"
          ? obtenerDocentesDeMateria(mat, esTal ? est.grupo : "")
          : [];
        listaMats.push({
          indice: mat.indice,
          nombre: limpiarNombreMateria(mat.nombre),
          esTaller: esTal,
          tramo: det.tramo,
          instancia: det.instancia,
          notasTxt: det.notasTxt,
          docente: docs.join(" / ")
        });
      }
    });

    const previasAct = obtenerPendientesDeEstudiante(est).filter(p => p.estado !== "ACREDITADA");

    if (listaMats.length > 0) {
      totalMateriasAcum += listaMats.length;
      estudiantesConIntensif.push({
        est,
        materias: listaMats,
        previas: previasAct
      });
    } else {
      totalSinIntensif++;
    }
  });

  return {
    totalActivos: activos.length,
    totalSinIntensif,
    totalConIntensif: estudiantesConIntensif.length,
    totalMateriasAcum,
    matsEvaluar,
    estudiantesConIntensif
  };
}

function actualizarBadgePlanillaIntensificacion() {
  const badge = document.getElementById("badgePlanillaIntensif");
  if (!badge) return;
  const res = obtenerResumenIntensificacionCurso();
  if (res.totalConIntensif > 0) {
    badge.textContent = String(res.totalConIntensif);
    badge.className = "alu-tab-badge badge-warn-dot";
    badge.style.display = "inline-flex";
  } else {
    badge.textContent = "0";
    badge.style.display = "none";
  }
}

function cambiarFiltroIntensif(campo, valor) {
  filtroIntensifCurso[campo] = valor;
  renderResumenIntensificacionCurso();
}

function abrirLegajoDesdeIntensificacion(filaHoja) {
  const selAlu = document.getElementById("alumnoSelect");
  if (selAlu) selAlu.value = String(filaHoja);
  window._aluSubTabActual = "calificaciones";
  mostrarVista("alumno");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderResumenIntensificacionCurso() {
  const cont = document.getElementById("contenedorResumenIntensificacion");
  if (!cont) return;

  const res = obtenerResumenIntensificacionCurso();
  actualizarBadgePlanillaIntensificacion();

  const busqNorm = filtroIntensifCurso.busqueda
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

  // Filtrar estudiantes y sus materias según área / materia / búsqueda
  const filtrados = [];
  res.estudiantesConIntensif.forEach(item => {
    const nomNorm = `${item.est.orden} ${item.est.nombre} ${item.est.grupo || ""}`
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const coincideAlu = !busqNorm || nomNorm.indexOf(busqNorm) !== -1;

    const matsFilt = item.materias.filter(m => {
      if (filtroIntensifCurso.area === "TEORIA" && m.esTaller) return false;
      if (filtroIntensifCurso.area === "TALLER" && !m.esTaller) return false;
      if (filtroIntensifCurso.materiaIdx !== "TODAS" && String(m.indice) !== String(filtroIntensifCurso.materiaIdx)) return false;
      if (busqNorm && !coincideAlu) {
        const matNorm = `${m.nombre} ${m.docente || ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        if (matNorm.indexOf(busqNorm) === -1) return false;
      }
      return true;
    });

    if (matsFilt.length > 0) {
      filtrados.push({ est: item.est, materias: matsFilt, previas: item.previas });
    }
  });

  // Construir selector de materias (solo las que tienen al menos 1 estudiante intensificando)
  const conteoPorMat = new Map();
  res.estudiantesConIntensif.forEach(item => {
    item.materias.forEach(m => {
      conteoPorMat.set(m.indice, (conteoPorMat.get(m.indice) || 0) + 1);
    });
  });

  let optsMat = `<option value="TODAS">Todas las materias</option>`;
  res.matsEvaluar.forEach(m => {
    const cnt = conteoPorMat.get(m.indice) || 0;
    if (cnt === 0) return;
    const sel = String(filtroIntensifCurso.materiaIdx) === String(m.indice) ? "selected" : "";
    optsMat += `<option value="${m.indice}" ${sel}>${escHtml(limpiarNombreMateria(m.nombre))} (${cnt})</option>`;
  });

  let html = `
    <div class="intensif-kpi-grid">
      <div class="intensif-kpi kpi-neutral">
        <strong>${res.totalActivos}</strong>
        <small>Activos</small>
      </div>
      <div class="intensif-kpi kpi-ok">
        <strong>${res.totalSinIntensif}</strong>
        <small>Sin intensificar</small>
      </div>
      <div class="intensif-kpi kpi-warn">
        <strong>${res.totalConIntensif}</strong>
        <small>Intensifican</small>
      </div>
      <div class="intensif-kpi kpi-info">
        <strong>${res.totalMateriasAcum}</strong>
        <small>Materias en total</small>
      </div>
    </div>

    <div class="intensif-filters-bar">
      <input type="text" class="intensif-search-inp" placeholder="🔎 Buscar estudiante, materia o docente..." value="${escHtml(filtroIntensifCurso.busqueda)}" oninput="cambiarFiltroIntensif('busqueda', this.value)">
      <div class="intensif-filter-controls">
        <select onchange="cambiarFiltroIntensif('area', this.value)" title="Filtrar por área">
          <option value="TODAS" ${filtroIntensifCurso.area === "TODAS" ? "selected" : ""}>Todas las áreas</option>
          <option value="TEORIA" ${filtroIntensifCurso.area === "TEORIA" ? "selected" : ""}>📘 Solo Teoría</option>
          <option value="TALLER" ${filtroIntensifCurso.area === "TALLER" ? "selected" : ""}>${obtenerIconoTallerCurso()} Solo Taller</option>
        </select>
        <select onchange="cambiarFiltroIntensif('materiaIdx', this.value)" title="Filtrar por materia">
          ${optsMat}
        </select>
        <div class="intensif-view-toggle">
          <button type="button" class="intensif-vt-btn ${filtroIntensifCurso.vista === "ESTUDIANTE" ? "active" : ""}" onclick="cambiarFiltroIntensif('vista', 'ESTUDIANTE')">👤 Por Alumno</button>
          <button type="button" class="intensif-vt-btn ${filtroIntensifCurso.vista === "MATERIA" ? "active" : ""}" onclick="cambiarFiltroIntensif('vista', 'MATERIA')">📚 Por Materia</button>
        </div>
      </div>
    </div>
  `;

  if (res.totalConIntensif === 0) {
    html += `
      <div class="intensif-empty-ok">
        ✅ ¡Excelente! Ningún estudiante activo registra materias para intensificar con las calificaciones cargadas hasta el momento.
      </div>
    `;
    cont.innerHTML = html;
    return;
  }

  if (filtrados.length === 0) {
    html += `<p style="padding:14px; text-align:center; color:var(--muted); font-size:13px;">No hay estudiantes que coincidan con el filtro aplicado.</p>`;
    cont.innerHTML = html;
    return;
  }

  if (filtroIntensifCurso.vista === "ESTUDIANTE") {
    html += `<div class="intensif-cards-list">`;
    filtrados.forEach(({ est, materias, previas }) => {
      const grpMostrar = typeof normalizarGrupoLetra === "function" ? normalizarGrupoLetra(est.grupo) : (est.grupo || "-");
      const clCount = materias.length >= 3 ? "badge-danger" : "badge-warn";

      const chipsMats = materias.map(m => `
        <div class="intensif-mat-pill ${m.esTaller ? "imp-taller" : "imp-teoria"}">
          <div class="imp-top">
            <span class="imp-name">${m.esTaller ? obtenerIconoTallerCurso() : "📘"} ${escHtml(m.nombre)}</span>
            <span class="imp-tag ${(m.instancia === "Febrero" || m.instancia === "Pendiente (1)") ? "imp-tag-feb" : ""}">${escHtml(m.tramo)} · ${escHtml(m.instancia)}</span>
          </div>
          <div class="imp-sub">
            ${m.notasTxt ? `<span>${escHtml(m.notasTxt)}</span>` : ""}
            ${m.docente ? `<span>👩‍🏫 ${escHtml(m.docente)}</span>` : ""}
          </div>
        </div>
      `).join("");

      const previasHTML = previas.length > 0
        ? `<div class="intensif-previas-foot">📚 <strong>Pendientes de años anteriores (${previas.length}):</strong> ${previas.map(p => escHtml(p.materia)).join(", ")}</div>`
        : "";

      html += `
        <div class="intensif-stu-card">
          <div class="intensif-stu-hdr">
            <div class="intensif-stu-ident">
              <strong class="intensif-stu-name">${est.orden}. ${escHtml(est.nombre)}</strong>
              <span class="badge badge-grp">${escHtml(grpMostrar)}</span>
              <span class="badge ${clCount}">${materias.length} materia${materias.length === 1 ? "" : "s"}</span>
            </div>
            <button type="button" class="btn-outline intensif-legajo-btn" onclick="abrirLegajoDesdeIntensificacion(${est.filaHoja})">👤 Legajo</button>
          </div>
          <div class="intensif-mats-grid">
            ${chipsMats}
          </div>
          ${previasHTML}
        </div>
      `;
    });
    html += `</div>`;
  } else {
    // Vista agrupada POR MATERIA
    const porMateria = new Map();
    filtrados.forEach(({ est, materias }) => {
      materias.forEach(m => {
        if (!porMateria.has(m.indice)) {
          porMateria.set(m.indice, {
            indice: m.indice,
            nombre: m.nombre,
            esTaller: m.esTaller,
            estudiantes: []
          });
        }
        porMateria.get(m.indice).estudiantes.push({ est, matInfo: m });
      });
    });

    html += `<div class="intensif-cards-list">`;
    res.matsEvaluar.forEach(matObj => {
      const grp = porMateria.get(matObj.indice);
      if (!grp || grp.estudiantes.length === 0) return;

      const docsUnicos = [...new Set(grp.estudiantes.map(x => x.matInfo.docente).filter(Boolean))];
      const docTxt = docsUnicos.length > 0 ? docsUnicos.join(" / ") : "Sin docente cargado en Horarios";

      const filasAlu = grp.estudiantes.map(({ est, matInfo }) => {
        const grpMostrar = typeof normalizarGrupoLetra === "function" ? normalizarGrupoLetra(est.grupo) : (est.grupo || "-");
        return `
          <div class="intensif-mat-alu-row" onclick="abrirLegajoDesdeIntensificacion(${est.filaHoja})" title="Tocar para abrir legajo">
            <div class="imar-left">
              <strong>${est.orden}. ${escHtml(est.nombre)}</strong>
              <span class="badge badge-grp">${escHtml(grpMostrar)}</span>
            </div>
            <div class="imar-right">
              ${matInfo.notasTxt ? `<small class="imar-notas">${escHtml(matInfo.notasTxt)}</small>` : ""}
              <span class="imp-tag ${(matInfo.instancia === "Febrero" || matInfo.instancia === "Pendiente (1)") ? "imp-tag-feb" : ""}">${escHtml(matInfo.tramo)} · ${escHtml(matInfo.instancia)}</span>
            </div>
          </div>
        `;
      }).join("");

      html += `
        <div class="intensif-stu-card ${grp.esTaller ? "isc-taller" : ""}">
          <div class="intensif-stu-hdr">
            <div class="intensif-stu-ident" style="flex-direction:column; align-items:flex-start; gap:2px;">
              <strong class="intensif-stu-name">${grp.esTaller ? obtenerIconoTallerCurso() : "📘"} ${escHtml(grp.nombre)}</strong>
              <span class="mat-docente-inline">👩‍🏫 ${escHtml(docTxt)}</span>
            </div>
            <span class="badge badge-warn">${grp.estudiantes.length} estudiante${grp.estudiantes.length === 1 ? "" : "s"}</span>
          </div>
          <div class="intensif-mat-alu-list">
            ${filasAlu}
          </div>
        </div>
      `;
    });
    html += `</div>`;
  }

  cont.innerHTML = html;
}

function obtenerIntensificacionFiltradaParaExportar() {
  const res = obtenerResumenIntensificacionCurso();
  const busqNorm = filtroIntensifCurso.busqueda
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

  const filtrados = [];
  const gruposPresentes = new Set();

  res.estudiantesConIntensif.forEach(item => {
    const nomNorm = `${item.est.orden} ${item.est.nombre} ${item.est.grupo || ""}`
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const coincideAlu = !busqNorm || nomNorm.indexOf(busqNorm) !== -1;

    const matsFilt = item.materias.filter(m => {
      if (filtroIntensifCurso.area === "TEORIA" && m.esTaller) return false;
      if (filtroIntensifCurso.area === "TALLER" && !m.esTaller) return false;
      if (filtroIntensifCurso.materiaIdx !== "TODAS" && String(m.indice) !== String(filtroIntensifCurso.materiaIdx)) return false;
      if (busqNorm && !coincideAlu) {
        const matNorm = `${m.nombre} ${m.docente || ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        if (matNorm.indexOf(busqNorm) === -1) return false;
      }
      return true;
    });

    if (matsFilt.length > 0) {
      filtrados.push({ est: item.est, materias: matsFilt, previas: item.previas });
      if (item.est.grupo && (typeof esGrupoSinAsignar !== "function" || !esGrupoSinAsignar(item.est.grupo))) {
        gruposPresentes.add(typeof normalizarGrupoLetra === "function" ? normalizarGrupoLetra(item.est.grupo) : item.est.grupo.trim().toUpperCase());
      }
    }
  });

  const gruposOrdenados = Array.from(gruposPresentes).sort(compararNombresGrupoAlfabeticamente);
  const tieneTaller = filtrados.some(f => f.materias.some(m => m.esTaller));
  const areaLbl = filtroIntensifCurso.area === "TALLER"
    ? "Solo Taller"
    : (filtroIntensifCurso.area === "TEORIA" ? "Solo Teoría" : "Teoría y Taller");

  return {
    res,
    filtrados,
    gruposTallerTxt: (tieneTaller || filtroIntensifCurso.area === "TALLER") && gruposOrdenados.length > 0
      ? gruposOrdenados.join(" / ")
      : "",
    areaLbl
  };
}

function imprimirResumenIntensificacionCurso() {
  const root = document.getElementById("printPlanillaRoot");
  if (!root) return;

  const { res, filtrados, gruposTallerTxt, areaLbl } = obtenerIntensificacionFiltradaParaExportar();
  if (filtrados.length === 0) {
    mostrarToast("No hay estudiantes para intensificar con el filtro actual.");
    return;
  }

  const hoy = new Date();
  const fechaHoy = `${String(hoy.getDate()).padStart(2, "0")}/${String(hoy.getMonth() + 1).padStart(2, "0")}/${hoy.getFullYear()}`;
  const meta = obtenerMetadatosEncabezadoImpresion();
  const grupoLinea = gruposTallerTxt ? ` · Taller: ${gruposTallerTxt}` : (meta.grupoTaller ? ` · Grupos: ${meta.grupoTaller}` : "");

  let filas = "";
  filtrados.forEach(({ est, materias, previas }) => {
    const grpCorto = String(est.grupo || "-").replace(/^GRUPO\s+/i, "");
    const detMats = materias.map(m =>
      `<strong>${escHtml(m.nombre)}</strong> (${escHtml(m.tramo)} · ${escHtml(m.instancia)}${m.docente ? ` — ${escHtml(m.docente)}` : ""})`
    ).join("<br>");
    const detPrev = previas.length > 0
      ? `<div style="margin-top:3px; font-size:8.5px; color:#334155;"><em>Pendientes años ant.: ${previas.map(p => escHtml(p.materia)).join(", ")}</em></div>`
      : "";
    filas += `
      <tr>
        <td><strong>${est.orden}</strong></td>
        <td style="text-align:left; font-weight:700;">${escHtml(est.nombre)}</td>
        <td>${escHtml(grpCorto)}</td>
        <td><strong>${materias.length}</strong></td>
        <td style="text-align:left;">${detMats}${detPrev}</td>
      </tr>
    `;
  });

  root.innerHTML = `
    <div class="rindex-page">
      <div class="rindex-header">
        <div class="print-crest-hdr">
          <img src="logo.png" class="print-crest-sm" alt="" onerror="this.style.display='none'">
          <div>
            <div class="rindex-hdr-title">E.E.S.T. N° 2 "Pbro. Dr. Manuel de San Ginés" — San Fernando</div>
            <div class="rindex-hdr-sub">RESUMEN DE INTENSIFICACIÓN — ${escHtml(meta.curso)} · ${escHtml(meta.ciclo)}${escHtml(grupoLinea)}</div>
            <div class="rindex-hdr-meta">Área: ${escHtml(areaLbl)}</div>
          </div>
        </div>
        <div class="rindex-hdr-right">
          Fecha: ${fechaHoy}<br>
          Intensifican: ${filtrados.length} de ${res.totalActivos} activos
        </div>
      </div>
      <table class="rindex-print-table" style="font-size:10px;">
        <thead>
          <tr>
            <th style="width:32px;">Ord</th>
            <th style="width:180px; text-align:left;">Estudiante</th>
            <th style="width:40px;">Grp</th>
            <th style="width:40px;">Cant.</th>
            <th style="text-align:left;">Materias a Intensificar (Tramo · Instancia · Docente)</th>
          </tr>
        </thead>
        <tbody>${filas}</tbody>
      </table>
    </div>
  `;

  configurarPaginaImpresionA4("portrait", "8mm");
  document.body.classList.remove("print-mode-comunicado", "print-mode-acta", "print-mode-ayuda", "print-mode-registro");
  document.body.classList.add("print-mode-planilla");
  window.print();
  setTimeout(() => {
    document.body.classList.remove("print-mode-planilla");
  }, 700);
}

function generarImagenResumenIntensificacionBlobSync() {
  const { res, filtrados, gruposTallerTxt, areaLbl } = obtenerIntensificacionFiltradaParaExportar();
  if (filtrados.length === 0) throw new Error("No hay estudiantes para intensificar con el filtro actual.");

  const hoy = new Date();
  const fechaHoy = `${String(hoy.getDate()).padStart(2, "0")}/${String(hoy.getMonth() + 1).padStart(2, "0")}/${hoy.getFullYear()}`;
  const meta = obtenerMetadatosEncabezadoImpresion();
  const grupoLinea = gruposTallerTxt ? `  ·  Taller: ${gruposTallerTxt}` : (meta.grupoTaller ? `  ·  Grupos: ${meta.grupoTaller}` : "");

  const W = 940;
  const PAD = 18;
  const CW = W - PAD * 2;
  const SCALE = 1.6;

  const colW = { ord: 42, alu: 225, grp: 48, cant: 48, mats: CW - 42 - 225 - 48 - 48 };
  const tmp = document.createElement("canvas");
  const mctx = tmp.getContext("2d");

  const filasCalculadas = filtrados.map(({ est, materias, previas }) => {
    const grpCorto = String(est.grupo || "-").replace(/^GRUPO\s+/i, "");
    mctx.font = "bold 11.5px Arial, sans-serif";
    const nomLines = envolverTextoCanvas(mctx, est.nombre, colW.alu - 12);

    const matLines = [];
    mctx.font = "11px Arial, sans-serif";
    materias.forEach(m => {
      const txt = `• ${m.nombre} (${m.tramo} · ${m.instancia}${m.docente ? ` — ${m.docente}` : ""})`;
      const wrapped = envolverTextoCanvas(mctx, txt, colW.mats - 14);
      wrapped.forEach((ln, i) => matLines.push({ txt: ln, esFeb: (m.instancia === "Febrero" || m.instancia === "Pendiente (1)"), esPrev: false, first: i === 0 }));
    });
    if (previas.length > 0) {
      const pTxt = `Pendientes ant.: ${previas.map(p => p.materia).join(", ")}`;
      envolverTextoCanvas(mctx, pTxt, colW.mats - 14).forEach(ln => matLines.push({ txt: ln, esFeb: false, esPrev: true, first: false }));
    }

    const rowH = Math.max(26, Math.max(nomLines.length * 15, matLines.length * 16) + 10);
    return { est, grpCorto, cant: materias.length, nomLines, matLines, rowH };
  });

  const tablaH = 26 + filasCalculadas.reduce((acc, r) => acc + r.rowH, 0);
  const H = PAD + 56 + 10 + tablaH + 28 + PAD;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1.6;
  ctx.strokeRect(PAD - 8, PAD - 8, CW + 16, H - (PAD - 8) * 2);

  let y = PAD;
  const imgEscudo = typeof obtenerEscudoCanvasSync === "function" ? obtenerEscudoCanvasSync() : null;

  // Header azul institucional compacto
  ctx.fillStyle = "#1e3a8a";
  ctx.fillRect(PAD, y, CW, 54);
  if (typeof dibujarEscudoHeaderCanvas === "function") {
    dibujarEscudoHeaderCanvas(ctx, PAD + 8, y + 7, 40, imgEscudo, true);
  }
  const xTit = imgEscudo ? (PAD + 56) : (PAD + 12);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px Arial, sans-serif";
  ctx.fillText('E.E.S.T. N° 2 "PBRO. MANUEL DE SAN GINÉS" — SAN FERNANDO', xTit, y + 20);
  ctx.fillStyle = "#dbeafe";
  ctx.font = "bold 11.5px Arial, sans-serif";
  ctx.fillText(truncarTextoCanvas(ctx, `RESUMEN DE INTENSIFICACIÓN  ·  ${meta.curso}  ·  ${meta.ciclo}${grupoLinea}`, CW - 250), xTit, y + 40);

  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 11.5px Arial, sans-serif";
  ctx.fillText(`Fecha: ${fechaHoy}`, PAD + CW - 10, y + 20);
  ctx.fillStyle = "#fde68a";
  ctx.fillText(`Intensifican: ${filtrados.length} de ${res.totalActivos} activos`, PAD + CW - 10, y + 40);
  ctx.textAlign = "left";
  y += 64;

  // Encabezado tabla
  const headers = [
    { lbl: "ORD", w: colW.ord, align: "center" },
    { lbl: "ESTUDIANTE", w: colW.alu, align: "left" },
    { lbl: "GRP", w: colW.grp, align: "center" },
    { lbl: "CANT", w: colW.cant, align: "center" },
    { lbl: `MATERIAS A INTENSIFICAR (${areaLbl.toUpperCase()})`, w: colW.mats, align: "left" }
  ];
  let cx = PAD;
  headers.forEach(h => {
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(cx, y, h.w, 26);
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx, y, h.w, 26);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 10.5px Arial, sans-serif";
    if (h.align === "left") ctx.fillText(h.lbl, cx + 6, y + 17);
    else {
      ctx.textAlign = "center";
      ctx.fillText(h.lbl, cx + h.w / 2, y + 17);
      ctx.textAlign = "left";
    }
    cx += h.w;
  });
  y += 26;

  // Filas
  filasCalculadas.forEach((row, rIdx) => {
    const bgRow = rIdx % 2 === 1 ? "#f8fafc" : "#ffffff";
    cx = PAD;

    // Ord
    ctx.fillStyle = bgRow;
    ctx.fillRect(cx, y, colW.ord, row.rowH);
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 0.8;
    ctx.strokeRect(cx, y, colW.ord, row.rowH);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 11.5px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(row.est.orden), cx + colW.ord / 2, y + 17);
    ctx.textAlign = "left";
    cx += colW.ord;

    // Estudiante
    ctx.fillStyle = bgRow;
    ctx.fillRect(cx, y, colW.alu, row.rowH);
    ctx.strokeRect(cx, y, colW.alu, row.rowH);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 11.5px Arial, sans-serif";
    row.nomLines.forEach((ln, i) => ctx.fillText(ln, cx + 6, y + 16 + i * 15));
    cx += colW.alu;

    // Grupo
    ctx.fillStyle = bgRow;
    ctx.fillRect(cx, y, colW.grp, row.rowH);
    ctx.strokeRect(cx, y, colW.grp, row.rowH);
    ctx.fillStyle = "#1e40af";
    ctx.font = "bold 11px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(row.grpCorto, cx + colW.grp / 2, y + 17);
    ctx.textAlign = "left";
    cx += colW.grp;

    // Cantidad
    ctx.fillStyle = row.cant >= 3 ? "#fee2e2" : "#fef3c7";
    ctx.fillRect(cx, y, colW.cant, row.rowH);
    ctx.strokeRect(cx, y, colW.cant, row.rowH);
    ctx.fillStyle = row.cant >= 3 ? "#b91c1c" : "#92400e";
    ctx.font = "bold 12px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(row.cant), cx + colW.cant / 2, y + 17);
    ctx.textAlign = "left";
    cx += colW.cant;

    // Materias
    ctx.fillStyle = bgRow;
    ctx.fillRect(cx, y, colW.mats, row.rowH);
    ctx.strokeRect(cx, y, colW.mats, row.rowH);
    row.matLines.forEach((ml, i) => {
      ctx.fillStyle = ml.esPrev ? "#9a3412" : (ml.esFeb ? "#b91c1c" : "#0f172a");
      ctx.font = ml.esPrev ? "italic 10.5px Arial, sans-serif" : (ml.first ? "bold 11px Arial, sans-serif" : "11px Arial, sans-serif");
      ctx.fillText(ml.txt, cx + 7, y + 16 + i * 16);
    });

    y += row.rowH;
  });

  // Pie compacto
  ctx.fillStyle = "#475569";
  ctx.font = "bold 10.5px Arial, sans-serif";
  ctx.fillText(`E.E.S.T. N° 2 San Fernando  ·  ${meta.curso}  ·  ${meta.ciclo}`, PAD, y + 18);
  ctx.textAlign = "right";
  ctx.fillText(`Total materias a intensificar: ${filtrados.reduce((s, x) => s + x.materias.length, 0)}`, PAD + CW, y + 18);
  ctx.textAlign = "left";

  if (typeof dibujarMarcaAguaEscudoCanvas === "function") {
    dibujarMarcaAguaEscudoCanvas(ctx, W, H, imgEscudo, PAD + 64, 0.05);
  }

  return canvasABlobPNGSync(canvas);
}

async function enviarResumenIntensificacionImagen() {
  try {
    const blob = generarImagenResumenIntensificacionBlobSync();
    const meta = obtenerMetadatosEncabezadoImpresion();
    const cursoSlug = meta.curso.replace(/\s+/g, "_");
    const nombreArchivo = `Intensificacion_${cursoSlug}_${meta.cicloNum}.png`;
    await compartirODescargarImagenPNG(blob, nombreArchivo, `Intensificación — ${meta.curso}`, `Resumen de Intensificación — ${meta.curso} (${meta.ciclo})`);
  } catch (err) {
    mostrarToast("⚠️ " + err.message, 4000);
  }
}

function obtenerCeldaRindexValorYClase(nm, scKey) {
  const valRaw = String((nm && nm[scKey]) || "").trim();
  if (valRaw) {
    return { txt: valRaw, cls: obtenerClaseColorNota(valRaw) };
  }
  if (scKey === "final" && evaluarEstadoIntensificacionMateria(nm).debeIntensificar) {
    return { txt: "Int.", cls: "val-CI" };
  }
  return { txt: "-", cls: "" };
}

function dividirMateriasEnBloquesRindex(mats, maxPorHoja = 4) {
  const teo = (mats || []).filter(m => !esMateriaDeTaller(m));
  const tal = (mats || []).filter(m => esMateriaDeTaller(m));
  const bloques = [];

  for (let i = 0; i < teo.length; i += maxPorHoja) {
    bloques.push({ area: "Teoría", mats: teo.slice(i, i + maxPorHoja) });
  }
  for (let i = 0; i < tal.length; i += maxPorHoja) {
    bloques.push({ area: "Taller", mats: tal.slice(i, i + maxPorHoja) });
  }
  if (bloques.length === 0) {
    bloques.push({ area: "General", mats: [] });
  }
  return bloques;
}

function generarCanvasHojaRindexSync(estudiantes, matsBloque, areaBloque, idxHoja, totalHojas, fechaHoy, meta, filtroTxt) {
  const PAD = 18;
  const ORD_W = 34;
  const ALU_W = 192;
  const GRP_W = 36;
  const SUB_W = 34;
  const MAT_W = SUB_W * 8;
  const CW = ORD_W + ALU_W + GRP_W + Math.max(1, matsBloque.length) * MAT_W;
  const W = Math.max(920, CW + PAD * 2);
  const SCALE = 1.4;
  const HDR_TOP_H = 28;
  const HDR_SUB_H = 20;
  const HDR_TOTAL_H = HDR_TOP_H + HDR_SUB_H;
  const ROW_H = 22;
  const H = PAD + 52 + 10 + HDR_TOTAL_H + estudiantes.length * ROW_H + 28 + PAD;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * SCALE);
  canvas.height = Math.round(H * SCALE);
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(PAD - 8, PAD - 8, W - (PAD - 8) * 2, H - (PAD - 8) * 2);

  let y = PAD;
  const imgEscudo = typeof obtenerEscudoCanvasSync === "function" ? obtenerEscudoCanvasSync() : null;
  const grupoLinea = meta.grupoTaller ? `  ·  Grupos: ${meta.grupoTaller}` : "";

  // Encabezado institucional
  ctx.fillStyle = "#1e3a8a";
  ctx.fillRect(PAD, y, W - PAD * 2, 50);
  if (typeof dibujarEscudoHeaderCanvas === "function") {
    dibujarEscudoHeaderCanvas(ctx, PAD + 8, y + 6, 38, imgEscudo, true);
  }
  const xTit = imgEscudo ? (PAD + 54) : (PAD + 12);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px Arial, sans-serif";
  ctx.fillText('E.E.S.T. N° 2 "PBRO. MANUEL DE SAN GINÉS" — SAN FERNANDO', xTit, y + 20);
  ctx.fillStyle = "#dbeafe";
  ctx.font = "bold 11.5px Arial, sans-serif";
  ctx.fillText(`RINDEX / PLANILLA GENERAL (${areaBloque.toUpperCase()})  ·  ${meta.curso}  ·  ${meta.ciclo}${grupoLinea}`, xTit, y + 38);

  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 11px Arial, sans-serif";
  ctx.fillText(`Fecha: ${fechaHoy}  ·  Hoja ${idxHoja + 1} de ${totalHojas}`, W - PAD - 10, y + 20);
  ctx.fillStyle = "#bfdbfe";
  ctx.fillText(`${estudiantes.length} estudiantes · ${filtroTxt}`, W - PAD - 10, y + 38);
  ctx.textAlign = "left";
  y += 60;

  // Encabezado de tabla (2 filas: Materia arriba + 8 subcolumnas abajo)
  let cx = PAD;
  const drawFixedHdr = (txt, w, align = "center") => {
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(cx, y, w, HDR_TOTAL_H);
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx, y, w, HDR_TOTAL_H);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 10px Arial, sans-serif";
    if (align === "left") {
      ctx.fillText(txt, cx + 5, y + HDR_TOTAL_H / 2 + 4);
    } else {
      ctx.textAlign = "center";
      ctx.fillText(txt, cx + w / 2, y + HDR_TOTAL_H / 2 + 4);
      ctx.textAlign = "left";
    }
    cx += w;
  };

  drawFixedHdr("ORD", ORD_W);
  drawFixedHdr("ESTUDIANTE", ALU_W, "left");
  drawFixedHdr("GRP", GRP_W);

  const subLabels = ["1°V", "1°C", "2°V", "2°C", "Int1", "Dic", "Feb", "Fin"];
  matsBloque.forEach(m => {
    const esTal = esMateriaDeTaller(m);
    const esResTal = Boolean(m.esResumenTallerCB);
    const bgTop = esResTal ? "#1e3a8a" : (esTal ? "#dbeafe" : "#f1f5f9");
    const fgTop = esResTal ? "#ffffff" : (esTal ? "#0d47a1" : "#0f172a");
    const nomMat = limpiarNombreMateria(m.nombre);

    ctx.fillStyle = bgTop;
    ctx.fillRect(cx, y, MAT_W, HDR_TOP_H);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cx, y, MAT_W, HDR_TOP_H);

    ctx.fillStyle = fgTop;
    ctx.font = "bold 10.5px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(truncarTextoCanvas(ctx, nomMat, MAT_W - 10), cx + MAT_W / 2, y + 18);
    ctx.textAlign = "left";

    subLabels.forEach((sl, sIdx) => {
      const sx = cx + sIdx * SUB_W;
      ctx.fillStyle = sIdx === 7 ? (esResTal ? "#dbeafe" : "#e2e8f0") : "#f8fafc";
      ctx.fillRect(sx, y + HDR_TOP_H, SUB_W, HDR_SUB_H);
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 0.8;
      ctx.strokeRect(sx, y + HDR_TOP_H, SUB_W, HDR_SUB_H);
      ctx.fillStyle = sIdx === 7 ? "#0f172a" : "#334155";
      ctx.font = sIdx === 7 ? "bold 9.5px Arial, sans-serif" : "bold 9px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(sl, sx + SUB_W / 2, y + HDR_TOP_H + 14);
      ctx.textAlign = "left";
    });
    cx += MAT_W;
  });

  const yTablaTop = y;
  y += HDR_TOTAL_H;

  // Filas de estudiantes
  estudiantes.forEach((est, rIdx) => {
    const tachado = esEstudianteTachado(est);
    const bgBase = tachado ? "#f1f5f9" : (rIdx % 2 === 1 ? "#f8fafc" : "#ffffff");
    const grpCorto = String(est.grupo || "-").replace(/^GRUPO\s+/i, "");
    cx = PAD;

    // Ord
    ctx.fillStyle = bgBase;
    ctx.fillRect(cx, y, ORD_W, ROW_H);
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 0.7;
    ctx.strokeRect(cx, y, ORD_W, ROW_H);
    ctx.fillStyle = tachado ? "#64748b" : "#0f172a";
    ctx.font = "bold 10px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(est.orden), cx + ORD_W / 2, y + 15);
    ctx.textAlign = "left";
    cx += ORD_W;

    // Nombre
    ctx.fillStyle = bgBase;
    ctx.fillRect(cx, y, ALU_W, ROW_H);
    ctx.strokeRect(cx, y, ALU_W, ROW_H);
    ctx.fillStyle = tachado ? "#64748b" : "#0f172a";
    ctx.font = "bold 10px Arial, sans-serif";
    ctx.fillText(truncarTextoCanvas(ctx, est.nombre + (tachado ? " (Baja)" : ""), ALU_W - 8), cx + 4, y + 15);
    cx += ALU_W;

    // Grupo
    ctx.fillStyle = bgBase;
    ctx.fillRect(cx, y, GRP_W, ROW_H);
    ctx.strokeRect(cx, y, GRP_W, ROW_H);
    ctx.fillStyle = "#1e40af";
    ctx.font = "bold 9.5px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(grpCorto, cx + GRP_W / 2, y + 15);
    ctx.textAlign = "left";
    cx += GRP_W;

    // 8 columnas por materia
    matsBloque.forEach(m => {
      const nm = (est.notas && est.notas[m.indice]) || {};
      SUB_CAMPOS.forEach((sc, sIdx) => {
        const sx = cx + sIdx * SUB_W;
        const celda = obtenerCeldaRindexValorYClase(nm, sc.key);
        const st = celda.txt === "Int."
          ? { bg: "#fef3c7", fg: "#b45309", bold: true }
          : (celda.txt === "-" ? { bg: bgBase, fg: "#94a3b8", bold: false } : obtenerColoresCeldaCanvas(celda.txt));

        ctx.fillStyle = st.bg;
        ctx.fillRect(sx, y, SUB_W, ROW_H);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 0.7;
        ctx.strokeRect(sx, y, SUB_W, ROW_H);

        ctx.fillStyle = st.fg;
        ctx.font = `${(st.bold || sIdx === 7) ? "bold " : ""}9.5px Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(truncarTextoCanvas(ctx, celda.txt, SUB_W - 3), sx + SUB_W / 2, y + 15);
        ctx.textAlign = "left";
      });
      cx += MAT_W;
    });

    y += ROW_H;
  });

  // Líneas separadoras gruesas entre materias para lectura clara
  const yTablaFin = y;
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1.4;
  let lx = PAD + ORD_W + ALU_W + GRP_W;
  for (let i = 0; i <= matsBloque.length; i++) {
    ctx.beginPath();
    ctx.moveTo(lx, yTablaTop);
    ctx.lineTo(lx, yTablaFin);
    ctx.stroke();
    lx += MAT_W;
  }

  // Pie explicativo
  ctx.fillStyle = "#475569";
  ctx.font = "bold 10px Arial, sans-serif";
  ctx.fillText("Columnas por materia: 1°V · 1°C · 2°V · 2°C · Int1 · Dic · Feb · Fin (Int. = Debe intensificar).", PAD, y + 17);

  if (typeof dibujarMarcaAguaEscudoCanvas === "function") {
    dibujarMarcaAguaEscudoCanvas(ctx, W, H, imgEscudo, PAD + 60, 0.04);
  }

  return canvasABlobPNGSync(canvas);
}

function generarImagenesPlanillaGeneralBlobsSync() {
  const mostrarTachados = Boolean(document.getElementById("chkMostrarTachadosPlanilla")?.checked);
  const mats = obtenerMateriasOrdenadasVisualmente();
  const estudiantes = (estado.estudiantes || []).filter(est => mostrarTachados || !esEstudianteTachado(est));
  if (estudiantes.length === 0) throw new Error("No hay estudiantes para generar la imagen.");

  const hoy = new Date();
  const fechaHoy = `${String(hoy.getDate()).padStart(2, "0")}/${String(hoy.getMonth() + 1).padStart(2, "0")}/${hoy.getFullYear()}`;
  const meta = obtenerMetadatosEncabezadoImpresion();
  const filtroTxt = mostrarTachados ? "Incluye tachados" : "Solo activos";
  const bloques = dividirMateriasEnBloquesRindex(mats, 4);
  const cursoSlug = meta.curso.replace(/\s+/g, "_");

  return bloques.map((blq, idx) => {
    const blob = generarCanvasHojaRindexSync(
      estudiantes,
      blq.mats,
      blq.area,
      idx,
      bloques.length,
      fechaHoy,
      meta,
      filtroTxt
    );
    const areaSlug = blq.area.normalize("NFD").replace(/[̀-ͯ]/g, "");
    const sufijo = bloques.length > 1 ? `_Hoja${idx + 1}de${bloques.length}_${areaSlug}` : "";
    return {
      blob,
      nombreArchivo: `Rindex_${cursoSlug}_${meta.cicloNum}${sufijo}.png`
    };
  });
}

async function enviarPlanillaGeneralImagen() {
  try {
    mostrarToast("⏳ Generando imágenes del Rindex completo...", 3000);
    const items = generarImagenesPlanillaGeneralBlobsSync();
    const meta = obtenerMetadatosEncabezadoImpresion();
    await compartirODescargarImagenesPNG(
      items,
      `Rindex — ${meta.curso}`,
      `Planilla General (Rindex completo) — ${meta.curso} (${meta.ciclo})`
    );
  } catch (err) {
    mostrarToast("⚠️ " + err.message, 4000);
  }
}

function imprimirPlanillaGeneralRindex() {
  const root = document.getElementById("printPlanillaRoot");
  if (!root) return;

  const mostrarTachados = Boolean(document.getElementById("chkMostrarTachadosPlanilla")?.checked);
  const mats = obtenerMateriasOrdenadasVisualmente();
  const estudiantes = (estado.estudiantes || []).filter(est => mostrarTachados || !esEstudianteTachado(est));

  if (estudiantes.length === 0) {
    mostrarToast("No hay estudiantes para imprimir con el filtro actual.");
    return;
  }

  const hoy = new Date();
  const fechaHoy = `${String(hoy.getDate()).padStart(2, "0")}/${String(hoy.getMonth() + 1).padStart(2, "0")}/${hoy.getFullYear()}`;
  const meta = obtenerMetadatosEncabezadoImpresion();
  const grupoLinea = meta.grupoTaller ? ` · Grupos: ${meta.grupoTaller}` : "";
  const filtroTxt = mostrarTachados ? "Incluye tachados / pases / bajas" : "Solo estudiantes activos";
  const bloques = dividirMateriasEnBloquesRindex(mats, 4);

  let pagesHTML = "";
  bloques.forEach((blq, bIdx) => {
    const matsBloque = blq.mats;
    let tabla = `<table class="rindex-print-table"><thead><tr>
      <th rowspan="2" style="width:28px;">Ord</th>
      <th rowspan="2" style="min-width:155px; text-align:left;">Estudiante</th>
      <th rowspan="2" style="width:42px;">Grp</th>`;
    matsBloque.forEach(m => {
      const esTal = esMateriaDeTaller(m);
      const esResTal = Boolean(m.esResumenTallerCB);
      const bgH = esResTal ? "#1e3a8a" : (esTal ? "#e8f0fe" : "#f1f5f9");
      const fgH = esResTal ? "#ffffff" : (esTal ? "#0d47a1" : "#0f172a");
      tabla += `<th colspan="8" style="background:${bgH}; color:${fgH}; border-left:2px solid #0f172a;">${escHtml(limpiarNombreMateria(m.nombre))}</th>`;
    });
    tabla += `</tr><tr>`;
    matsBloque.forEach(() => {
      tabla += `<th style="border-left:2px solid #0f172a;">1°V</th><th>1°C</th><th>2°V</th><th>2°C</th><th>Int1</th><th>Dic</th><th>Feb</th><th>Fin</th>`;
    });
    tabla += `</tr></thead><tbody>`;

    estudiantes.forEach(est => {
      const tachado = esEstudianteTachado(est);
      const grpCorto = String(est.grupo || "-").replace(/^GRUPO\s+/i, "");
      tabla += `<tr class="${tachado ? 'rindex-row-tachado' : ''}">
        <td><strong>${est.orden}</strong></td>
        <td style="text-align:left; font-weight:700;">${escHtml(est.nombre)}${tachado ? ' <small>(Baja/Pase)</small>' : ''}</td>
        <td>${escHtml(grpCorto)}</td>`;
      matsBloque.forEach(m => {
        const nm = (est.notas && est.notas[m.indice]) || {};
        SUB_CAMPOS.forEach((sc, sIdx) => {
          const celda = obtenerCeldaRindexValorYClase(nm, sc.key);
          const brdL = sIdx === 0 ? ' style="border-left:2px solid #0f172a;"' : "";
          tabla += `<td class="${celda.cls}"${brdL}>${escHtml(celda.txt)}</td>`;
        });
      });
      tabla += `</tr>`;
    });
    tabla += `</tbody></table>`;

    pagesHTML += `
      <div class="rindex-page ${bIdx > 0 ? 'pd-page-break' : ''}">
        <div class="rindex-header">
          <div class="print-crest-hdr">
            <img src="logo.png" class="print-crest-sm" alt="" onerror="this.style.display='none'">
            <div>
              <div class="rindex-hdr-title">E.E.S.T. N° 2 "Pbro. Dr. Manuel de San Ginés" — San Fernando</div>
              <div class="rindex-hdr-sub">PLANILLA GENERAL DE CALIFICACIONES (RINDEX — ${escHtml(blq.area.toUpperCase())}) — ${escHtml(meta.curso)} · ${escHtml(meta.ciclo)}${escHtml(grupoLinea)}</div>
            </div>
          </div>
          <div class="rindex-hdr-right">
            Fecha: ${fechaHoy}<br>
            ${filtroTxt} · Hoja ${bIdx + 1} de ${bloques.length}
          </div>
        </div>
        ${tabla}
      </div>
    `;
  });

  root.innerHTML = pagesHTML;

  configurarPaginaImpresionA4("landscape", "6mm");
  document.body.classList.remove("print-mode-comunicado", "print-mode-acta", "print-mode-ayuda", "print-mode-registro");
  document.body.classList.add("print-mode-planilla");
  window.print();
  setTimeout(() => {
    document.body.classList.remove("print-mode-planilla");
  }, 700);
}

const colaGuardadoCeldas = [];
let procesandoColaCeldas = false;
let timerDebounceCeldas = null;

window.addEventListener("beforeunload", (e) => {
  if (procesandoColaCeldas || colaGuardadoCeldas.length > 0) {
    e.preventDefault();
    e.returnValue = "";
  }
});

function sincronizarSelectoresNotaEnDOM(filaHoja) {
  const numFila = Number(filaHoja);
  const aluLocal = (estado.estudiantes || []).find(e => e.filaHoja === numFila);
  if (!aluLocal || !aluLocal.notas) return;

  const selects = document.querySelectorAll(`select[data-nota-fila="${numFila}"]`);
  selects.forEach(sel => {
    // Nunca tocar ni cerrar el desplegable que el usuario tiene abierto/enfocado ahora mismo
    if (document.activeElement === sel) return;

    const colHoja = Number(sel.dataset.notaCol);
    const key = sel.dataset.notaKey || "";
    const esResumenTaller = sel.dataset.notaResumen === "1";
    const soloLectura = sel.dataset.notaRo === "1";
    const sinColumnaMigrada = (colHoja === -1);

    let mat = null;
    for (const m of (estado.materias || [])) {
      const scMatch = SUB_CAMPOS.find(sc => sc.key === key && obtenerColumnaHojaSubCampo(m, sc) === colHoja);
      if (scMatch) { mat = m; break; }
    }
    if (!mat) return;

    const notasMat = aluLocal.notas[mat.indice] || {};
    const v = String(notasMat[key] || "").toUpperCase().trim().replace(",", ".");

    // Actualizar valor y color en el lugar
    if (key === "final") {
      sel.innerHTML = `<option value="" ${v === "" ? "selected" : ""}>-</option>` + (v !== "" ? `<option value="${v}" selected>${v}</option>` : "");
      sel.className = obtenerClaseColorNota(v);
    } else if (sel.value !== v) {
      if (v !== "" && ![...sel.options].some(o => o.value === v)) {
        const opt = document.createElement("option");
        opt.value = v;
        opt.textContent = v;
        sel.appendChild(opt);
      }
      sel.value = v;
      sel.className = obtenerClaseColorNota(v);
    } else {
      sel.className = obtenerClaseColorNota(v);
    }

    // Actualizar bloqueos condicionales (int1, intDic, intFeb) sin redibujar toda la página
    if (key === "int1" || key === "intDic" || key === "intFeb") {
      let bloqueadoRegla = false;
      let motivo = "";
      if (key === "int1") {
        const valC1 = notasMat.cal1;
        const notaNumC1 = parsearNotaNumerica(valC1);
        const valUpC1 = String(valC1 || "").toUpperCase().trim();
        if ((!isNaN(notaNumC1) && notaNumC1 >= 7) || valUpC1 === "TEA") {
          bloqueadoRegla = true;
          motivo = "Solo disponible si el 1° Cuatrimestre es 6 o menos";
        }
      } else if (key === "intDic") {
        if (!debeIntensificarMateria(notasMat)) {
          bloqueadoRegla = true;
          motivo = "Solo se habilita si el estudiante debe intensificar (1°C o 2°C menor a 7)";
        }
      } else if (key === "intFeb") {
        if (!debeIntensificarFebrero(notasMat)) {
          bloqueadoRegla = true;
          motivo = "Solo se habilita si debe intensificar y no aprobó en Diciembre (4 o más)";
        }
      }

      const estaBloq = soloLectura || esResumenTaller || sinColumnaMigrada || bloqueadoRegla;
      sel.disabled = estaBloq;
      if (estaBloq) {
        sel.style.cursor = "not-allowed";
        sel.style.opacity = ((key === "intDic" || key === "intFeb" || sinColumnaMigrada) && bloqueadoRegla) ? "0.45" : "0.9";
        sel.title = motivo || (soloLectura ? "Modo lectura" : "Se calcula automáticamente");
      } else {
        sel.style.cursor = "";
        sel.style.opacity = "";
        sel.title = "";
      }
    }
  });
}

function guardarCeldaRemota(filaHoja, columnaHoja, selectElem) {
  if (typeof esRolFamiliaActual === "function" && esRolFamiliaActual()) return;
  const val = selectElem.value;
  const cursoTarea = estado.cursoActual;
  const numFila = Number(filaHoja);
  const numCol = Number(columnaHoja);

  selectElem.className = obtenerClaseColorNota(val);

  const aluLocal = (estado.estudiantes || []).find(e => e.filaHoja === numFila);
  let matTocada = null;
  let scTocado = null;

  if (aluLocal && aluLocal.notas) {
    (estado.materias || []).forEach(m => {
      SUB_CAMPOS.forEach(sc => {
        if (obtenerColumnaHojaSubCampo(m, sc) === numCol) {
          if (!aluLocal.notas[m.indice]) aluLocal.notas[m.indice] = {};
          aluLocal.notas[m.indice][sc.key] = val;
          matTocada = m;
          scTocado = sc;
        }
      });
    });

    if (matTocada && scTocado) {
      recalcularNotasEstudianteLocal(aluLocal, matTocada, scTocado.key);
    }

    // Actualizar en el lugar (Calif. Final, habilitación de intensificaciones y Taller CB)
    // SIN reconstruir el HTML para no cerrar ni interrumpir el siguiente desplegable
    if (typeof guardarCacheLocalCurso === "function") guardarCacheLocalCurso(estado);
    if (typeof marcarVistasSucias === "function") marcarVistasSucias(vistaActualApp);
    sincronizarSelectoresNotaEnDOM(numFila);
  }

  const idxExistente = colaGuardadoCeldas.findIndex(
    t => t.curso === cursoTarea && t.filaHoja === numFila && t.columnaHoja === numCol
  );
  if (idxExistente !== -1) {
    colaGuardadoCeldas[idxExistente].valor = val;
  } else {
    colaGuardadoCeldas.push({
      curso: cursoTarea,
      filaHoja: numFila,
      columnaHoja: numCol,
      valor: val
    });
  }

  mostrarToast(
    colaGuardadoCeldas.length > 1 ? `⏳ Agrupando ${colaGuardadoCeldas.length} notas...` : "⏳ Guardando...",
    2200
  );

  // Espera 1.2s de pausa antes de enviar para agrupar varias notas cargadas rápido en 1 solo lote
  clearTimeout(timerDebounceCeldas);
  timerDebounceCeldas = setTimeout(() => {
    procesarColaGuardadoCeldas();
  }, 1200);
}

async function recalcularNotasCursoActualUI() {
  if (typeof esRolFamiliaActual === "function" && esRolFamiliaActual()) return;
  const puedeRecalc = (typeof esPreceptorEnCursoActual === "function" && esPreceptorEnCursoActual()) ||
                      (typeof tieneAlgunRolActual === "function" && tieneAlgunRolActual(["ADMIN", "DIRECTIVO", "JEFE_PR", "SECRETARIA"]));
  if (!puedeRecalc) {
    mostrarToast("⚠️ Solo Preceptoría, Secretaría o Equipo Directivo puede recalcular el curso completo.", 4000);
    return;
  }

  const btns = [
    document.getElementById("btnRecalcularNotasMateria"),
    document.getElementById("btnRecalcularNotasPlanilla")
  ].filter(Boolean);

  try {
    btns.forEach(b => { b.disabled = true; b.dataset.origTxt = b.textContent; b.textContent = "⏳ Recalculando..."; });

    // Si había notas en cola esperando el debounce, enviarlas primero
    if (colaGuardadoCeldas.length > 0) {
      clearTimeout(timerDebounceCeldas);
      await procesarColaGuardadoCeldas();
    }

    mostrarToast("⏳ Recalculando calificaciones finales y Taller General...", 4000);
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "recalcularNotasCurso",
        curso: estado.cursoActual
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    const r = json.resultado || {};
    if (r.actualizadas > 0) {
      const detTal = r.tallerRecalculados > 0 ? ` (${r.tallerRecalculados} de Taller General)` : "";
      mostrarToast(`✅ Notas actualizadas: ${r.actualizadas} registro(s)${detTal}`, 4200);
    } else {
      mostrarToast("✅ Todas las notas del curso ya estaban sincronizadas y al día", 3500);
    }
  } catch (err) {
    mostrarToast("⚠️ Error al recalcular: " + err.message, 4500);
  } finally {
    btns.forEach(b => {
      b.disabled = false;
      b.textContent = b.dataset.origTxt || "🔄 Recalcular Notas";
    });
  }
}

async function procesarColaGuardadoCeldas() {
  if (procesandoColaCeldas || colaGuardadoCeldas.length === 0) return;
  procesandoColaCeldas = true;

  let huboError = false;

  while (colaGuardadoCeldas.length > 0) {
    const cursoLote = colaGuardadoCeldas[0].curso;
    const loteActual = [];
    for (let i = 0; i < colaGuardadoCeldas.length; ) {
      if (colaGuardadoCeldas[i].curso === cursoLote) {
        loteActual.push(colaGuardadoCeldas.splice(i, 1)[0]);
      } else {
        i++;
      }
    }

    try {
      const resp = await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          accion: "actualizarCeldasLote",
          curso: cursoLote,
          cambios: loteActual.map(t => ({ filaHoja: t.filaHoja, columnaHoja: t.columnaHoja, valor: t.valor }))
        })
      });
      const json = await resp.json();
      if (!json.ok) throw new Error(json.error);

      if (estado.cursoActual === cursoLote && json.resultado && json.resultado.notasPorFila) {
        const filasActualizadas = [];
        Object.keys(json.resultado.notasPorFila).forEach(filaStr => {
          const nf = Number(filaStr);
          const quedaPend = colaGuardadoCeldas.some(t => t.curso === cursoLote && t.filaHoja === nf);
          if (!quedaPend) {
            const aluLocal = (estado.estudiantes || []).find(e => e.filaHoja === nf);
            if (aluLocal) {
              aluLocal.notas = json.resultado.notasPorFila[filaStr];
              filasActualizadas.push(nf);
            }
          }
        });
        if (filasActualizadas.length > 0) {
          if (typeof guardarCacheLocalCurso === "function") guardarCacheLocalCurso(estado);
          if (typeof marcarVistasSucias === "function") marcarVistasSucias(vistaActualApp);
          // Sincronizar solo los valores calculados en el lugar, sin redibujar toda la vista
          filasActualizadas.forEach(nf => sincronizarSelectoresNotaEnDOM(nf));
        }
      }
    } catch (err) {
      huboError = true;
      mostrarToast("⚠️ Error al guardar: " + err.message, 4500);
    }
  }

  procesandoColaCeldas = false;
  if (!huboError && colaGuardadoCeldas.length === 0) {
    mostrarToast("✅ Guardado", 1800);
  }
}

async function renombrarMateriaActual() {
  const idxMat = parseInt(document.getElementById("materiaSelect")?.value || "0", 10);
  const mat = (estado.materias || []).find(m => m.indice === idxMat);
  if (!mat) return;
  const nuevo = prompt("Nuevo nombre:", mat.nombre);
  if (!nuevo || !nuevo.trim()) return;

  const resp = await fetch(scriptUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ accion: "actualizarNombreMateria", curso: estado.cursoActual, columnaInicio: mat.columnaInicio, nuevoNombre: nuevo.trim() })
  });
  const json = await resp.json();
  if (json.ok) recargarCursoActual();
}

async function eliminarMateriaActual() {
  const idxMat = parseInt(document.getElementById("materiaSelect")?.value || "0", 10);
  const mat = (estado.materias || []).find(m => m.indice === idxMat);
  if (!mat) return;

  const ok = confirm(`⚠️ ¿Seguro que querés ELIMINAR la materia "${mat.nombre}" y todas sus calificaciones?\n\nEsta acción no se puede deshacer.`);
  if (!ok) return;

  try {
    mostrarToast(`⏳ Eliminando "${mat.nombre}"...`);
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "eliminarMateria",
        curso: estado.cursoActual,
        columnaInicio: mat.columnaInicio
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    mostrarToast(`🗑️ Materia "${mat.nombre}" eliminada`);
  } catch (err) {
    mostrarToast("⚠️ Error al eliminar materia: " + err.message, 4000);
  }
}

async function abrirModalNuevoAlumno() {
  const nombreRaw = prompt("Apellido y Nombre:");
  if (!nombreRaw || !nombreRaw.trim()) return;
  const nombreLimpio = nombreRaw.replace(/^\d+[\.\-\)]\s*/, "").trim().toUpperCase();
  const grupoRaw = prompt("Grupo por letra (Ej: A, E, o dejar SIN ASIGNAR):", "SIN ASIGNAR");
  if (grupoRaw === null) return;
  const grupo = typeof normalizarGrupoLetra === "function" ? normalizarGrupoLetra(grupoRaw) : grupoRaw.trim().toUpperCase();

  const claveNombre = normalizarClaveNombreAlumno(nombreLimpio);
  const existente = (estado.estudiantes || []).find(
    e => normalizarClaveNombreAlumno(e.nombre) === claveNombre
  );

  if (existente) {
    const ordenPropuesto = prompt(
      `ℹ️ "${existente.nombre}" ya está en la lista (Orden N° ${existente.orden}).\nSe actualizarán sus datos sin duplicarlo.\n\nN° de Orden:`,
      existente.orden
    );
    if (ordenPropuesto === null) return;
    const ordFinal = parseInt(ordenPropuesto, 10) || existente.orden;

    try {
      mostrarToast("⏳ Reescribiendo datos del estudiante existente...");
      await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ accion: "actualizarCelda", curso: estado.cursoActual, filaHoja: existente.filaHoja, columnaHoja: 1, valor: ordFinal })
      });
      await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ accion: "actualizarCelda", curso: estado.cursoActual, filaHoja: existente.filaHoja, columnaHoja: 2, valor: nombreLimpio })
      });
      await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ accion: "actualizarCelda", curso: estado.cursoActual, filaHoja: existente.filaHoja, columnaHoja: 3, valor: (grupo || "Grupo 1").trim() })
      });
      await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ accion: "actualizarCelda", curso: estado.cursoActual, filaHoja: existente.filaHoja, columnaHoja: 4, valor: "Activo" })
      });

      existente.orden = ordFinal;
      existente.nombre = nombreLimpio;
      existente.grupo = (grupo || "Grupo 1").trim();
      existente.estado = "Activo";
      ordenarEstudiantesPorNumero(estado.estudiantes);
      aplicarDatosRecibidos(estado, true);
      mostrarToast(`✅ Estudiante actualizado sin duplicar (${existente.orden}. ${existente.nombre})`);
    } catch (err) {
      mostrarToast("⚠️ Error: " + err.message, 4000);
    }
    return;
  }

  const sigOrden = obtenerSiguienteNumeroOrden();
  const ordenInput = prompt("N° de Orden en la lista:", String(sigOrden));
  if (ordenInput === null) return;
  const ordenFinal = parseInt(ordenInput, 10) || sigOrden;

  const resp = await fetch(scriptUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      accion: "agregarEstudiante",
      curso: estado.cursoActual,
      datosAlumno: {
        orden: ordenFinal,
        nombre: nombreLimpio,
        grupo: (grupo || "Grupo 1").trim(),
        estado: "Activo"
      }
    })
  });
  const json = await resp.json();
  if (json.ok) {
    aplicarDatosRecibidos(json.data);
    mostrarToast(`✅ Estudiante agregado (Orden N° ${ordenFinal})`);
  }
}

async function abrirModalNuevaMateria() {
  const nombreMat = prompt("Nombre de la materia:");
  if (!nombreMat || !nombreMat.trim()) return;
  const resp = await fetch(scriptUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ accion: "agregarMateria", curso: estado.cursoActual, nombreMateria: nombreMat.trim() })
  });
  const json = await resp.json();
  if (json.ok) aplicarDatosRecibidos(json.data);
}
