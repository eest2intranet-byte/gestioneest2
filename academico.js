function normalizarClaveNombreAlumno(nombreRaw) {
  return String(nombreRaw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/^\d+[\.\-\)]\s*/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function ordenarEstudiantesPorNumero(lista) {
  if (!Array.isArray(lista)) return [];
  return lista.sort((a, b) => {
    const na = parseInt(a.orden, 10);
    const nb = parseInt(b.orden, 10);
    if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
    if (!isNaN(na) && isNaN(nb)) return -1;
    if (isNaN(na) && !isNaN(nb)) return 1;
    return String(a.nombre || "").localeCompare(String(b.nombre || ""), "es");
  });
}

function obtenerSiguienteNumeroOrden() {
  const ordenes = (estado.estudiantes || [])
    .map(e => parseInt(e.orden, 10))
    .filter(n => !isNaN(n) && n > 0);
  return ordenes.length > 0 ? Math.max(...ordenes) + 1 : 1;
}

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

function fechaCortaDDMM(fechaStr) {
  const norm = normalizarFechaDDMMYYYY(fechaStr);
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(norm)) return norm.slice(0, 5);
  return norm;
}

function turnoPerteneceATaller(turnoStr) {
  const t = String(turnoStr || "").toLowerCase();
  return t.indexOf("taller") !== -1 || t.indexOf("grupo ") !== -1 || t.indexOf("gr.") !== -1;
}

function buscarEstudianteEnNominaConDetalle(textoNomina, est) {
  if (!textoNomina) return { presenteEnNomina: false, esJustificada: false };
  const limp = String(textoNomina).split("| Obs:")[0].trim();
  if (!limp || limp.toLowerCase().indexOf("sin ") === 0 || limp.indexOf("[SIN ACTIVIDAD") === 0) {
    return { presenteEnNomina: false, esJustificada: false };
  }

  const items = limp.split("|").map(s => s.trim()).filter(Boolean);
  const ordStr = String(est.orden || "").trim();
  const ordPad = ordStr.padStart(2, "0");
  const nomEstLower = String(est.nombre || "").trim().toLowerCase();

  for (const item of items) {
    const tieneJ = item.indexOf("[J]") !== -1;
    const itemSinJ = item.replace(/\[J\]/gi, "").trim();
    const itemLow = itemSinJ.toLowerCase();

    if (nomEstLower && itemLow.indexOf(nomEstLower) !== -1) {
      return { presenteEnNomina: true, esJustificada: tieneJ };
    }
    const mOrd = itemSinJ.match(/^(?:Orden\s*N°\s*)?0*(\d+)[\.\s]/i);
    if (mOrd && mOrd[1] === ordStr) {
      return { presenteEnNomina: true, esJustificada: tieneJ };
    }
    if (itemSinJ.startsWith(`${ordPad}.`) || itemSinJ.startsWith(`${ordStr}.`)) {
      return { presenteEnNomina: true, esJustificada: tieneJ };
    }
  }
  return { presenteEnNomina: false, esJustificada: false };
}

function obtenerFechasInasistenciasEstudiante(est) {
  const hist = estado.historialAsistencias || [];
  const teoSet = new Set();
  const talSet = new Set();

  const copiaHist = [...hist].reverse();
  copiaHist.forEach(item => {
    if (item.estadoDia && item.estadoDia !== "NORMAL") return;
    if (String(item.nominaAusentes || "").indexOf("[SIN ACTIVIDAD") === 0) return;

    const fCorta = fechaCortaDDMM(item.fecha);
    if (!fCorta) return;
    const esTal = turnoPerteneceATaller(item.turnoGrupo);

    const infoAus = buscarEstudianteEnNominaConDetalle(item.nominaAusentes, est);
    const infoTar = buscarEstudianteEnNominaConDetalle(item.nominaTardes, est);

    if (infoAus.presenteEnNomina) {
      const etiqueta = infoAus.esJustificada ? `${fCorta}(J)` : fCorta;
      if (esTal) talSet.add(etiqueta);
      else teoSet.add(etiqueta);
    } else if (infoTar.presenteEnNomina) {
      if (esTal) talSet.add(`${fCorta}(T)`);
      else teoSet.add(`${fCorta}(T)`);
    }
  });

  return { teoria: Array.from(teoSet), taller: Array.from(talSet) };
}

function obtenerResumenMensualAbreviado(est) {
  if (!est.inasistencias || !est.inasistencias.meses) return "";
  const partes = [];
  MESES_LISTA.forEach(m => {
    const v = Number(est.inasistencias.meses[m] || 0);
    if (v > 0) partes.push(`${m.slice(0, 3)}:${v}`);
  });
  return partes.join(" | ");
}

function formatearEstudianteParaWhatsApp(est) {
  const ordStr = String(est.orden || "").padStart(2, "0");
  const grp = est.grupo ? ` (${est.grupo})` : "";
  return `Orden N° ${ordStr}${grp}`;
}

function esEstudianteTachado(est) {
  const st = String(est.estado || "Activo").toLowerCase();
  return st.indexOf("tachado") !== -1 || st.indexOf("baja") !== -1 || st.indexOf("pase") !== -1;
}

function obtenerDiaSemanaDesdeFechaDDMMYYYY(fechaStr) {
  const norm = normalizarFechaDDMMYYYY(fechaStr);
  const m = norm.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return "";
  const d = parseInt(m[1], 10);
  const mes = parseInt(m[2], 10) - 1;
  const y = parseInt(m[3], 10);
  const dateObj = new Date(y, mes, d, 12, 0, 0);
  const mapaDias = ["DOMINGO", "LUNES", "MARTES", "MIÉRCOLES", "JUEVES", "VIERNES", "SÁBADO"];
  return mapaDias[dateObj.getDay()] || "";
}

function normalizarLetraGrupo(grpRaw) {
  const s = String(grpRaw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();
  if (
    !s ||
    s === "TEO" ||
    s === "TEORIA" ||
    s === "CURSO" ||
    s === "AMBOS" ||
    s === "TODOS" ||
    s === "ALL" ||
    s === "SIN ASIGNAR" ||
    s === "SIN GRUPO" ||
    s === "-" ||
    s.indexOf("COMPLETO") !== -1
  ) {
    return "ALL";
  }
  const m = s.match(/(?:GRUPO|GR\.?)\s*([A-Z0-9]+)/i);
  if (m && m[1]) return m[1].toUpperCase();
  return s;
}

function esBloqueEdFisica(bloque) {
  if (!bloque) return false;
  const mod = String(bloque.modalidad || "").toUpperCase().trim();
  const tur = String(bloque.turno || "").toUpperCase().trim();
  const mat = String(bloque.materia || "").toUpperCase().trim();
  return mod === "ED_FISICA" || tur.indexOf("FÍSICA") !== -1 || tur.indexOf("FISICA") !== -1 || mat.indexOf("EDUCACIÓN FÍSICA") !== -1 || mat.indexOf("EDUCACION FISICA") !== -1;
}

function bloqueCoincideConTurnoParte(bloque, turnoGrupoStr) {
  const tParte = String(turnoGrupoStr || "").toUpperCase().trim();
  const tBloque = String(bloque.turno || "").toUpperCase().trim();
  const modBloque = String(bloque.modalidad || "").toUpperCase().trim();
  const esEdFisBloque = esBloqueEdFisica(bloque);
  const esEdFisParte = tParte.indexOf("EDUCACIÓN FÍSICA") !== -1 || tParte.indexOf("EDUCACION FISICA") !== -1;

  if (esEdFisParte) return esEdFisBloque;
  if (esEdFisBloque) return false;

  const esTalBloque = modBloque === "TALLER" || Boolean(bloque.esTaller) || tBloque.indexOf("TALLER") !== -1;
  const esTalParte = tParte.indexOf("TALLER") !== -1;

  if (esTalParte !== esTalBloque) return false;

  const prefTurnoParte = tParte.split(/[\s\-]/)[0]; // TM, TT, TV
  if (["TM", "TT", "TV"].includes(prefTurnoParte)) {
    if (tBloque.indexOf(prefTurnoParte) === -1) return false;
  }

  if (esTalParte) {
    const mGrpParte = tParte.match(/\(([^)]+)\)/);
    const grpParte = mGrpParte ? normalizarLetraGrupo(mGrpParte[1]) : normalizarLetraGrupo(tParte);
    const grpBloque = normalizarLetraGrupo(bloque.grupo);
    if (grpParte !== "ALL" && grpBloque !== "ALL" && grpParte !== grpBloque) {
      return false;
    }
  }
  return true;
}

function bloqueTieneHorarioYProfesor(b) {
  if (!b) return false;
  const vacios = ["", "-", "—", "S/D", "SIN CARGAR", "SIN PROFESOR", "VACANTE", "A CONFIRMAR"];
  const mat = String(b.materia || "").trim().toUpperCase();
  const hor = String(b.horario || "").trim().toUpperCase();
  const prof = String(b.profesor || "").trim().toUpperCase();
  if (vacios.includes(mat)) return false;
  if (vacios.includes(hor)) return false;
  if (vacios.includes(prof)) return false;
  return true;
}

function obtenerBloquesDelDiaYTurno(fechaDDMMYYYY, turnoGrupoStr, soloConHorarioYProfe = false) {
  const diaSemana = obtenerDiaSemanaDesdeFechaDDMMYYYY(fechaDDMMYYYY);
  if (!diaSemana) return [];
  const normDia = (d) => String(d || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
  const diaBuscado = normDia(diaSemana);
  const bloques = (estado.horarioParte && estado.horarioParte.bloques) || [];
  return bloques.filter(b => {
    if (normDia(b.dia) !== diaBuscado || !bloqueCoincideConTurnoParte(b, turnoGrupoStr)) return false;
    if (soloConHorarioYProfe && !bloqueTieneHorarioYProfesor(b)) return false;
    return true;
  });
}

function renderAsistenciaDocenteDia() {
  const cont = document.getElementById("contenedorAsistenciaDocenteDia");
  if (!cont) return;

  const estadoDia = obtenerEstadoDiaActual();
  if (estadoDia !== "NORMAL") {
    cont.innerHTML = "";
    cont.style.display = "none";
    return;
  }

  const turnoValFull = document.getElementById("asistTurnoGrupo")?.value || "";
  if (turnoValFull === "SIN_CLASES|NONE") {
    cont.innerHTML = "";
    cont.style.display = "none";
    return;
  }
  const fechaStr = formatearFechaInput();
  const turnoRaw = turnoValFull.split("|")[0].trim();
  const bloquesHoy = obtenerBloquesDelDiaYTurno(fechaStr, turnoRaw, true);
  const diaSem = obtenerDiaSemanaDesdeFechaDDMMYYYY(fechaStr);

  if (bloquesHoy.length === 0) {
    cont.style.display = "block";
    cont.innerHTML = `
      <div class="prof-asist-title">
        <span>👩‍🏫 Asistencia Docente por Materia (${diaSem || "Día"} — ${turnoRaw})</span>
        <small style="color:#64748b; font-weight:600;">Sin bloques configurados para este día/turno en 🗓️ Horarios Parte</small>
      </div>
    `;
    return;
  }

  const materiasUnicas = [];
  bloquesHoy.forEach(b => {
    const nomMat = String(b.materia || "").trim();
    if (nomMat && !materiasUnicas.some(m => m.materia === nomMat)) {
      materiasUnicas.push({
        materia: nomMat,
        profesor: b.profesor || "",
        horario: b.horario || ""
      });
    }
  });

  cont.style.display = "block";
  let html = `
    <div class="prof-asist-title">
      <span>Asistencia Docente — ${diaSem} (${turnoRaw})</span>
      <small style="color:#475569;">Marcá la materia si el docente no asistió</small>
    </div>
    <div class="prof-pills-wrap">
  `;

  materiasUnicas.forEach(item => {
    const sinProf = materiasSinProfesorActual.includes(item.materia);
    const profTxt = item.profesor ? ` (${item.profesor})` : "";
    const matEsc = item.materia.replace(/'/g, "\\'");
    html += `
      <button type="button" class="prof-chk-pill ${sinProf ? 'sin-profesor' : ''}" onclick="alternarMateriaSinProfesor('${matEsc}')">
        <span>${sinProf ? '🚫 Sin Profesor:' : '✅ Dictada:'}</span>
        <strong>${item.materia}</strong>
        <small>${profTxt}</small>
      </button>
    `;
  });

  html += `</div>`;
  cont.innerHTML = html;
}

function alternarMateriaSinProfesor(nombreMat) {
  const idx = materiasSinProfesorActual.indexOf(nombreMat);
  if (idx === -1) {
    materiasSinProfesorActual.push(nombreMat);
  } else {
    materiasSinProfesorActual.splice(idx, 1);
  }
  renderAsistenciaDocenteDia();
  actualizarResumenOpcionesAsistencia();
  actualizarVistaPreviaWA();
}

function claveMateriaNormalizada(nom) {
  return String(nom || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Z0-9]/gi, "")
    .toUpperCase();
}

function quitarPrefijoGenericoMateria(nom) {
  let s = limpiarNombreMateria(nom);
  const sinTaller = s.replace(/^Taller\s*[:\-–]\s*/i, "").trim();
  if (sinTaller) s = sinTaller;
  return s;
}

function materiasCoincidenNombre(nomPlanilla, nomHorario) {
  const a = claveMateriaNormalizada(quitarPrefijoGenericoMateria(nomPlanilla));
  const b = claveMateriaNormalizada(quitarPrefijoGenericoMateria(nomHorario));
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4 && (a.indexOf(b) !== -1 || b.indexOf(a) !== -1)) return true;
  if (a.length >= 7 && b.length >= 7 && a.slice(0, 7) === b.slice(0, 7)) return true;
  return false;
}

function calcularAsistenciaPorMateriaEstudiante(est) {
  if (!est) return [];
  const hist = estado.historialAsistencias || [];
  const bloquesConfig = (estado.horarioParte && estado.horarioParte.bloques) || [];
  const grpAluNorm = normalizarLetraGrupo(est.grupo);

  const catalogo = [];
  obtenerMateriasOrdenadasVisualmente().forEach(m => {
    if (m.esResumenTallerCB) return;
    catalogo.push({
      nombre: limpiarNombreMateria(m.nombre),
      esTaller: esMateriaDeTaller(m),
      clasesDictadas: 0,
      clasesSinProfesor: 0,
      presentes: 0,
      tardes: 0,
      ausentesInjustif: 0,
      ausentesJustif: 0,
      fechasAusente: []
    });
  });

  bloquesConfig.forEach(b => {
    const nomB = String(b.materia || "").trim();
    if (!nomB) return;
    const existe = catalogo.find(c => materiasCoincidenNombre(c.nombre, nomB));
    if (!existe) {
      catalogo.push({
        nombre: nomB,
        esTaller: b.modalidad === "TALLER" || Boolean(b.esTaller),
        clasesDictadas: 0,
        clasesSinProfesor: 0,
        presentes: 0,
        tardes: 0,
        ausentesInjustif: 0,
        ausentesJustif: 0,
        fechasAusente: []
      });
    }
  });

  const copiaHist = [...hist].reverse();
  copiaHist.forEach(parte => {
    if (parte.estadoDia && parte.estadoDia !== "NORMAL") return;
    if (String(parte.nominaAusentes || "").indexOf("[SIN ACTIVIDAD") === 0) return;

    const turnoParte = String(parte.turnoGrupo || "").trim();
    if (turnoPerteneceATaller(turnoParte)) {
      const mGrp = turnoParte.match(/\(([^)]+)\)/);
      const grpParte = mGrp ? normalizarLetraGrupo(mGrp[1]) : normalizarLetraGrupo(turnoParte);
      if (grpParte !== "ALL" && grpAluNorm !== "ALL" && grpParte !== grpAluNorm) {
        return;
      }
    }

    const bloquesDiaTurno = obtenerBloquesDelDiaYTurno(parte.fecha, turnoParte);
    if (bloquesDiaTurno.length === 0) return;

    const matsDelParte = [];
    bloquesDiaTurno.forEach(b => {
      const esTalB = !esBloqueEdFisica(b) && (String(b.modalidad || "").toUpperCase() === "TALLER" || Boolean(b.esTaller));
      if (esTalB) {
        const grpB = normalizarLetraGrupo(b.grupo);
        if (grpB !== "ALL" && grpAluNorm !== "ALL" && grpB !== grpAluNorm) return;
      }
      const nomMat = String(b.materia || "").trim();
      if (nomMat && !matsDelParte.includes(nomMat)) matsDelParte.push(nomMat);
    });

    const listaSinProf = Array.isArray(parte.materiasSinProfesor) ? parte.materiasSinProfesor : [];
    const infoAus = buscarEstudianteEnNominaConDetalle(parte.nominaAusentes, est);
    const infoTar = buscarEstudianteEnNominaConDetalle(parte.nominaTardes, est);
    const fCorta = fechaCortaDDMM(parte.fecha);

    matsDelParte.forEach(nomMatHorario => {
      const regCat = catalogo.find(c => materiasCoincidenNombre(c.nombre, nomMatHorario));
      if (!regCat) return;

      if (listaSinProf.some(sp => materiasCoincidenNombre(sp, nomMatHorario))) {
        regCat.clasesSinProfesor++;
        return;
      }

      regCat.clasesDictadas++;
      if (infoAus.presenteEnNomina) {
        if (infoAus.esJustificada) {
          regCat.ausentesJustif++;
          regCat.fechasAusente.push(`${fCorta}(J)`);
        } else {
          regCat.ausentesInjustif++;
          regCat.fechasAusente.push(fCorta);
        }
      } else if (infoTar.presenteEnNomina) {
        regCat.tardes++;
      } else {
        regCat.presentes++;
      }
    });
  });

  return catalogo.map(item => {
    const asistidasEfectivas = item.presentes + item.tardes;
    const porcentaje = item.clasesDictadas > 0
      ? Math.round((asistidasEfectivas / item.clasesDictadas) * 100)
      : 100;
    return {
      ...item,
      asistidasEfectivas: asistidasEfectivas,
      porcentaje: porcentaje,
      enRegla75: porcentaje >= 75
    };
  });
}

const ETIQUETAS_ESTADO_DIA = {
  NORMAL: "Clases Normales",
  SIN_DOCENTES: "Sin Docentes",
  SUSPENSION: "Suspensión de Clases",
  FERIADO: "Feriado / Asueto",
  PARO: "Paro Docente / Transporte",
  JORNADA: "Jornada Institucional"
};

function obtenerEstadoDiaActual() {
  const sel = document.getElementById("asistEstadoDia");
  return sel ? (sel.value || "NORMAL") : "NORMAL";
}

function obtenerEtiquetaMotivoDia(codigo) {
  return ETIQUETAS_ESTADO_DIA[codigo] || codigo || "Sin Actividad";
}


function cambiarSubTabAsistencia(tabKey) {
  const validas = ["tomar", "acumulado", "historial"];
  const k = validas.includes(tabKey) ? tabKey : "tomar";
  window._asistSubTabActual = k;
  validas.forEach(t => {
    const panel = document.getElementById(`asistPanel-${t}`);
    const btn = document.getElementById(`asistSubBtn-${t}`);
    if (panel) panel.classList.toggle("hidden", t !== k);
    if (btn) {
      btn.classList.toggle("active", t === k);
      btn.setAttribute("aria-selected", t === k ? "true" : "false");
    }
  });
  if (k === "acumulado") renderTablaAcumuladoInasistencias();
  else if (k === "historial") renderHistorialAsistencias();
}

function actualizarResumenOpcionesAsistencia() {
  const lbl = document.getElementById("lblResumenOpcionesAsist");
  if (!lbl) return;
  const estDia = obtenerEstadoDiaActual();
  const estTxt = estDia === "NORMAL" ? "Normal" : obtenerEtiquetaMotivoDia(estDia);
  const valAus = obtenerValorAusenciaActual();
  const mes = document.getElementById("asistMes")?.value || "";
  const obs = (document.getElementById("asistObs")?.value || "").trim();
  const partes = [estTxt];
  if (estDia === "NORMAL") partes.push(`Aus ${valAus}`);
  if (mes) partes.push(mes.slice(0, 3));
  if (obs) partes.push("Con obs.");
  lbl.textContent = partes.join(" · ");
}

function alCambiarEstadoDia() {
  renderListaAsistencia();
}

function inicializarFechaHoy() {
  const hoy = new Date();
  const yyyy = hoy.getFullYear();
  const mm = String(hoy.getMonth() + 1).padStart(2, "0");
  const dd = String(hoy.getDate()).padStart(2, "0");
  const inpF = document.getElementById("asistFecha");
  if (inpF) inpF.value = `${yyyy}-${mm}-${dd}`;
  const selM = document.getElementById("pdMonthSelect");
  if (selM) selM.value = String(hoy.getMonth());
  const inpY = document.getElementById("pdYearInput");
  if (inpY) inpY.value = String(yyyy);
  sincronizarMesDesdeFecha();
}

function sincronizarMesDesdeFecha() {
  const val = document.getElementById("asistFecha")?.value;
  if (!val) return;
  const partes = val.split("-");
  const numMes = parseInt(partes[1], 10);
  const mapaNumAMes = {
    3: "Marzo", 4: "Abril", 5: "Mayo", 6: "Junio", 7: "Julio",
    8: "Agosto", 9: "Septiembre", 10: "Octubre", 11: "Noviembre", 12: "Diciembre"
  };
  if (mapaNumAMes[numMes] && document.getElementById("asistMes")) {
    document.getElementById("asistMes").value = mapaNumAMes[numMes];
  }
}

function normalizarFechaDDMMYYYY(valor) {
  if (!valor) return "";
  const str = String(valor).trim();
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(str)) {
    const [d, m, y] = str.split("/");
    return `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [y, m, d] = str.split("-");
    return `${d}/${m}/${y}`;
  }
  const parsed = new Date(str.includes(" ") && !str.includes("T") ? str.replace(" ", "T") : str);
  if (!isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, "0");
    const mm = String(parsed.getMonth() + 1).padStart(2, "0");
    const yyyy = parsed.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  return str;
}

function alCambiarFechaOTurno() {
  sincronizarMesDesdeFecha();
  actualizarOpcionesTurnoGrupo();
  cargarParteGuardadoSiExiste();
  renderListaAsistencia();
}


function autoseleccionarModalidadDia(fechaDDMMYYYY) {
  const selMod = document.getElementById("asistModalidad");
  if (!selMod) return;
  const diaSem = obtenerDiaSemanaDesdeFechaDDMMYYYY(fechaDDMMYYYY || formatearFechaInput());
  const bloques = ((estado.horarioParte && estado.horarioParte.bloques) || [])
    .filter(b => String(b.dia || "").trim().toUpperCase() === diaSem && bloqueTieneHorarioYProfesor(b));

  const tieneTeo = bloques.some(b => !esBloqueEdFisica(b) && String(b.modalidad || "").toUpperCase() !== "TALLER" && !b.esTaller);
  const tieneTal = bloques.some(b => !esBloqueEdFisica(b) && (String(b.modalidad || "").toUpperCase() === "TALLER" || Boolean(b.esTaller)));
  const tieneEF = bloques.some(b => esBloqueEdFisica(b));

  // Regla actual de la escuela: siempre 0.50 (DOBLE), salvo triple turno (Teoría + Taller + Ed. Física = 0.33)
  if (tieneTeo && tieneTal && tieneEF) {
    selMod.value = "TRIPLE";
  } else {
    selMod.value = "DOBLE";
  }
}

function cargarParteGuardadoSiExiste() {
  asistenciaActual = {};
  materiasSinProfesorActual = [];
  (estado.estudiantes || []).forEach(est => { asistenciaActual[est.filaHoja] = "P"; });

  const fechaBuscada = formatearFechaInput();
  const turnoBuscado = (document.getElementById("asistTurnoGrupo")?.value || "").split("|")[0].trim();
  const banner = document.getElementById("bannerEstadoParte");
  const selEstDia = document.getElementById("asistEstadoDia");
  const inpObs = document.getElementById("asistObs");

  const registroExistente = (estado.historialAsistencias || []).find(item => {
    const fItem = normalizarFechaDDMMYYYY(item.fecha);
    const tItem = String(item.turnoGrupo || "").trim();
    return fItem === fechaBuscada && tItem === turnoBuscado;
  });

  if (!registroExistente) {
    if (selEstDia) selEstDia.value = "NORMAL";
    if (inpObs) inpObs.value = "";
    autoseleccionarModalidadDia(fechaBuscada);
    if (banner) {
      banner.className = "edit-mode-banner new-entry";
      banner.textContent = `🆕 Parte nuevo para ${fechaBuscada} (${turnoBuscado}).`;
    }
    return false;
  }

  const selMod = document.getElementById("asistModalidad");
  if (selMod && registroExistente.valorAusencia) {
    const vAus = Number(registroExistente.valorAusencia);
    if (vAus === 0.33) selMod.value = "TRIPLE";
    else if (vAus === 1) selMod.value = "SIMPLE";
    else if (vAus === 0.5) selMod.value = "DOBLE";
  }

  let estDiaGuardado = registroExistente.estadoDia || "NORMAL";
  const textoAus = String(registroExistente.nominaAusentes || "");
  if (estDiaGuardado === "NORMAL" && textoAus.indexOf("[SIN ACTIVIDAD:") === 0) {
    const mMotivo = textoAus.match(/\[SIN ACTIVIDAD:\s*([^—\]]+)/i);
    const txtMot = mMotivo ? mMotivo[1].trim().toLowerCase() : "";
    if (txtMot.indexOf("docente") !== -1) estDiaGuardado = "SIN_DOCENTES";
    else if (txtMot.indexOf("suspens") !== -1) estDiaGuardado = "SUSPENSION";
    else if (txtMot.indexOf("feriado") !== -1 || txtMot.indexOf("asueto") !== -1) estDiaGuardado = "FERIADO";
    else if (txtMot.indexOf("paro") !== -1) estDiaGuardado = "PARO";
    else if (txtMot.indexOf("jornada") !== -1) estDiaGuardado = "JORNADA";
    else estDiaGuardado = "SUSPENSION";
  }
  if (selEstDia) selEstDia.value = estDiaGuardado;

  if (Array.isArray(registroExistente.materiasSinProfesor)) {
    materiasSinProfesorActual = [...registroExistente.materiasSinProfesor];
  }

  if (estDiaGuardado === "NORMAL" && textoAus && textoAus.toLowerCase() !== "sin ausentes") {
    textoAus.split("|").map(s => s.trim()).forEach(itemStr => {
      const esJust = itemStr.indexOf("[J]") !== -1;
      const limpioItem = itemStr.replace(/\[J\]/gi, "").trim();
      marcarEstudianteDesdeTextoHistorial(limpioItem, esJust ? "J" : "A");
    });
  }

  let textoTar = String(registroExistente.nominaTardes || "");
  let obsGuardada = "";
  if (textoTar.indexOf("| Obs:") !== -1) {
    const divObs = textoTar.split("| Obs:");
    textoTar = divObs[0].trim();
    obsGuardada = (divObs[1] || "")
      .replace(/\s*\[ValAus:[0-9.]+\]/g, "")
      .replace(/\s*\[EstDia:[A-Z_]+\]/g, "")
      .replace(/\s*\[SinProf:[^\]]+\]/g, "")
      .trim();
  }
  if (inpObs) inpObs.value = obsGuardada;

  if (estDiaGuardado === "NORMAL" && textoTar && textoTar.toLowerCase() !== "sin tardes" && textoTar.toLowerCase() !== "sin actividad") {
    textoTar.split("|").map(s => s.trim()).forEach(itemStr => marcarEstudianteDesdeTextoHistorial(itemStr, "T"));
  }

  if (banner) {
    banner.className = "edit-mode-banner saved";
    const extraEstado = estDiaGuardado !== "NORMAL" ? ` — [${obtenerEtiquetaMotivoDia(estDiaGuardado)}]` : "";
    const extraSinProf = materiasSinProfesorActual.length > 0 ? ` — [Sin Prof: ${materiasSinProfesorActual.join(", ")}]` : "";
    banner.textContent = `📌 Viendo parte guardado del ${fechaBuscada} (${turnoBuscado})${extraEstado}${extraSinProf}.`;
  }
  return true;
}

function marcarEstudianteDesdeTextoHistorial(itemStr, letraEstado) {
  if (!itemStr) return;
  const matchOrden = itemStr.match(/^(\d+)\.\s*(.+)$/);
  const limpios = (estado.estudiantes || []);

  if (matchOrden) {
    const numOrd = String(matchOrden[1]).trim();
    const restoNombre = matchOrden[2].replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
    let encontrado = limpios.find(e => String(e.orden).trim() === numOrd && e.nombre.trim().toLowerCase() === restoNombre) ||
                     limpios.find(e => String(e.orden).trim() === numOrd) ||
                     limpios.find(e => e.nombre.trim().toLowerCase() === restoNombre);
    if (encontrado) {
      asistenciaActual[encontrado.filaHoja] = letraEstado;
      return;
    }
  }

  const itemLower = itemStr.toLowerCase();
  const porNombre = limpios.find(e => e.nombre && itemLower.indexOf(e.nombre.trim().toLowerCase()) !== -1);
  if (porNombre) asistenciaActual[porNombre.filaHoja] = letraEstado;
}

function cargarParteDesdeFilaHistorial(indexHist) {
  const item = (estado.historialAsistencias || [])[indexHist];
  if (!item) return;

  const fechaNorm = normalizarFechaDDMMYYYY(item.fecha);
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(fechaNorm)) {
    const [dd, mm, yyyy] = fechaNorm.split("/");
    document.getElementById("asistFecha").value = `${yyyy}-${mm}-${dd}`;
    sincronizarMesDesdeFecha();
  }

  actualizarOpcionesTurnoGrupo(String(item.turnoGrupo || "").trim());
  const selTurno = document.getElementById("asistTurnoGrupo");
  const opcionMatch = [...selTurno.options].find(o => o.value.split("|")[0].trim() === String(item.turnoGrupo || "").trim());
  if (opcionMatch) selTurno.value = opcionMatch.value;

  cargarParteGuardadoSiExiste();
  renderListaAsistencia();
  if (typeof cambiarSubTabAsistencia === "function") cambiarSubTabAsistencia("tomar");
  window.scrollTo({ top: 0, behavior: "smooth" });
  mostrarToast(`📂 Parte del ${fechaNorm} cargado`);
}

function guardarPreceptorLocal() {
  localStorage.setItem("eest2_preceptor", document.getElementById("asistPreceptor").value);
  actualizarVistaPreviaWA();
}

async function alternarEstadoTachado(filaHoja) {
  const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(filaHoja));
  if (!est) return;

  const estabaTachado = esEstudianteTachado(est);
  const nuevoEstado = estabaTachado ? "Activo" : "Tachado en lista";
  if (!confirm(`¿${estabaTachado ? "Reactivar" : "Tachar"} a ${est.orden}. ${est.nombre}?`)) return;

  try {
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: "actualizarCelda", curso: estado.cursoActual, filaHoja: est.filaHoja, columnaHoja: 4, valor: nuevoEstado })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    est.estado = nuevoEstado;
    renderListaAsistencia();
    renderTablaAcumuladoInasistencias();
    renderVistaMateria();
    renderVistaAlumno();
    renderTablaCompleta();
    mostrarToast(`✅ ${est.nombre}: ${nuevoEstado}`);
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

async function editarDatosEstudiante(filaHoja) {
  const puedeEd = (typeof esPreceptorEnCursoActual === "function" && esPreceptorEnCursoActual()) ||
                  (typeof tieneRolActual === "function" && tieneRolActual("SECRETARIA"));
  if (!puedeEd) {
    mostrarToast("⚠️ Solo el preceptor/a a cargo del curso o Secretaría puede editar este estudiante.", 4000);
    return;
  }
  const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(filaHoja));
  if (!est) return;

  const nuevoOrdenRaw = prompt("N° de Orden en la lista:", est.orden);
  if (nuevoOrdenRaw === null) return;
  const nuevoOrdenNum = parseInt(String(nuevoOrdenRaw).trim(), 10);
  const nuevoOrden = (!isNaN(nuevoOrdenNum) && nuevoOrdenNum > 0) ? nuevoOrdenNum : String(nuevoOrdenRaw).trim();
  if (!nuevoOrden) {
    mostrarToast("⚠️ El N° de orden no puede quedar vacío");
    return;
  }

  const nuevoNombreRaw = prompt("Apellido y Nombre:", est.nombre);
  if (nuevoNombreRaw === null) return;
  const nuevoNombre = nuevoNombreRaw.replace(/^\d+[\.\-\)]\s*/, "").trim().toUpperCase();
  if (!nuevoNombre) {
    mostrarToast("⚠️ El nombre no puede quedar vacío");
    return;
  }

  const claveNueva = normalizarClaveNombreAlumno(nuevoNombre);
  const duplicado = (estado.estudiantes || []).find(
    e => e.filaHoja !== Number(filaHoja) && normalizarClaveNombreAlumno(e.nombre) === claveNueva
  );
  if (duplicado) {
    mostrarToast(`⚠️ Ya existe "${duplicado.orden}. ${duplicado.nombre}" en la lista.`, 4500);
    return;
  }

  const grpActualNorm = typeof normalizarGrupoLetra === "function" ? normalizarGrupoLetra(est.grupo) : (est.grupo || "SIN ASIGNAR");
  const nuevoGrupoRaw = prompt("Grupo por letra (Ej: A, E, GRUPO A, o dejar SIN ASIGNAR):", grpActualNorm);
  if (nuevoGrupoRaw === null) return;
  const nuevoGrupo = typeof normalizarGrupoLetra === "function" ? normalizarGrupoLetra(nuevoGrupoRaw) : nuevoGrupoRaw.trim().toUpperCase();

  try {
    mostrarToast("⏳ Actualizando datos del estudiante...");
    await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: "actualizarCelda", curso: estado.cursoActual, filaHoja: est.filaHoja, columnaHoja: 1, valor: nuevoOrden })
    });
    await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: "actualizarCelda", curso: estado.cursoActual, filaHoja: est.filaHoja, columnaHoja: 2, valor: nuevoNombre })
    });
    await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: "actualizarCelda", curso: estado.cursoActual, filaHoja: est.filaHoja, columnaHoja: 3, valor: nuevoGrupo.trim() })
    });

    est.orden = nuevoOrden;
    est.nombre = nuevoNombre;
    est.grupo = nuevoGrupo.trim();
    ordenarEstudiantesPorNumero(estado.estudiantes);
    aplicarDatosRecibidos(estado, true);
    mostrarToast(`✅ Actualizado: ${est.orden}. ${est.nombre}`);
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

async function eliminarEstudianteDeMatricula(filaHoja) {
  const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(filaHoja));
  if (!est || !confirm(`⚠️ ¿Eliminar definitivamente a "${est.orden}. ${est.nombre}"?`)) return;

  const deseaRenumerar = confirm(
    `¿Querés renumerar automáticamente los N° de Orden (1, 2, 3...) después de eliminar a ${est.nombre} para que no queden números salteados?`
  );

  try {
    mostrarToast("⏳ Eliminando estudiante...");
    for (let col = 1; col <= 4; col++) {
      await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ accion: "actualizarCelda", curso: estado.cursoActual, filaHoja: est.filaHoja, columnaHoja: col, valor: "" })
      });
    }
    estado.estudiantes = (estado.estudiantes || []).filter(e => e.filaHoja !== Number(filaHoja));
    delete asistenciaActual[filaHoja];

    if (deseaRenumerar && estado.estudiantes.length > 0) {
      await renumerarOrdenEstudiantesCurso(true);
    } else {
      aplicarDatosRecibidos(estado, true);
      mostrarToast("🗑️ Estudiante eliminado");
    }
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

async function renumerarOrdenEstudiantesCurso(silencioso = false) {
  const lista = estado.estudiantes || [];
  if (lista.length === 0) {
    mostrarToast("No hay estudiantes en el curso.");
    return;
  }

  const vistos = new Map();
  const duplicados = [];
  lista.forEach(est => {
    const clave = normalizarClaveNombreAlumno(est.nombre);
    if (!clave) return;
    if (vistos.has(clave)) {
      duplicados.push({ repetido: est, original: vistos.get(clave) });
    } else {
      vistos.set(clave, est);
    }
  });

  if (!silencioso) {
    let msgConfirm = `🔢 ¿Querés corregir y renumerar los N° de Orden de toda la lista de 1 a ${lista.length - duplicados.length}?`;
    if (duplicados.length > 0) {
      msgConfirm += `\n\n🧹 Además se detectaron ${duplicados.length} estudiante(s) duplicado(s) que serán unificados automáticamente conservando su último grupo asignado.`;
    }
    if (!confirm(msgConfirm)) return;
  }

  try {
    mostrarToast("⏳ Corrigiendo numeración y sincronizando...");

    const respLote = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "renumerarEstudiantes",
        curso: estado.cursoActual
      })
    });
    const jsonLote = await respLote.json();
    if (!jsonLote.ok) throw new Error(jsonLote.error);

    aplicarDatosRecibidos(jsonLote.data, true);
    mostrarToast(`✅ Numeración corregida (1 a ${estado.estudiantes.length})`);
  } catch (err) {
    mostrarToast("⚠️ Error al renumerar: " + err.message, 4000);
  }
}

function actualizarOpcionesTurnoGrupo(turnoForzado = "") {
  const sel = document.getElementById("asistTurnoGrupo");
  if (!sel) return;
  const valorPrevio = sel.value;
  const gruposSet = new Set();
  (estado.estudiantes || []).forEach(e => {
    if (e.grupo && (typeof esGrupoSinAsignar !== "function" || !esGrupoSinAsignar(e.grupo))) {
      gruposSet.add(typeof normalizarGrupoLetra === "function" ? normalizarGrupoLetra(e.grupo) : e.grupo.trim().toUpperCase());
    }
  });

  const todasOpciones = [
    { label: "TM - Teoría (Curso Completo)", value: "TM - Teoría|ALL" },
    { label: "TT - Teoría (Curso Completo)", value: "TT - Teoría|ALL" },
    { label: "TV - Teoría (Curso Completo)", value: "TV - Teoría|ALL" },
    { label: "Educación Física (Curso Completo)", value: "Educación Física|ALL" }
  ];

  gruposSet.forEach(g => {
    todasOpciones.push({ label: `TM Taller - Solo ${g}`, value: `TM Taller (${g})|${g}` });
    todasOpciones.push({ label: `TT Taller - Solo ${g}`, value: `TT Taller (${g})|${g}` });
    todasOpciones.push({ label: `TV Taller - Solo ${g}`, value: `TV Taller (${g})|${g}` });
  });

  const bloquesConfig = (estado.horarioParte && estado.horarioParte.bloques) || [];
  const fechaStr = formatearFechaInput();
  const diaSem = obtenerDiaSemanaDesdeFechaDDMMYYYY(fechaStr);
  const areaPR = typeof obtenerAreaPreceptorEnCursoActual === "function" ? obtenerAreaPreceptorEnCursoActual() : "AMBOS";

  let opcionesFinales = todasOpciones;

  if (bloquesConfig.length > 0 && fechaStr) {
    opcionesFinales = todasOpciones.filter(o => {
      const turnoBase = o.value.split("|")[0].trim();
      return obtenerBloquesDelDiaYTurno(fechaStr, turnoBase, true).length > 0;
    });
  }

  // Filtrar estrictamente según el área configurada del Preceptor en este curso (Teoría vs Taller)
  if (typeof turnoPermitidoParaAreaPreceptor === "function" && (areaPR === "TEORIA" || areaPR === "TALLER")) {
    opcionesFinales = opcionesFinales.filter(o => {
      const turnoBase = o.value.split("|")[0].trim();
      return turnoPermitidoParaAreaPreceptor(turnoBase, areaPR);
    });
  }

  if (turnoForzado) {
    const yaEsta = opcionesFinales.some(o => o.value.split("|")[0].trim() === turnoForzado);
    if (!yaEsta) {
      const permitidoHist = typeof turnoPermitidoParaAreaPreceptor !== "function" || turnoPermitidoParaAreaPreceptor(turnoForzado, areaPR);
      const sufijo = permitidoHist ? " (Histórico)" : " (🔒 Solo lectura — otra área)";
      const matchOrig = todasOpciones.find(o => o.value.split("|")[0].trim() === turnoForzado);
      if (matchOrig) {
        opcionesFinales.push({ label: `${matchOrig.label}${sufijo}`, value: matchOrig.value });
      } else {
        opcionesFinales.push({ label: `${turnoForzado}${sufijo}`, value: `${turnoForzado}|ALL` });
      }
    }
  }

  sel.innerHTML = "";

  if (opcionesFinales.length === 0) {
    const optVacio = document.createElement("option");
    optVacio.value = "SIN_CLASES|NONE";
    const txtArea = areaPR === "TALLER" ? " de Taller" : (areaPR === "TEORIA" ? " de Teoría" : "");
    optVacio.textContent = `Sin turnos${txtArea} programados (${diaSem || "este día"})`;
    sel.appendChild(optVacio);
    sel.value = "SIN_CLASES|NONE";
    return;
  }

  opcionesFinales.forEach(o => {
    const opt = document.createElement("option");
    opt.value = o.value;
    opt.textContent = o.label;
    sel.appendChild(opt);
  });

  if ([...sel.options].some(o => o.value === valorPrevio)) {
    sel.value = valorPrevio;
  } else {
    sel.selectedIndex = 0;
  }
}

function obtenerEstudiantesFiltradosAsistencia() {
  const filtroVal = document.getElementById("asistTurnoGrupo")?.value || "TT - Teoría|ALL";
  const grupoFiltro = filtroVal.split("|")[1] || "ALL";
  if (grupoFiltro === "NONE") return [];

  return (estado.estudiantes || []).filter(est => {
    if (esEstudianteTachado(est)) return false;
    if (grupoFiltro === "ALL") return true;
    return est.grupo.toLowerCase() === grupoFiltro.toLowerCase();
  });
}

function obtenerEstudiantesTachadosDelFiltro() {
  const filtroVal = document.getElementById("asistTurnoGrupo")?.value || "TT - Teoría|ALL";
  const grupoFiltro = filtroVal.split("|")[1] || "ALL";

  return (estado.estudiantes || []).filter(est => {
    if (!esEstudianteTachado(est)) return false;
    if (grupoFiltro === "ALL") return true;
    return est.grupo.toLowerCase() === grupoFiltro.toLowerCase();
  });
}

function obtenerValorAusenciaActual() {
  const mod = document.getElementById("asistModalidad")?.value || "DOBLE";
  if (mod === "TRIPLE") return 0.33;
  if (mod === "SIMPLE") return 1.0;
  return 0.5;
}

function obtenerEstadoAprobadasDelDiaEstudiante(est, bloquesDiaTurno) {
  const res = { totalProgramadas: 0, aprobadas: [], todasAprobadas: false };
  if (!est || !Array.isArray(bloquesDiaTurno) || bloquesDiaTurno.length === 0) return res;

  const grpAluNorm = normalizarLetraGrupo(est.grupo);
  const matsDelDia = [];

  bloquesDiaTurno.forEach(b => {
    if (!b || !b.materia) return;
    const nomMat = String(b.materia || "").trim();
    if (!nomMat) return;
    const esTalB = !esBloqueEdFisica(b) && (String(b.modalidad || "").toUpperCase() === "TALLER" || Boolean(b.esTaller));
    if (esTalB) {
      const grpB = normalizarLetraGrupo(b.grupo);
      if (grpB !== "ALL" && grpAluNorm !== "ALL" && grpB !== grpAluNorm) return;
    }
    if (!matsDelDia.some(m => materiasCoincidenNombre(m, nomMat))) {
      matsDelDia.push(nomMat);
    }
  });

  res.totalProgramadas = matsDelDia.length;
  if (matsDelDia.length === 0) return res;

  const matsPlanilla = (estado.materias || []).filter(m => !m.esResumenTallerCB);

  matsDelDia.forEach(nomMatHorario => {
    const matObj = matsPlanilla.find(m => materiasCoincidenNombre(m.nombre, nomMatHorario));
    if (!matObj) return;
    const notasMat = (est.notas && est.notas[matObj.indice]) || {};
    const finStr = String(notasMat.final || calcularCalificacionFinalMateria(notasMat) || "").trim();
    const finNum = parsearNotaNumerica(finStr);
    if (!isNaN(finNum) && finNum >= 4) {
      const nombreLimpio = quitarPrefijoGenericoMateria(matObj.nombre);
      const nombreCorto = matObj.esSubTallerCB ? abreviarSubModuloTallerCB(matObj.nombre) : nombreLimpio;
      res.aprobadas.push({
        nombre: nombreLimpio,
        nombreCorto: nombreCorto,
        nota: finStr
      });
    }
  });

  res.todasAprobadas = res.totalProgramadas > 0 && res.aprobadas.length === res.totalProgramadas;
  return res;
}

function obtenerNivelColorInasistencias(totalRaw) {
  const tot = Number(totalRaw) || 0;
  if (tot >= 28) {
    return {
      nivel: "ROJO_28",
      claseCelda: "faltas-rojo",
      claseBadge: "badge-danger",
      colorHex: "#dc2626",
      textoBadge: `🚨 Acum: ${tot} (Rige 75%)`,
      textoAnillo: "🚨 Límite 28 alcanzado (Rige 75% por materia)"
    };
  }
  if (tot >= 25) {
    return {
      nivel: "ROJO_25",
      claseCelda: "faltas-rojo",
      claseBadge: "badge-danger",
      colorHex: "#dc2626",
      textoBadge: `🚨 Acum: ${tot} (Cerca de 28)`,
      textoAnillo: "🚨 A 3 o menos faltas del límite de 28"
    };
  }
  if (tot >= 20) {
    return {
      nivel: "NARANJA",
      claseCelda: "faltas-naranja",
      claseBadge: "badge-orange",
      colorHex: "#ea580c",
      textoBadge: `⚠️ Acum: ${tot} (Citar 20)`,
      textoAnillo: "⚠️ Alerta 20 inasistencias (2° Citación)"
    };
  }
  if (tot >= 10) {
    return {
      nivel: "AMARILLO",
      claseCelda: "faltas-amarillo",
      claseBadge: "badge-warn",
      colorHex: "#ca8a04",
      textoBadge: `🔔 Acum: ${tot} (Citar 10)`,
      textoAnillo: "🔔 Alerta 10 inasistencias (1° Citación)"
    };
  }
  return {
    nivel: "VERDE",
    claseCelda: "faltas-verde",
    claseBadge: "badge-ok",
    colorHex: "#16a34a",
    textoBadge: `Acum: ${tot}`,
    textoAnillo: "En regla (< 10 faltas)"
  };
}

function renderListaAsistencia() {
  const cont = document.getElementById("listaAsistenciaContainer");
  const contTachados = document.getElementById("contenedorTachadosAsistencia");
  if (!cont || !contTachados) return;

  renderAsistenciaDocenteDia();

  const lista = obtenerEstudiantesFiltradosAsistencia();
  const listaTachados = obtenerEstudiantesTachadosDelFiltro();
  const valAus = obtenerValorAusenciaActual();
  const estadoDia = obtenerEstadoDiaActual();
  const selMod = document.getElementById("asistModalidad");
  if (selMod) selMod.disabled = (estadoDia !== "NORMAL");

  let p = 0, a = 0, j = 0, t = 0;
  const turnoSelVal = document.getElementById("asistTurnoGrupo")?.value || "";
  const turnoSelNombre = turnoSelVal.split("|")[0].trim();
  const sinClasesHoy = turnoSelVal === "SIN_CLASES|NONE";
  const areaPRAct = typeof obtenerAreaPreceptorEnCursoActual === "function" ? obtenerAreaPreceptorEnCursoActual() : "AMBOS";
  const turnoBloqueadoPorArea = !sinClasesHoy && typeof turnoPermitidoParaAreaPreceptor === "function" && !turnoPermitidoParaAreaPreceptor(turnoSelNombre, areaPRAct);

  const bannerArea = document.getElementById("bannerAreaPreceptorAsist");
  if (bannerArea) {
    const esPRSolo = typeof tieneRolActual === "function" && tieneRolActual("PRECEPTOR") && !tieneAlgunRolActual(["ADMIN", "DIRECTIVO", "JEFE_PR"]);
    if (esPRSolo) {
      bannerArea.style.display = "block";
      if (turnoBloqueadoPorArea) {
        const lblArea = areaPRAct === "TALLER" ? "🔧 Solo Taller" : "📘 Solo Teoría";
        bannerArea.innerHTML = `<div style="background:#fef2f2; border:1.5px solid #fca5a5; color:#991b1b; border-radius:8px; padding:8px 11px; font-size:12px; font-weight:700; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
          <span>🔒 Este parte pertenece a otra área. Tu cargo en este curso está configurado como <b>${lblArea}</b> (solo lectura, no se puede sobrescribir).</span>
          <button type="button" class="btn-outline" style="padding:3px 8px; font-size:11px;" onclick="abrirModalMisAsignaciones()">⚙️ Cambiar área</button>
        </div>`;
      } else if (!areaPRAct) {
        bannerArea.innerHTML = `<div style="background:#fffbeb; border:1.5px solid #fcd34d; color:#92400e; border-radius:8px; padding:8px 11px; font-size:12px; font-weight:700; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
          <span>⚠️ Todavía no definiste si en este curso sos Preceptor/a de <b>Teoría</b>, <b>Taller</b> o <b>Ambos</b>.</span>
          <button type="button" class="btn-outline" style="padding:4px 9px; font-size:11.5px; border-color:#d97706; color:#92400e;" onclick="abrirModalMisAsignaciones()">⚙️ Elegir Teoría / Taller</button>
        </div>`;
      } else {
        const lblArea = areaPRAct === "TALLER" ? "🔧 Solo Taller" : (areaPRAct === "TEORIA" ? "📘 Solo Teoría (y Ed. Física)" : "📋 Teoría y Taller (Ambos)");
        bannerArea.innerHTML = `<div style="background:#f0fdf4; border:1px solid #86efac; color:#166534; border-radius:8px; padding:6px 10px; font-size:11.5px; font-weight:700; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
          <span>🏷️ Tu área en este curso: <b>${lblArea}</b></span>
          <button type="button" class="btn-outline" style="padding:3px 8px; font-size:11px; border-color:#86efac; color:#15803d;" onclick="abrirModalMisAsignaciones()">⚙️ Cambiar</button>
        </div>`;
      }
    } else {
      bannerArea.style.display = "none";
      bannerArea.innerHTML = "";
    }
  }

  const btnGuardarAsist = document.getElementById("btnSoloGuardarAsistencia");
  if (btnGuardarAsist && btnGuardarAsist.textContent.indexOf("Guardando") === -1) {
    btnGuardarAsist.disabled = sinClasesHoy || turnoBloqueadoPorArea;
  }

  if (sinClasesHoy) {
    const diaSem = obtenerDiaSemanaDesdeFechaDDMMYYYY(formatearFechaInput()) || "este día";
    cont.innerHTML = `
      <div class="no-activity-card">
        <strong>📅 ${diaSem} — Sin turnos con clases programadas</strong>
        <p>No hay bloques con horario y docente asignado en <b>Horarios Parte</b> para este día.<br>
        <button type="button" class="btn-outline" style="margin-top:8px;" onclick="abrirModalConfigHorario()">🗓️ Configurar Horarios Parte</button></p>
      </div>
    `;
  } else if (estadoDia !== "NORMAL") {
    const etiquetaMotivo = obtenerEtiquetaMotivoDia(estadoDia);
    cont.innerHTML = `
      <div class="no-activity-card">
        <strong>📌 Turno marcado como: ${etiquetaMotivo}</strong>
        <p>En este estado los estudiantes no asisten y <u>no se computan inasistencias (0.00)</u> en la planilla mensual.<br>
        Tocá <b>"Guardar Asistencia"</b> para dejar registrado el parte del día en el historial (y si querés, <b>"Enviar por WhatsApp"</b>).</p>
      </div>
    `;
  } else {
    const fechaAsistActual = formatearFechaInput();
    const bloquesDiaTurnoAsist = obtenerBloquesDelDiaYTurno(fechaAsistActual, turnoSelNombre, false);
    let html = "";
    lista.forEach(est => {
      const estadoAlu = asistenciaActual[est.filaHoja] || "P";
      if (estadoAlu === "P") p++;
      else if (estadoAlu === "A") a++;
      else if (estadoAlu === "J") j++;
      else if (estadoAlu === "T") t++;

      const totalAnual = (est.inasistencias && est.inasistencias.total) ? est.inasistencias.total : 0;
      const semFaltas = obtenerNivelColorInasistencias(totalAnual);
      const claseBadgeFaltas = semFaltas.claseBadge;
      const textoAlerta = semFaltas.textoBadge;

      const infoAprobDia = obtenerEstadoAprobadasDelDiaEstudiante(est, bloquesDiaTurnoAsist);
      let badgeAprobDiaHTML = "";
      if (infoAprobDia.aprobadas.length > 0) {
        const detTooltip = infoAprobDia.aprobadas.map(x => `${x.nombre} (${x.nota})`).join(" · ");
        const detLista = infoAprobDia.aprobadas.map(x => `${x.nombreCorto} (${x.nota})`).join(", ");
        if (infoAprobDia.todasAprobadas) {
          const txtBadge = infoAprobDia.totalProgramadas === 1
            ? `🎓 Aprobada hoy: ${detLista}`
            : `🎓 Aprobó todas hoy (${infoAprobDia.aprobadas.length}/${infoAprobDia.totalProgramadas}): ${detLista}`;
          badgeAprobDiaHTML = `<div class="asist-aprob-dia-wrap"><span class="badge badge-aprob-dia-all" title="${escHtml(detTooltip)}">${escHtml(txtBadge)}</span></div>`;
        } else {
          badgeAprobDiaHTML = `<div class="asist-aprob-dia-wrap"><span class="badge badge-aprob-dia-parcial" title="${escHtml(detTooltip)}">🎓 Ya aprobó hoy: ${escHtml(detLista)}</span></div>`;
        }
      }

      html += `
        <div class="asist-student-row status-${estadoAlu} ${infoAprobDia.todasAprobadas ? 'asist-row-aprob-all' : ''}">
          <div class="stu-info">
            <div class="stu-name">${est.orden}. ${est.nombre}</div>
            <div class="stu-meta">
              ${(typeof esGrupoSinAsignar === "function" && esGrupoSinAsignar(est.grupo))
                ? `<select class="sel-grupo-inline" title="Asignar grupo" onchange="asignarGrupoRapidoEstudiante(${est.filaHoja}, this.value)">${generarOpcionesGruposHTML("SIN ASIGNAR")}</select>`
                : `<span class="badge badge-grp">${typeof normalizarGrupoLetra === "function" ? normalizarGrupoLetra(est.grupo) : est.grupo}</span>`
              }
              <span class="badge ${claseBadgeFaltas}">${textoAlerta}</span>
            </div>
            ${badgeAprobDiaHTML}
            <div class="stu-actions-inline">
              ${totalAnual >= 10 ? `<button type="button" class="btn-outline btn-stu-mini" onclick="prepararActaDesdeAlumno(${est.filaHoja}, 'INASISTENCIAS')">📄 Acta</button>` : ""}
              <button type="button" class="btn-outline btn-stu-mini" title="Editar N° de Orden, Nombre o Grupo" onclick="editarDatosEstudiante(${est.filaHoja})">✏️ Editar</button>
              <button type="button" class="btn-outline btn-stu-mini" title="Tachar en lista" onclick="alternarEstadoTachado(${est.filaHoja})">🚫</button>
            </div>
          </div>
          <div class="pat-btn-group">
            <button type="button" class="pat-btn ${estadoAlu === 'P' ? 'active-P' : ''}" title="Presente (0)" onclick="cambiarEstadoAsistencia(${est.filaHoja}, 'P')">P<small>0</small></button>
            <button type="button" class="pat-btn ${estadoAlu === 'A' ? 'active-A' : ''}" title="Ausente (+${valAus})" onclick="cambiarEstadoAsistencia(${est.filaHoja}, 'A')">A<small>+${valAus}</small></button>
            <button type="button" class="pat-btn ${estadoAlu === 'J' ? 'active-J' : ''}" title="Ausente Justificado (No computa falta)" onclick="cambiarEstadoAsistencia(${est.filaHoja}, 'J')">J<small>0</small></button>
            <button type="button" class="pat-btn ${estadoAlu === 'T' ? 'active-T' : ''}" title="Tarde (+0.25)" onclick="cambiarEstadoAsistencia(${est.filaHoja}, 'T')">T<small>+0.25</small></button>
          </div>
        </div>
      `;
    });

    cont.innerHTML = html || `<p style="padding:12px; color:#64748b;">No hay estudiantes activos.</p>`;
  }

  if (listaTachados.length > 0) {
    let htmlTach = `<div class="tachados-box"><div class="tachados-title"><span>🚫 Tachados (${listaTachados.length})</span></div>`;
    listaTachados.forEach(est => {
      htmlTach += `
        <div class="tachado-item">
          <div><span class="stu-name tachado-text">${est.orden}. ${est.nombre}</span>${(typeof formatearBadgeMovimientoEstudiante === "function" && formatearBadgeMovimientoEstudiante(est)) ? `<div style="margin-top:3px;">${formatearBadgeMovimientoEstudiante(est)}</div>` : ""}</div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn-outline" style="padding:4px 8px; font-size:11px;" onclick="editarDatosEstudiante(${est.filaHoja})">✏️ Editar</button>
            <button type="button" class="btn-success-outline" onclick="alternarEstadoTachado(${est.filaHoja})">✅ Activar</button>
            <button type="button" class="btn-danger-outline" onclick="eliminarEstudianteDeMatricula(${est.filaHoja})">🗑️</button>
          </div>
        </div>`;
    });
    htmlTach += `</div>`;
    contTachados.innerHTML = htmlTach;
  } else {
    contTachados.innerHTML = "";
  }

  document.getElementById("countMat").textContent = lista.length;
  document.getElementById("countP").textContent = p;
  document.getElementById("countA").textContent = a;
  const elCountJ = document.getElementById("countJ");
  if (elCountJ) elCountJ.textContent = j;
  document.getElementById("countT").textContent = t;

  actualizarResumenOpcionesAsistencia();
  actualizarVistaPreviaWA();
}

function cambiarEstadoAsistencia(filaHoja, nuevoEstado) {
  asistenciaActual[filaHoja] = nuevoEstado;
  renderListaAsistencia();
}

function marcarTodosPresentes() {
  const selEstDia = document.getElementById("asistEstadoDia");
  if (selEstDia && selEstDia.value !== "NORMAL") selEstDia.value = "NORMAL";
  obtenerEstudiantesFiltradosAsistencia().forEach(est => { asistenciaActual[est.filaHoja] = "P"; });
  renderListaAsistencia();
}

function formatearFechaInput() {
  const raw = document.getElementById("asistFecha")?.value;
  if (!raw) return "";
  const [yyyy, mm, dd] = raw.split("-");
  return `${dd}/${mm}/${yyyy}`;
}

function construirMensajeWhatsApp() {
  const lista = obtenerEstudiantesFiltradosAsistencia();
  const fechaStr = formatearFechaInput();
  const turnoRaw = (document.getElementById("asistTurnoGrupo")?.value || "").split("|")[0];
  const valAus = obtenerValorAusenciaActual();
  const estadoDia = obtenerEstadoDiaActual();
  const preceptor = document.getElementById("asistPreceptor")?.value.trim() || "Preceptoría";
  const obs = document.getElementById("asistObs")?.value.trim() || "";
  const cursoLimpio = (estado.cursoActual || "").replace(/_/g, " ");

  if (estadoDia !== "NORMAL") {
    const motivoTexto = obtenerEtiquetaMotivoDia(estadoDia);
    const lineasSinAct = [
      `📋 *PARTE DIARIO DE ASISTENCIA - EEST N°2*`,
      `🏫 *Curso:* ${cursoLimpio} | *Turno:* ${turnoRaw}`,
      `📅 *Fecha:* ${fechaStr}`,
      ``,
      `📌 *ESTADO DEL TURNO:* *${motivoTexto.toUpperCase()}*`,
      `ℹ️ _Sin dictado de clases en este turno. No se computan inasistencias (0.00)._`
    ];
    if (obs) lineasSinAct.push(``, `📝 *Observaciones:* ${obs}`);
    lineasSinAct.push(``, `✍️ *Preceptor/a:* ${preceptor}`);
    return lineasSinAct.join("\n");
  }

  const ausentes = [], justificados = [], tardes = [];
  let presentesCount = 0;

  lista.forEach(est => {
    const st = asistenciaActual[est.filaHoja] || "P";
    if (st === "P") presentesCount++;
    else if (st === "A") ausentes.push(`• ${formatearEstudianteParaWhatsApp(est)}`);
    else if (st === "J") justificados.push(`• ${formatearEstudianteParaWhatsApp(est)}`);
    else if (st === "T") tardes.push(`• ${formatearEstudianteParaWhatsApp(est)}`);
  });

  const totalNoAsistieron = ausentes.length + justificados.length;

  let lineas = [
    `📋 *PARTE DIARIO DE ASISTENCIA - EEST N°2*`,
    `🏫 *Curso:* ${cursoLimpio} | *Turno:* ${turnoRaw}`,
    `📅 *Fecha:* ${fechaStr} (Aus: ${valAus} | Justif: 0 | Tarde: 0.25)`,
    ``,
    `👥 *En lista:* ${lista.length} | ✅ *Presentes:* ${presentesCount} | ❌ *Ausentes:* ${totalNoAsistieron}${justificados.length > 0 ? ` (${justificados.length} Justif.)` : ""} | ⏰ *Tardes:* ${tardes.length}`
  ];

  if (ausentes.length > 0) {
    lineas.push(``, `❌ *Ausentes (+${valAus}):*`, ...ausentes);
  }
  if (justificados.length > 0) {
    lineas.push(``, `📄 *Ausentes Justificados (0 - No computa):*`, ...justificados);
  }
  if (ausentes.length === 0 && justificados.length === 0) {
    lineas.push(``, `✅ *Sin ausentes en este turno.*`);
  }

  if (tardes.length > 0) lineas.push(``, `⏰ *Llegadas Tarde (+0.25):*`, ...tardes);
  if (materiasSinProfesorActual.length > 0) {
    lineas.push(``, `👩‍🏫 *Sin Profesor en:* ${materiasSinProfesorActual.join(", ")}`);
  }
  if (obs) lineas.push(``, `📌 *Observaciones:* ${obs}`);
  lineas.push(``, `✍️ *Preceptor/a:* ${preceptor}`);
  return lineas.join("\n");
}

function actualizarVistaPreviaWA() {
  const box = document.getElementById("waPreviewBox");
  if (box) box.textContent = construirMensajeWhatsApp();
}

function abrirWhatsAppBusinessDirecto(textoForzado, telefonoOpcional) {
  const texto = textoForzado || construirMensajeWhatsApp();
  const encoded = encodeURIComponent(texto);
  const ua = navigator.userAgent || "";
  const esAndroid = /Android/i.test(ua);
  const esIOS = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const telLimpio = String(telefonoOpcional || "").replace(/\D/g, "");
  const paqueteAndroid = (preferenciaAppWA === "PERSONAL") ? "com.whatsapp" : "com.whatsapp.w4b";

  if (telLimpio) {
    const numFull = telLimpio.startsWith("54") ? telLimpio : "549" + telLimpio;
    const urlWebPhone = `https://wa.me/${numFull}?text=${encoded}`;
    if (esAndroid) {
      window.location.href = `intent://send?phone=${numFull}&text=${encoded}#Intent;scheme=whatsapp;package=${paqueteAndroid};S.browser_fallback_url=${encodeURIComponent(urlWebPhone)};end`;
    } else if (esIOS) {
      window.location.href = urlWebPhone;
    } else {
      window.open(urlWebPhone, "_blank");
    }
    return;
  }

  const urlWebGeneral = `https://wa.me/?text=${encoded}`;
  if (esAndroid) {
    window.location.href = `intent://send?text=${encoded}#Intent;scheme=whatsapp;package=${paqueteAndroid};S.browser_fallback_url=${encodeURIComponent(urlWebGeneral)};end`;
  } else if (esIOS) {
    window.location.href = urlWebGeneral;
  } else {
    window.open(urlWebGeneral, "_blank");
  }
}

async function copiarPartePortapapeles() {
  try {
    await navigator.clipboard.writeText(construirMensajeWhatsApp());
    mostrarToast("📋 Parte copiado");
  } catch (e) {
    mostrarToast("No se pudo copiar");
  }
}

function obtenerColoresCeldaCanvas(valor) {
  const v = String(valor === undefined || valor === null ? "" : valor).trim().toUpperCase();
  if (!v || v === "-") return { bg: "#ffffff", fg: "#64748b", bold: false };
  if (v === "TEA") return { bg: "#dbeafe", fg: "#1d4ed8", bold: true };
  if (v === "TEP") return { bg: "#dcfce7", fg: "#15803d", bold: true };
  if (v === "TED" || v === "AUS") return { bg: "#fee2e2", fg: "#dc2626", bold: true };
  if (v === "CI") return { bg: "#fef3c7", fg: "#b45309", bold: true };
  const num = parseFloat(v.replace(",", "."));
  if (!isNaN(num)) {
    if (num >= 1 && num <= 3) return { bg: "#fee2e2", fg: "#dc2626", bold: true };
    if (num >= 4 && num < 7) return { bg: "#dcfce7", fg: "#15803d", bold: true };
    if (num >= 7 && num <= 10) return { bg: "#dbeafe", fg: "#1d4ed8", bold: true };
  }
  return { bg: "#ffffff", fg: "#0f172a", bold: true };
}

function envolverTextoCanvas(ctx, texto, maxWidth) {
  const palabras = String(texto || "").split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [""];
  const lineas = [];
  let actual = palabras[0];
  for (let i = 1; i < palabras.length; i++) {
    const prueba = actual + " " + palabras[i];
    if (ctx.measureText(prueba).width <= maxWidth) {
      actual = prueba;
    } else {
      lineas.push(actual);
      actual = palabras[i];
    }
  }
  lineas.push(actual);
  return lineas;
}

function truncarTextoCanvas(ctx, texto, maxWidth) {
  const str = String(texto || "");
  if (ctx.measureText(str).width <= maxWidth) return str;
  let s = str;
  while (s.length > 3 && ctx.measureText(s + "…").width > maxWidth) {
    s = s.slice(0, -1);
  }
  return s + "…";
}

let _compartiendoImagenEnCurso = false;

function canvasABlobPNGSync(canvas) {
  const dataUrl = canvas.toDataURL("image/png");
  const partes = dataUrl.split(",");
  const binStr = atob(partes[1]);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: "image/png" });
}

function canvasABlobPNG(canvas) {
  try {
    return Promise.resolve(canvasABlobPNGSync(canvas));
  } catch (e) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("No se pudo generar la imagen PNG"));
      }, "image/png");
    });
  }
}

async function compartirODescargarImagenPNG(blob, nombreArchivo, titulo, textoAcomp) {
  if (_compartiendoImagenEnCurso) return false;
  _compartiendoImagenEnCurso = true;
  try {
    const file = new File([blob], nombreArchivo, { type: "image/png" });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: titulo,
          text: textoAcomp || ""
        });
        return true;
      } catch (err) {
        if (err && (err.name === "AbortError" || err.name === "InvalidStateError")) {
          return false;
        }
      }
    }

    let copiadoPortapapeles = false;
    if (navigator.clipboard && window.ClipboardItem) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        copiadoPortapapeles = true;
      } catch (e) {}
    }

    const urlObj = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = urlObj;
    a.download = nombreArchivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(urlObj), 4000);

    mostrarToast(
      copiadoPortapapeles
        ? "🖼️ Imagen descargada y copiada (pegala con Ctrl+V en WhatsApp)"
        : "🖼️ Imagen descargada. Adjuntala en WhatsApp.",
      4200
    );
    return true;
  } finally {
    setTimeout(() => { _compartiendoImagenEnCurso = false; }, 350);
  }
}

async function compartirODescargarImagenesPNG(itemsArr, titulo, textoAcomp) {
  if (!Array.isArray(itemsArr) || itemsArr.length === 0) return false;
  if (itemsArr.length === 1) {
    return compartirODescargarImagenPNG(itemsArr[0].blob, itemsArr[0].nombreArchivo, titulo, textoAcomp);
  }
  if (_compartiendoImagenEnCurso) return false;
  _compartiendoImagenEnCurso = true;
  try {
    const files = itemsArr.map(it => new File([it.blob], it.nombreArchivo, { type: "image/png" }));
    if (navigator.canShare && navigator.canShare({ files })) {
      try {
        await navigator.share({
          files,
          title: titulo,
          text: textoAcomp || ""
        });
        return true;
      } catch (err) {
        if (err && (err.name === "AbortError" || err.name === "InvalidStateError")) {
          return false;
        }
      }
    }

    for (let i = 0; i < itemsArr.length; i++) {
      const it = itemsArr[i];
      const urlObj = URL.createObjectURL(it.blob);
      const a = document.createElement("a");
      a.href = urlObj;
      a.download = it.nombreArchivo;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(urlObj), 5000);
      if (i < itemsArr.length - 1) {
        await new Promise(r => setTimeout(r, 240));
      }
    }
    mostrarToast(`🖼️ Se descargaron ${itemsArr.length} imágenes de la Planilla (Rindex completo).`, 4500);
    return true;
  } finally {
    setTimeout(() => { _compartiendoImagenEnCurso = false; }, 350);
  }
}

function obtenerMetadatosEncabezadoImpresion(grupoEspecifico = "") {
  const curso = (estado.cursoActual || "Curso").replace(/_/g, " ");
  const cicloNum = estado.cicloActual || String(new Date().getFullYear());
  const ciclo = `Ciclo Lectivo ${cicloNum}`;
  let grupoTaller = "";
  if (grupoEspecifico) {
    const gNorm = typeof normalizarGrupoLetra === "function" ? normalizarGrupoLetra(grupoEspecifico) : String(grupoEspecifico).trim().toUpperCase();
    if (gNorm && gNorm !== "SIN ASIGNAR") grupoTaller = gNorm;
  } else {
    const grpsSet = new Set();
    (estado.estudiantes || []).forEach(e => {
      if (!esEstudianteTachado(e) && e.grupo && (typeof esGrupoSinAsignar !== "function" || !esGrupoSinAsignar(e.grupo))) {
        grpsSet.add(typeof normalizarGrupoLetra === "function" ? normalizarGrupoLetra(e.grupo) : e.grupo.trim().toUpperCase());
      }
    });
    const grpsOrdenados = Array.from(grpsSet).sort(compararNombresGrupoAlfabeticamente);
    if (grpsOrdenados.length > 0) {
      grupoTaller = grpsOrdenados.join(" / ");
    }
  }
  return { curso, ciclo, cicloNum, grupoTaller };
}

function configurarPaginaImpresionA4(orientacion = "portrait", margen = "8mm") {
  let dynStyle = document.getElementById("dynamicPrintPageStyle");
  if (!dynStyle) {
    dynStyle = document.createElement("style");
    dynStyle.id = "dynamicPrintPageStyle";
    document.head.appendChild(dynStyle);
  }
  const orient = orientacion === "landscape" ? "landscape" : "portrait";
  const dims = orient === "landscape" ? "297mm 210mm" : "210mm 297mm";
  dynStyle.textContent = `@page { size: ${dims}; size: A4 ${orient}; margin: ${margen}; }`;
  return dynStyle;
}

function generarImagenParteDiarioBlobSync() {
  const lista = obtenerEstudiantesFiltradosAsistencia();
  const fechaStr = formatearFechaInput();
  const turnoRaw = (document.getElementById("asistTurnoGrupo")?.value || "").split("|")[0].trim();
  const valAus = obtenerValorAusenciaActual();
  const estadoDia = obtenerEstadoDiaActual();
  const preceptor = document.getElementById("asistPreceptor")?.value.trim() || "Preceptoría";
  const obs = document.getElementById("asistObs")?.value.trim() || "";
  const cursoLimpio = (estado.cursoActual || "").replace(/_/g, " ");

  const ausentes = [], justificados = [], tardes = [];
  let presentesCount = 0;

  if (estadoDia === "NORMAL") {
    lista.forEach(est => {
      const st = asistenciaActual[est.filaHoja] || "P";
      if (st === "P") presentesCount++;
      else if (st === "A") ausentes.push(formatearEstudianteParaWhatsApp(est));
      else if (st === "J") justificados.push(formatearEstudianteParaWhatsApp(est));
      else if (st === "T") tardes.push(formatearEstudianteParaWhatsApp(est));
    });
  }

  const W = 820;
  const PAD = 20;
  const CW = W - PAD * 2;
  const SCALE = 1.6;

  const tmp = document.createElement("canvas");
  const mctx = tmp.getContext("2d");

  const calcularFilasChips = (items) => {
    if (!items || items.length === 0) return 0;
    const cols = 3;
    return Math.ceil(items.length / cols);
  };

  let H = PAD;
  H += 56; // header
  H += 10;

  if (estadoDia !== "NORMAL") {
    H += 68;
  } else {
    H += 56; // KPI bar
    H += 12;
    if (ausentes.length > 0) H += 24 + calcularFilasChips(ausentes) * 30 + 10;
    if (justificados.length > 0) H += 24 + calcularFilasChips(justificados) * 30 + 10;
    if (ausentes.length === 0 && justificados.length === 0) H += 34;
    if (tardes.length > 0) H += 24 + calcularFilasChips(tardes) * 30 + 10;
    if (materiasSinProfesorActual.length > 0) {
      mctx.font = "bold 12.5px Arial, sans-serif";
      const lSin = envolverTextoCanvas(mctx, "Sin Profesor en: " + materiasSinProfesorActual.join(", "), CW - 20);
      H += lSin.length * 18 + 16;
    }
  }

  let lineasObs = [];
  if (obs) {
    mctx.font = "12.5px Arial, sans-serif";
    lineasObs = envolverTextoCanvas(mctx, "Observaciones: " + obs, CW - 20);
    H += lineasObs.length * 18 + 16;
  }

  H += 36; // footer
  H += PAD;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Borde exterior limpio
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(PAD - 8, PAD - 8, CW + 16, H - (PAD - 8) * 2);

  let y = PAD;

  const imgEscudo = typeof obtenerEscudoCanvasSync === "function"
    ? obtenerEscudoCanvasSync()
    : null;

  // Encabezado institucional
  ctx.fillStyle = "#1e3a8a";
  ctx.fillRect(PAD, y, CW, 52);
  if (typeof dibujarEscudoHeaderCanvas === "function") {
    dibujarEscudoHeaderCanvas(ctx, PAD + 8, y + 6, 40, imgEscudo, true);
  }
  const xTitPD = imgEscudo ? (PAD + 56) : (PAD + 12);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px Arial, sans-serif";
  ctx.fillText(truncarTextoCanvas(ctx, 'E.E.S.T. N° 2 "PBRO. MANUEL DE SAN GINÉS" — SAN FERNANDO', CW - 205), xTitPD, y + 21);
  const cicloPDTxt = estado.cicloActual ? ` · Ciclo ${estado.cicloActual}` : "";
  ctx.font = "bold 11.5px Arial, sans-serif";
  ctx.fillStyle = "#bfdbfe";
  ctx.fillText(truncarTextoCanvas(ctx, `PARTE DIARIO  |  ${cursoLimpio}${cicloPDTxt} — ${turnoRaw}`, CW - 240), xTitPD, y + 40);

  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px Arial, sans-serif";
  ctx.fillText(`Fecha: ${fechaStr}`, PAD + CW - 12, y + 21);
  ctx.font = "11px Arial, sans-serif";
  ctx.fillStyle = "#dbeafe";
  ctx.fillText(estadoDia === "NORMAL" ? `Aus: ${valAus} | Justif: 0 | Tarde: 0.25` : "Sin cómputo de faltas", PAD + CW - 12, y + 40);
  ctx.textAlign = "left";
  y += 62;

  if (estadoDia !== "NORMAL") {
    const motivoTexto = obtenerEtiquetaMotivoDia(estadoDia).toUpperCase();
    ctx.fillStyle = "#fffbeb";
    ctx.fillRect(PAD, y, CW, 58);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(PAD, y, CW, 58);
    ctx.fillStyle = "#b45309";
    ctx.font = "bold 15px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`ESTADO DEL TURNO: ${motivoTexto}`, W / 2, y + 25);
    ctx.font = "12px Arial, sans-serif";
    ctx.fillStyle = "#78350f";
    ctx.fillText("Sin dictado de clases en este turno. No se computan inasistencias (0.00).", W / 2, y + 45);
    ctx.textAlign = "left";
    y += 68;
  } else {
    // Barra KPI de 5 columnas
    const kpis = [
      { lbl: "EN LISTA", val: lista.length, bg: "#e2e8f0", fg: "#1e293b" },
      { lbl: "PRESENTES (P)", val: presentesCount, bg: "#dcfce7", fg: "#15803d" },
      { lbl: "AUSENTES (A)", val: ausentes.length, bg: "#fee2e2", fg: "#b91c1c" },
      { lbl: "JUSTIF. (J)", val: justificados.length, bg: "#ede9fe", fg: "#6d28d9" },
      { lbl: "TARDES (T)", val: tardes.length, bg: "#fef3c7", fg: "#b45309" }
    ];
    const gap = 8;
    const kw = (CW - gap * 4) / 5;
    kpis.forEach((k, idx) => {
      const kx = PAD + idx * (kw + gap);
      ctx.fillStyle = k.bg;
      ctx.fillRect(kx, y, kw, 50);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.strokeRect(kx, y, kw, 50);
      ctx.fillStyle = k.fg;
      ctx.textAlign = "center";
      ctx.font = "bold 20px Arial, sans-serif";
      ctx.fillText(String(k.val), kx + kw / 2, y + 27);
      ctx.font = "bold 9.5px Arial, sans-serif";
      ctx.fillText(k.lbl, kx + kw / 2, y + 43);
    });
    ctx.textAlign = "left";
    y += 62;

    const dibujarSeccionChips = (titulo, items, bg, border, fg) => {
      if (!items || items.length === 0) return;
      ctx.fillStyle = fg;
      ctx.font = "bold 12px Arial, sans-serif";
      ctx.fillText(titulo, PAD, y + 14);
      y += 22;

      const cols = 3;
      const cgap = 8;
      const chipW = (CW - cgap * (cols - 1)) / cols;
      items.forEach((txt, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = PAD + col * (chipW + cgap);
        const cy = y + row * 30;
        ctx.fillStyle = bg;
        ctx.fillRect(cx, cy, chipW, 24);
        ctx.strokeStyle = border;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx, cy, chipW, 24);
        ctx.fillStyle = fg;
        ctx.font = "bold 11.5px Arial, sans-serif";
        ctx.fillText(truncarTextoCanvas(ctx, txt, chipW - 14), cx + 8, cy + 16);
      });
      y += Math.ceil(items.length / cols) * 30 + 10;
    };

    if (ausentes.length > 0) {
      dibujarSeccionChips(`AUSENTES (+${valAus}) — Identificados por N° de Orden:`, ausentes, "#fff1f2", "#fca5a5", "#991b1b");
    }
    if (justificados.length > 0) {
      dibujarSeccionChips("AUSENTES JUSTIFICADOS (0 — No computa):", justificados, "#f5f3ff", "#c4b5fd", "#6d28d9");
    }
    if (ausentes.length === 0 && justificados.length === 0) {
      ctx.fillStyle = "#f0fdf4";
      ctx.fillRect(PAD, y, CW, 26);
      ctx.strokeStyle = "#86efac";
      ctx.strokeRect(PAD, y, CW, 26);
      ctx.fillStyle = "#15803d";
      ctx.font = "bold 12px Arial, sans-serif";
      ctx.fillText("Sin ausentes registrados en este turno.", PAD + 10, y + 17);
      y += 34;
    }
    if (tardes.length > 0) {
      dibujarSeccionChips("LLEGADAS TARDE (+0.25):", tardes, "#fffbeb", "#fcd34d", "#b45309");
    }
    if (materiasSinProfesorActual.length > 0) {
      ctx.font = "bold 12px Arial, sans-serif";
      const lSin = envolverTextoCanvas(ctx, "Sin Profesor en: " + materiasSinProfesorActual.join(", "), CW - 20);
      const bh = lSin.length * 18 + 10;
      ctx.fillStyle = "#fef2f2";
      ctx.fillRect(PAD, y, CW, bh);
      ctx.strokeStyle = "#fca5a5";
      ctx.strokeRect(PAD, y, CW, bh);
      ctx.fillStyle = "#b91c1c";
      lSin.forEach((ln, idx) => ctx.fillText(ln, PAD + 10, y + 17 + idx * 18));
      y += bh + 8;
    }
  }

  if (lineasObs.length > 0) {
    const bh = lineasObs.length * 18 + 10;
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(PAD, y, CW, bh);
    ctx.strokeStyle = "#cbd5e1";
    ctx.strokeRect(PAD, y, CW, bh);
    ctx.fillStyle = "#1e293b";
    ctx.font = "12px Arial, sans-serif";
    lineasObs.forEach((ln, idx) => ctx.fillText(ln, PAD + 10, y + 17 + idx * 18));
    y += bh + 8;
  }

  // Pie de parte
  ctx.strokeStyle = "#cbd5e1";
  ctx.beginPath();
  ctx.moveTo(PAD, y + 4);
  ctx.lineTo(PAD + CW, y + 4);
  ctx.stroke();

  ctx.fillStyle = "#334155";
  ctx.font = "bold 11.5px Arial, sans-serif";
  ctx.fillText(`Preceptor/a: ${preceptor}`, PAD, y + 22);
  ctx.textAlign = "right";
  ctx.font = "10.5px Arial, sans-serif";
  ctx.fillStyle = "#64748b";
  ctx.fillText("E.E.S.T. N° 2 San Fernando — Parte Diario Digital", PAD + CW, y + 22);
  ctx.textAlign = "left";

  if (typeof dibujarMarcaAguaEscudoCanvas === "function") {
    dibujarMarcaAguaEscudoCanvas(ctx, W, H, imgEscudo, PAD + 60, 0.055);
  }

  return canvasABlobPNGSync(canvas);
}

async function enviarParteImagenWhatsApp() {
  try {
    const blob = generarImagenParteDiarioBlobSync();
    const fechaTxt = formatearFechaInput();
    const fechaSlug = (fechaTxt || "parte").replace(/\//g, "-");
    const cursoSlug = (estado.cursoActual || "curso").replace(/\s+/g, "_");
    const turnoRaw = (document.getElementById("asistTurnoGrupo")?.value || "").split("|")[0].trim();
    const turnoValido = turnoRaw && turnoRaw !== "SIN_CLASES" ? turnoRaw : "";
    const turnoSlug = turnoValido
      ? "_" + turnoValido.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "")
      : "";
    const nombreArchivo = `Parte_${cursoSlug}${turnoSlug}_${fechaSlug}.png`;
    const titulo = turnoValido
      ? `Parte Diario ${cursoSlug.replace(/_/g, " ")} — ${turnoValido} (${fechaTxt})`
      : `Parte Diario ${cursoSlug.replace(/_/g, " ")} (${fechaTxt})`;
    await compartirODescargarImagenPNG(blob, nombreArchivo, titulo, titulo);
  } catch (err) {
    mostrarToast("⚠️ Error al generar imagen: " + err.message, 4000);
  }
}

function generarImagenInformeAlumnoBlobSync(est) {
  const hoy = new Date();
  const fechaHoy = `${String(hoy.getDate()).padStart(2, "0")}/${String(hoy.getMonth() + 1).padStart(2, "0")}/${hoy.getFullYear()}`;
  const cursoLimpio = (estado.cursoActual || "").replace(/_/g, " ");
  const preceptor = document.getElementById("asistPreceptor")?.value.trim() || "Preceptoría";
  const totFaltas = (est.inasistencias && est.inasistencias.total) || 0;
  const resumenMeses = obtenerResumenMensualAbreviado(est) || "Sin inasistencias";
  const fechasHist = obtenerFechasInasistenciasEstudiante(est);
  const fechasTeoFinal = combinarFechasDetectadasYExtra(fechasHist.teoria, configInformeAlumno.fechasExtraTeo);
  const fechasTalFinal = combinarFechasDetectadasYExtra(fechasHist.taller, configInformeAlumno.fechasExtraTal);
  const etiquetaAmbito = configInformeAlumno.ambito === "TALLER" ? "SOLO TALLER" : (configInformeAlumno.ambito === "TEORIA" ? "SOLO TEORÍA" : "TEORÍA + TALLER");
  const materiasFiltradas = obtenerMateriasOrdenadasVisualmente().filter(m => materiaCumpleFiltroInforme(m));
  const pendActivas = obtenerPendientesDeEstudiante(est).filter(p => p.estado !== "ACREDITADA");
  const notaOpc = (configInformeAlumno.notaAdicional || "").trim();

  const W = 940;
  const PAD = 18;
  const CW = W - PAD * 2;
  const SCALE = 1.6;

  const tmp = document.createElement("canvas");
  const mctx = tmp.getContext("2d");
  mctx.font = "11.5px Arial, sans-serif";

  const infoLines = [];
  infoLines.push(...envolverTextoCanvas(mctx, `Inasistencias por mes: ${resumenMeses}`, CW - 16));
  if (configInformeAlumno.ambito === "TODO" || configInformeAlumno.ambito === "TEORIA") {
    infoLines.push(...envolverTextoCanvas(mctx, `Días Aus./Tarde (Teoría): ${fechasTeoFinal.length > 0 ? fechasTeoFinal.join(", ") : "Ninguno"}`, CW - 16));
  }
  if (configInformeAlumno.ambito === "TODO" || configInformeAlumno.ambito === "TALLER") {
    infoLines.push(...envolverTextoCanvas(mctx, `Días Aus./Tarde (Taller): ${fechasTalFinal.length > 0 ? fechasTalFinal.join(", ") : "Ninguno"}`, CW - 16));
  }
  if (pendActivas.length > 0) {
    const txtP = pendActivas.map(p => `${p.materia} (${p.anioOrigen || "Ant."})`).join(" | ");
    infoLines.push(...envolverTextoCanvas(mctx, `Pendientes Años Ant. (${pendActivas.length}/${TOPE_MATERIAS_PENDIENTES}): ${txtP}`, CW - 16));
  }

  const matsIntensificar = obtenerMateriasAIntensificarInforme(est, materiasFiltradas);
  let intLines = [];
  if (matsIntensificar.length > 0) {
    mctx.font = "bold 11.5px Arial, sans-serif";
    const txtInt = matsIntensificar.map(m => `${m.nombre} (${m.detalle})`).join(", ");
    intLines = envolverTextoCanvas(mctx, `Debe intensificar (${matsIntensificar.length}): ${txtInt}.`, CW - 16);
    mctx.font = "11.5px Arial, sans-serif";
  }

  let notaLines = [];
  if (notaOpc) {
    notaLines = envolverTextoCanvas(mctx, `Nota: ${notaOpc}`, CW - 16);
  }

  const infoBoxH = infoLines.length * 16 + 12;
  const ROW_H = 24;
  const HDR_H = 24;
  const tableH = HDR_H + Math.max(1, materiasFiltradas.length) * ROW_H;
  const intBoxH = intLines.length > 0 ? (intLines.length * 16 + 12 + 8) : 0;
  const notaBoxH = notaLines.length > 0 ? (notaLines.length * 16 + 12 + 8) : 0;

  const H = PAD + 44 + 8 + 30 + 8 + infoBoxH + 8 + tableH + 8 + intBoxH + notaBoxH + 28 + PAD;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Marco exterior ajustado al contenido
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1.6;
  ctx.strokeRect(PAD - 8, PAD - 8, CW + 16, H - (PAD - 8) * 2);

  let y = PAD;

  const imgEscudo = typeof obtenerEscudoCanvasSync === "function"
    ? obtenerEscudoCanvasSync()
    : null;

  // Encabezado
  if (typeof dibujarEscudoHeaderCanvas === "function") {
    dibujarEscudoHeaderCanvas(ctx, PAD, y + 1, 36, imgEscudo, false);
  }
  const xTitInf = imgEscudo ? (PAD + 44) : PAD;
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 14.5px Arial, sans-serif";
  ctx.fillText('E.E.S.T. N° 2 "PBRO. MANUEL DE SAN GINÉS" — SAN FERNANDO', xTitInf, y + 16);
  ctx.fillStyle = "#334155";
  ctx.font = "bold 11px Arial, sans-serif";
  ctx.fillText(`COMUNICADO ACADÉMICO Y DE ASISTENCIA (${etiquetaAmbito})`, xTitInf, y + 33);

  const metaInf = obtenerMetadatosEncabezadoImpresion(est.grupo);
  ctx.textAlign = "right";
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 11px Arial, sans-serif";
  ctx.fillText(`Fecha: ${fechaHoy}  ·  ${metaInf.ciclo}`, PAD + CW, y + 16);
  ctx.fillText(`Curso: ${metaInf.curso}${metaInf.grupoTaller ? "  ·  " + metaInf.grupoTaller : ""}`, PAD + CW, y + 33);
  ctx.textAlign = "left";

  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD, y + 41);
  ctx.lineTo(PAD + CW, y + 41);
  ctx.stroke();
  y += 50;

  // Franja del estudiante
  ctx.fillStyle = "#f0f4f8";
  ctx.fillRect(PAD, y, CW, 28);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1;
  ctx.strokeRect(PAD, y, CW, 28);

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 12px Arial, sans-serif";
  ctx.fillText(`ESTUDIANTE: ${est.orden}. ${est.nombre}`, PAD + 8, y + 18);
  ctx.font = "bold 11.5px Arial, sans-serif";
  ctx.fillText(`DNI: ${est.dni || "-"}`, PAD + 440, y + 18);
  ctx.fillText(`GRUPO: ${est.grupo || "-"}`, PAD + 590, y + 18);
  ctx.textAlign = "right";
  ctx.fillStyle = obtenerNivelColorInasistencias(totFaltas).colorHex;
  ctx.fillText(`TOTAL INASISTENCIAS: ${totFaltas}`, PAD + CW - 8, y + 18);
  ctx.textAlign = "left";
  y += 36;

  // Caja de inasistencias y fechas
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(PAD, y, CW, infoBoxH);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1;
  ctx.strokeRect(PAD, y, CW, infoBoxH);

  ctx.fillStyle = "#111827";
  ctx.font = "11.5px Arial, sans-serif";
  infoLines.forEach((ln, idx) => {
    ctx.fillText(ln, PAD + 8, y + 16 + idx * 16);
  });
  y += infoBoxH + 8;

  // Tabla de calificaciones
  const cols = [
    { label: "MATERIA", w: 280, align: "left", key: "_mat" },
    { label: "ÁREA", w: 72, align: "center", key: "_area" },
    { label: "1° Val.", w: 69, align: "center", key: "val1" },
    { label: "1°C", w: 69, align: "center", key: "cal1" },
    { label: "2° Val.", w: 69, align: "center", key: "val2" },
    { label: "2°C", w: 69, align: "center", key: "cal2" },
    { label: "Int. 1°C", w: 69, align: "center", key: "int1" },
    { label: "Dic.", w: 69, align: "center", key: "intDic" },
    { label: "Feb.", w: 69, align: "center", key: "intFeb" },
    { label: "Final", w: 69, align: "center", key: "final" }
  ];

  // Encabezado tabla
  let cx = PAD;
  cols.forEach(c => {
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(cx, y, c.w, HDR_H);
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx, y, c.w, HDR_H);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 11px Arial, sans-serif";
    if (c.align === "left") {
      ctx.fillText(c.label, cx + 6, y + 16);
    } else {
      ctx.textAlign = "center";
      ctx.fillText(c.label, cx + c.w / 2, y + 16);
      ctx.textAlign = "left";
    }
    cx += c.w;
  });
  y += HDR_H;

  // Filas de materias
  materiasFiltradas.forEach(mat => {
    const esTal = esMateriaDeTaller(mat);
    const notasMat = (est.notas && est.notas[mat.indice]) || {};
    cx = PAD;

    cols.forEach(c => {
      let texto = "-";
      let estilo = { bg: "#ffffff", fg: "#0f172a", bold: false };

      if (c.key === "_mat") {
        texto = limpiarNombreMateria(mat.nombre);
        estilo = { bg: "#ffffff", fg: "#0f172a", bold: true };
      } else if (c.key === "_area") {
        texto = esTal ? "Taller" : "Teoría";
        estilo = { bg: esTal ? "#eff6ff" : "#ffffff", fg: esTal ? "#0d47a1" : "#1e293b", bold: true };
      } else {
        const val = String(notasMat[c.key] || "").trim();
        if (c.key === "final" && !val && evaluarEstadoIntensificacionMateria(notasMat).debeIntensificar) {
          texto = "Intensif.";
          estilo = { bg: "#fef3c7", fg: "#b45309", bold: true };
        } else {
          texto = val || "-";
          estilo = obtenerColoresCeldaCanvas(val);
        }
      }

      ctx.fillStyle = estilo.bg;
      ctx.fillRect(cx, y, c.w, ROW_H);
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 0.8;
      ctx.strokeRect(cx, y, c.w, ROW_H);

      ctx.fillStyle = estilo.fg;
      ctx.font = `${estilo.bold ? "bold " : ""}11px Arial, sans-serif`;
      if (c.align === "left") {
        ctx.fillText(truncarTextoCanvas(ctx, texto, c.w - 10), cx + 6, y + 16);
      } else {
        ctx.textAlign = "center";
        ctx.fillText(texto, cx + c.w / 2, y + 16);
        ctx.textAlign = "left";
      }
      cx += c.w;
    });
    y += ROW_H;
  });

  y += 8;

  if (intLines.length > 0) {
    const bh = intLines.length * 16 + 12;
    ctx.fillStyle = "#fffbeb";
    ctx.fillRect(PAD, y, CW, bh);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1.1;
    ctx.strokeRect(PAD, y, CW, bh);
    ctx.fillStyle = "#92400e";
    ctx.font = "bold 11.5px Arial, sans-serif";
    intLines.forEach((ln, idx) => ctx.fillText(ln, PAD + 8, y + 16 + idx * 16));
    y += bh + 8;
  }

  if (notaLines.length > 0) {
    const bh = notaLines.length * 16 + 12;
    ctx.fillStyle = "#fffbeb";
    ctx.fillRect(PAD, y, CW, bh);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1;
    ctx.strokeRect(PAD, y, CW, bh);
    ctx.fillStyle = "#78350f";
    ctx.font = "bold 11.5px Arial, sans-serif";
    notaLines.forEach((ln, idx) => ctx.fillText(ln, PAD + 8, y + 16 + idx * 16));
    y += bh + 8;
  }

  // Pie de informe
  ctx.fillStyle = "#334155";
  ctx.font = "bold 11px Arial, sans-serif";
  ctx.fillText(`Preceptor/a: ${preceptor}`, PAD, y + 16);
  ctx.textAlign = "right";
  ctx.font = "italic 11px Arial, sans-serif";
  ctx.fillStyle = "#475569";
  ctx.fillText("Se solicita confirmar recepción del informe. Muchas gracias.", PAD + CW, y + 16);
  ctx.textAlign = "left";

  if (typeof dibujarMarcaAguaEscudoCanvas === "function") {
    dibujarMarcaAguaEscudoCanvas(ctx, W, H, imgEscudo, PAD + 50, 0.05);
  }

  return canvasABlobPNGSync(canvas);
}

async function enviarInformeAlumnoImagenWhatsApp() {
  const filaSel = parseInt(document.getElementById("alumnoSelect")?.value || "0", 10);
  const est = (estado.estudiantes || []).find(e => e.filaHoja === filaSel) || (estado.estudiantes || [])[0];
  if (!est) return;
  try {
    const blob = generarImagenInformeAlumnoBlobSync(est);
    const nomSlug = String(est.nombre || "estudiante").replace(/[^A-Za-z0-9]+/g, "_").slice(0, 28);
    const nombreArchivo = `Informe_${est.orden}_${nomSlug}.png`;
    const titulo = `Informe Académico — ${est.nombre}`;
    await compartirODescargarImagenPNG(blob, nombreArchivo, titulo, `E.E.S.T. N° 2 — Informe de ${est.nombre}`);
  } catch (err) {
    mostrarToast("⚠️ Error al generar imagen: " + err.message, 4000);
  }
}

async function guardarAsistenciaEnSheets(abrirWspDespues = false) {
  const btn = document.getElementById("btnSoloGuardarAsistencia");
  const turnoValCheck = document.getElementById("asistTurnoGrupo")?.value || "";
  if (turnoValCheck === "SIN_CLASES|NONE") {
    return mostrarToast("No hay clases programadas para este día");
  }
  const turnoNomCheck = turnoValCheck.split("|")[0].trim();
  const areaPRCheck = typeof obtenerAreaPreceptorEnCursoActual === "function" ? obtenerAreaPreceptorEnCursoActual() : "AMBOS";
  if (typeof turnoPermitidoParaAreaPreceptor === "function" && !turnoPermitidoParaAreaPreceptor(turnoNomCheck, areaPRCheck)) {
    const lblA = areaPRCheck === "TALLER" ? "Solo Taller" : "Solo Teoría";
    return mostrarToast(`🔒 Bloqueado: en este curso tu cargo es ${lblA}. No podés guardar asistencia en "${turnoNomCheck}".`, 4800);
  }
  const lista = obtenerEstudiantesFiltradosAsistencia();
  if (lista.length === 0) return mostrarToast("No hay alumnos activos");

  const estadoDia = obtenerEstadoDiaActual();
  const motivoDiaTexto = obtenerEtiquetaMotivoDia(estadoDia);
  const mensajeCongelado = construirMensajeWhatsApp();
  const seleccionCongelada = { ...asistenciaActual };
  const sinProfCongelado = [...materiasSinProfesorActual];

  const payload = {
    accion: "registrarAsistencia",
    curso: estado.cursoActual,
    fechaFormateada: formatearFechaInput(),
    mes: document.getElementById("asistMes").value,
    turnoGrupo: document.getElementById("asistTurnoGrupo").value.split("|")[0],
    modalidadDia: document.getElementById("asistModalidad").value,
    estadoDia: estadoDia,
    motivoDiaTexto: motivoDiaTexto,
    materiasSinProfesor: sinProfCongelado,
    preceptor: document.getElementById("asistPreceptor").value.trim(),
    observaciones: document.getElementById("asistObs").value.trim(),
    registros: lista.map(est => ({
      filaHoja: est.filaHoja,
      orden: est.orden,
      nombre: est.nombre,
      grupo: est.grupo,
      estadoAsistencia: (estadoDia === "NORMAL") ? (seleccionCongelada[est.filaHoja] || "P") : "P"
    }))
  };

  try {
    if (btn) {
      btn.disabled = true;
      btn.textContent = "⏳ Guardando...";
    }
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    asistenciaActual = seleccionCongelada;
    materiasSinProfesorActual = sinProfCongelado;
    aplicarDatosRecibidos(json.data, true);
    mostrarToast("✅ Asistencia guardada");
    if (abrirWspDespues) {
      abrirWhatsAppBusinessDirecto(mensajeCongelado);
    }
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "💾 Guardar Asistencia";
    }
  }
}

async function guardarYEnviarWhatsAppBusiness() {
  return guardarAsistenciaEnSheets(true);
}

function renderTablaAcumuladoInasistencias() {
  const cont = document.getElementById("tablaAcumuladoInasistencias");
  if (!cont) return;
  if (!estado.columnasInasistencias) {
    cont.innerHTML = `<p style="padding:10px; color:#64748b;">Sin columnas de inasistencias configuradas.</p>`;
    return;
  }
  let html = `<table class="app-table"><thead><tr><th>Ord</th><th>Estudiante</th><th>Grp</th>`;
  MESES_LISTA.forEach(m => { html += `<th>${m.slice(0, 3)}</th>`; });
  html += `<th>Total</th><th>Acción</th></tr></thead><tbody>`;

  (estado.estudiantes || []).forEach(est => {
    if (esEstudianteTachado(est)) return;
    const tot = (est.inasistencias && est.inasistencias.total) || 0;
    const clTot = obtenerNivelColorInasistencias(tot).claseCelda;
    html += `<tr><td>${est.orden}</td><td class="td-left">${est.nombre}</td><td>${est.grupo}</td>`;
    MESES_LISTA.forEach(m => {
      const val = (est.inasistencias && est.inasistencias.meses && est.inasistencias.meses[m]) || 0;
      html += `<td>${val > 0 ? val : "-"}</td>`;
    });
    html += `<td class="${clTot}"><strong>${tot}</strong></td>`;
    html += `<td><button type="button" class="btn-outline" style="padding:2px 6px; font-size:10.5px;" onclick="prepararActaDesdeAlumno(${est.filaHoja}, 'INASISTENCIAS')">📄 Acta</button></td></tr>`;
  });
  html += `</tbody></table>`;
  cont.innerHTML = html;
  actualizarBadgePlanillaIntensificacion();
  if (window._planillaSubTabActual === "intensificacion") {
    renderResumenIntensificacionCurso();
  }
}

function renderHistorialAsistencias() {
  const cont = document.getElementById("tablaHistorialPartes");
  const selFiltro = document.getElementById("filtroHistorialTurno");
  if (!cont || !selFiltro) return;
  const hist = estado.historialAsistencias || [];

  const valorActual = selFiltro.value || "ALL";
  const turnosUnicos = [...new Set(hist.map(h => h.turnoGrupo).filter(Boolean))];
  selFiltro.innerHTML = `<option value="ALL">Todos</option>`;
  turnosUnicos.forEach(t => {
    const opt = document.createElement("option");
    opt.value = t;
    opt.textContent = t;
    if (t === valorActual) opt.selected = true;
    selFiltro.appendChild(opt);
  });

  if (hist.length === 0) {
    cont.innerHTML = `<p style="padding:10px; color:#64748b;">Sin partes registrados.</p>`;
    return;
  }

  let html = `<div class="hist-cards-list">`;
  let visibles = 0;

  hist.forEach((item, idx) => {
    if (valorActual !== "ALL" && item.turnoGrupo !== valorActual) return;
    visibles++;

    const esSinActividad = (item.estadoDia && item.estadoDia !== "NORMAL") || String(item.nominaAusentes || "").indexOf("[SIN ACTIVIDAD") === 0;
    const fechaTxt = normalizarFechaDDMMYYYY(item.fecha);
    const sinProfArr = Array.isArray(item.materiasSinProfesor) ? item.materiasSinProfesor : [];
    const htmlSinProf = sinProfArr.length > 0
      ? `<div class="hist-sin-prof">🚫 Sin Prof: ${sinProfArr.join(", ")}</div>`
      : "";

    let detalleHTML = "";
    if (esSinActividad) {
      const txtMot = String(item.nominaAusentes || "").replace(/^\[SIN ACTIVIDAD:\s*/i, "").replace(/\]$/, "").trim();
      detalleHTML = `<div class="hist-sin-act">📌 ${txtMot || obtenerEtiquetaMotivoDia(item.estadoDia)}</div>`;
    } else {
      const rawAus = String(item.nominaAusentes || "").trim();
      const sinAusentes = !rawAus || rawAus.toLowerCase().indexOf("sin ausentes") === 0;
      if (sinAusentes) {
        detalleHTML = `<div class="hist-ok-line">✅ Sin ausentes</div>`;
      } else {
        const listaAus = rawAus.split("|").map(s => s.trim()).filter(Boolean);
        const chipsAus = listaAus.map(nom => {
          const esJ = nom.indexOf("[J]") !== -1;
          return `<span class="hist-aus-chip ${esJ ? 'chip-just' : ''}">${nom}</span>`;
        }).join("");

        if (listaAus.length <= 2) {
          detalleHTML = `<div class="hist-chips-wrap">${chipsAus}</div>`;
        } else {
          detalleHTML = `
            <details class="hist-details">
              <summary>Ver nómina de ausentes (${listaAus.length})</summary>
              <div class="hist-chips-wrap" style="margin-top:6px;">${chipsAus}</div>
            </details>
          `;
        }
      }
    }

    html += `
      <div class="hist-card ${esSinActividad ? 'hist-card-sin-act' : ''}">
        <div class="hist-card-top">
          <div class="hist-card-meta">
            <strong class="hist-date">${fechaTxt}</strong>
            <span class="badge badge-grp">${item.turnoGrupo}</span>
          </div>
          <div class="hist-card-right">
            <div class="hist-pills">
              <span class="hist-pill pill-p" title="Presentes">P:${item.presentes}</span>
              <span class="hist-pill pill-a" title="Ausentes / Justif.">A:${item.ausentes}</span>
              <span class="hist-pill pill-t" title="Tardes">T:${item.tardes}</span>
            </div>
            <button type="button" class="btn-outline hist-load-btn" onclick="cargarParteDesdeFilaHistorial(${idx})">✏️ Cargar</button>
          </div>
        </div>
        <div class="hist-card-body">
          ${detalleHTML}
          ${htmlSinProf}
        </div>
      </div>
    `;
  });

  html += `</div>`;
  cont.innerHTML = visibles > 0 ? html : `<p style="padding:10px; color:#64748b;">Sin partes para el filtro seleccionado.</p>`;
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

function cambiarAmbitoInformeAlumno(nuevoAmbito) {
  configInformeAlumno.ambito = nuevoAmbito;
  renderVistaAlumno();
}

function actualizarConfigInformeDesdeInputs() {
  configInformeAlumno.filtroMaterias = document.getElementById("infFiltroMaterias")?.value || "TODAS";
  configInformeAlumno.soloCamposCargadosWA = document.getElementById("infSoloCargadosWA")?.checked ?? true;
  configInformeAlumno.telefonoPadre = document.getElementById("infTelefonoPadre")?.value || "";
  configInformeAlumno.fechasExtraTeo = document.getElementById("infFechasExtraTeo")?.value || "";
  configInformeAlumno.fechasExtraTal = document.getElementById("infFechasExtraTal")?.value || "";
  configInformeAlumno.notaAdicional = document.getElementById("infNotaAdicional")?.value || "";

  const box = document.getElementById("waAlumnoPreviewBox");
  const filaSel = parseInt(document.getElementById("alumnoSelect")?.value || "0", 10);
  const est = (estado.estudiantes || []).find(e => e.filaHoja === filaSel);
  if (box && est) box.textContent = construirMensajeWhatsAppAlumno(est);
}

function materiaCumpleFiltroInforme(mat) {
  const esTal = esMateriaDeTaller(mat);
  if (configInformeAlumno.ambito === "TALLER" && !esTal) return false;
  if (configInformeAlumno.ambito === "TEORIA" && esTal) return false;
  return true;
}

function formatearLineaMateriaWhatsApp(mat, est) {
  const notasMat = (est.notas && est.notas[mat.indice]) || {};
  const partes = [];
  SUB_CAMPOS.forEach(sc => {
    const val = String(notasMat[sc.key] || "").trim();
    if (configInformeAlumno.soloCamposCargadosWA) {
      if (val !== "") partes.push(`${sc.shortLabel}: *${val}*`);
    } else {
      partes.push(`${sc.shortLabel}: ${val || "-"}`);
    }
  });
  const evInt = evaluarEstadoIntensificacionMateria(notasMat);
  if (evInt.debeIntensificar) {
    partes.push(`*Debe intensificar (${evInt.detalle})*`);
  }
  const detalle = partes.length > 0 ? partes.join(" | ") : "_Sin notas_";
  return `• *${limpiarNombreMateria(mat.nombre)}:* ${detalle}`;
}

function combinarFechasDetectadasYExtra(listaAuto, textoExtra) {
  const combinadas = [...listaAuto];
  if (textoExtra && textoExtra.trim()) {
    textoExtra.split(",").map(s => s.trim()).filter(Boolean).forEach(f => {
      if (!combinadas.includes(f)) combinadas.push(f);
    });
  }
  return combinadas;
}

function construirMensajeWhatsAppAlumno(est) {
  if (!est) return "";
  const hoy = new Date();
  const fechaHoy = `${String(hoy.getDate()).padStart(2, "0")}/${String(hoy.getMonth() + 1).padStart(2, "0")}/${hoy.getFullYear()}`;
  const cursoLimpio = (estado.cursoActual || "").replace(/_/g, " ");
  const preceptor = document.getElementById("asistPreceptor")?.value.trim() || "Preceptoría";
  const totFaltas = (est.inasistencias && est.inasistencias.total) || 0;
  const resumenMeses = obtenerResumenMensualAbreviado(est);
  const fechasHist = obtenerFechasInasistenciasEstudiante(est);

  const fechasTeoFinal = combinarFechasDetectadasYExtra(fechasHist.teoria, configInformeAlumno.fechasExtraTeo);
  const fechasTalFinal = combinarFechasDetectadasYExtra(fechasHist.taller, configInformeAlumno.fechasExtraTal);

  const etiquetaAmbito = configInformeAlumno.ambito === "TALLER" ? "SOLO TALLER" : (configInformeAlumno.ambito === "TEORIA" ? "SOLO TEORÍA" : "COMPLETO");
  const numOrdenPad = String(est.orden || "").padStart(2, "0");

  const lineas = [
    `🏫 *E.E.S.T. N° 2 - INFORME ACADÉMICO Y ASISTENCIA*`,
    `👤 *Estudiante:* N° ${numOrdenPad} - ${est.nombre}`,
    `📌 *Curso:* ${cursoLimpio} (${est.grupo || "S/G"}) | *Fecha:* ${fechaHoy}`,
    `🔎 *Modalidad:* ${etiquetaAmbito}`,
    ``,
    `📊 *INASISTENCIAS ACUMULADAS:* *${totFaltas}*`
  ];

  if (resumenMeses) lineas.push(`• *Por mes:* ${resumenMeses}`);
  if (configInformeAlumno.ambito === "TODO" || configInformeAlumno.ambito === "TEORIA") lineas.push(`• *Días Aus./Tarde Teoría:* ${fechasTeoFinal.length > 0 ? fechasTeoFinal.join(", ") : "Sin registros"}`);
  if (configInformeAlumno.ambito === "TODO" || configInformeAlumno.ambito === "TALLER") lineas.push(`• *Días Aus./Tarde Taller:* ${fechasTalFinal.length > 0 ? fechasTalFinal.join(", ") : "Sin registros"}`);

  const materiasOrdenadas = obtenerMateriasOrdenadasVisualmente().filter(m => materiaCumpleFiltroInforme(m));
  const matsTeoria = materiasOrdenadas.filter(m => !esMateriaDeTaller(m));
  const matsTaller = materiasOrdenadas.filter(m => esMateriaDeTaller(m));

  if ((configInformeAlumno.ambito === "TODO" || configInformeAlumno.ambito === "TEORIA") && matsTeoria.length > 0) {
    lineas.push(``, `📘 *TEORÍA:*`);
    matsTeoria.forEach(m => lineas.push(formatearLineaMateriaWhatsApp(m, est)));
  }
  if ((configInformeAlumno.ambito === "TODO" || configInformeAlumno.ambito === "TALLER") && matsTaller.length > 0) {
    lineas.push(``, `${obtenerIconoTallerCurso()} *TALLER:*`);
    matsTaller.forEach(m => lineas.push(formatearLineaMateriaWhatsApp(m, est)));
  }

  const matsIntWA = obtenerMateriasAIntensificarInforme(est, materiasOrdenadas);
  if (matsIntWA.length > 0) {
    lineas.push(``, `📌 *Debe intensificar (${matsIntWA.length}):*`);
    matsIntWA.forEach(m => {
      lineas.push(`• *${m.nombre}* _(${m.detalle})_`);
    });
  }

  const pendActivasWA = obtenerPendientesDeEstudiante(est).filter(p => p.estado !== "ACREDITADA");
  if (pendActivasWA.length > 0) {
    lineas.push(``, `📚 *PENDIENTES DE AÑOS ANTERIORES (${pendActivasWA.length}):*`);
    pendActivasWA.forEach(p => {
      const condTxt = p.condicion === "RECURSADO" ? "Recursado" : "Comisión Evaluadora";
      lineas.push(`• *${p.materia}* (${p.anioOrigen || "Año ant."}) — _${condTxt}_`);
    });
  }

  if (configInformeAlumno.notaAdicional && configInformeAlumno.notaAdicional.trim()) {
    lineas.push(``, `📝 *Nota:* ${configInformeAlumno.notaAdicional.trim()}`);
  }
  lineas.push(``, `✍️ *Preceptor/a:* ${preceptor}`, `_Se solicita confirmar recepción del mensaje. Muchas gracias._`);
  return lineas.join("\n");
}

function enviarInformeAlumnoWhatsApp() {
  const filaSel = parseInt(document.getElementById("alumnoSelect")?.value || "0", 10);
  const est = (estado.estudiantes || []).find(e => e.filaHoja === filaSel);
  if (!est) return;
  const tel = configInformeAlumno.telefonoPadre || est.telefonoFamilia || est.telefonoFamilia2 || "";
  abrirWhatsAppBusinessDirecto(construirMensajeWhatsAppAlumno(est), tel);
}

async function copiarInformeAlumnoPortapapeles() {
  const filaSel = parseInt(document.getElementById("alumnoSelect")?.value || "0", 10);
  const est = (estado.estudiantes || []).find(e => e.filaHoja === filaSel);
  if (!est) return;
  try {
    await navigator.clipboard.writeText(construirMensajeWhatsAppAlumno(est));
    mostrarToast("📋 Copiado al portapapeles");
  } catch (e) {
    mostrarToast("No se pudo copiar");
  }
}

function construirTalonComunicadoHTML(est) {
  const hoy = new Date();
  const fechaHoy = `${String(hoy.getDate()).padStart(2, "0")}/${String(hoy.getMonth() + 1).padStart(2, "0")}/${hoy.getFullYear()}`;
  const cursoLimpio = (estado.cursoActual || "").replace(/_/g, " ");
  const preceptor = document.getElementById("asistPreceptor")?.value.trim() || "Preceptoría";
  const totFaltas = (est.inasistencias && est.inasistencias.total) || 0;
  const resumenMeses = obtenerResumenMensualAbreviado(est) || "Sin inasistencias";
  const fechasHist = obtenerFechasInasistenciasEstudiante(est);
  const fechasTeoFinal = combinarFechasDetectadasYExtra(fechasHist.teoria, configInformeAlumno.fechasExtraTeo);
  const fechasTalFinal = combinarFechasDetectadasYExtra(fechasHist.taller, configInformeAlumno.fechasExtraTal);
  const etiquetaAmbito = configInformeAlumno.ambito === "TALLER" ? "SOLO TALLER" : (configInformeAlumno.ambito === "TEORIA" ? "SOLO TEORÍA" : "TEORÍA + TALLER");

  const materiasFiltradas = obtenerMateriasOrdenadasVisualmente().filter(m => materiaCumpleFiltroInforme(m));
  let filasTabla = "";
  materiasFiltradas.forEach(mat => {
    const esTal = esMateriaDeTaller(mat);
    const notasMat = (est.notas && est.notas[mat.indice]) || {};
    filasTabla += `<tr>
      <td class="com-mat-name">${limpiarNombreMateria(mat.nombre)}</td>
      <td><strong>${esTal ? "Taller" : "Teoría"}</strong></td>
      <td class="${obtenerClaseColorNota(notasMat.val1)}">${notasMat.val1 || "-"}</td>
      <td class="${obtenerClaseColorNota(notasMat.cal1)}">${notasMat.cal1 || "-"}</td>
      <td class="${obtenerClaseColorNota(notasMat.val2)}">${notasMat.val2 || "-"}</td>
      <td class="${obtenerClaseColorNota(notasMat.cal2)}">${notasMat.cal2 || "-"}</td>
      <td class="${obtenerClaseColorNota(notasMat.int1)}">${notasMat.int1 || "-"}</td>
      <td class="${obtenerClaseColorNota(notasMat.intDic)}">${notasMat.intDic || "-"}</td>
      <td class="${obtenerClaseColorNota(notasMat.intFeb)}">${notasMat.intFeb || "-"}</td>
      ${(() => {
        const finVal = String(notasMat.final || "").trim();
        if (!finVal && evaluarEstadoIntensificacionMateria(notasMat).debeIntensificar) {
          return `<td class="val-CI"><strong>Intensif.</strong></td>`;
        }
        return `<td class="${obtenerClaseColorNota(finVal)}"><strong>${finVal || "-"}</strong></td>`;
      })()}
    </tr>`;
  });
  const matsIntTalon = obtenerMateriasAIntensificarInforme(est, materiasFiltradas);

  return `
    <div class="comunicado-slip">
      <div class="com-header">
        <div class="print-crest-hdr">
          <img src="logo.png" class="print-crest-sm" alt="" onerror="this.style.display='none'">
          <div>
            <div class="com-title">E.E.S.T. N° 2 "Pbro. Manuel de San Ginés" — San Fernando</div>
            <div class="com-subtitle">COMUNICADO ACADÉMICO Y DE ASISTENCIA (${etiquetaAmbito})</div>
          </div>
        </div>
        <div style="text-align:right; font-size:9.2px; font-weight:bold;">Fecha: ${fechaHoy} · ${obtenerMetadatosEncabezadoImpresion(est.grupo).ciclo}<br>Curso: ${cursoLimpio}${est.grupo && (typeof esGrupoSinAsignar !== "function" || !esGrupoSinAsignar(est.grupo)) ? " · " + escHtml(est.grupo) : ""}</div>
      </div>
      <div class="com-student-strip">
        <div><strong>ESTUDIANTE:</strong> ${est.orden}. ${est.nombre}</div>
        <div><strong>DNI:</strong> ${est.dni || "-"}</div>
        <div><strong>GRUPO:</strong> ${est.grupo || "-"}</div>
        <div><strong>TOTAL INASISTENCIAS:</strong> ${totFaltas}</div>
      </div>
      <div class="com-asist-box">
        <div><strong>Inasistencias por mes:</strong> ${resumenMeses}</div>
        <div><strong>Días Aus./Tarde (Teoría):</strong> ${fechasTeoFinal.length > 0 ? fechasTeoFinal.join(", ") : "Ninguno"}</div>
        <div><strong>Días Aus./Tarde (Taller):</strong> ${fechasTalFinal.length > 0 ? fechasTalFinal.join(", ") : "Ninguno"}</div>
        ${(() => {
          const pAct = obtenerPendientesDeEstudiante(est).filter(p => p.estado !== "ACREDITADA");
          if (pAct.length === 0) return "";
          return `<div><strong>Pendientes Años Ant. (${pAct.length}/${TOPE_MATERIAS_PENDIENTES}):</strong> ${pAct.map(p => `${p.materia} (${p.anioOrigen || "Ant."})`).join(" | ")}</div>`;
        })()}
      </div>
      <table class="com-table">
        <thead>
          <tr>
            <th style="text-align:left; width:30%;">MATERIA</th><th style="width:8%;">ÁREA</th>
            <th style="width:7.5%;">1° Val.</th><th style="width:7.5%;">1°C</th>
            <th style="width:7.5%;">2° Val.</th><th style="width:7.5%;">2°C</th>
            <th style="width:8%;">Int. 1°C</th><th style="width:8%;">Dic.</th>
            <th style="width:8%;">Feb.</th><th style="width:8%;">Final</th>
          </tr>
        </thead>
        <tbody>${filasTabla}</tbody>
      </table>
      ${matsIntTalon.length > 0 ? `
      <div style="background:#fffbeb; border:1px solid #f59e0b; color:#92400e; padding:4px 6px; margin-bottom:5px; font-size:9.2px; font-weight:bold;">
        Debe intensificar (${matsIntTalon.length}): ${matsIntTalon.map(m => `${m.nombre} (${m.detalle})`).join(", ")}.
      </div>` : ""}
      <div class="com-sign-row">
        <div><div class="com-sign-box"></div>Firma Familiar / Tutor</div>
        <div><div class="com-sign-box"></div>Firma Estudiante</div>
        <div><div class="com-sign-box"></div>Preceptor/a (${preceptor})</div>
      </div>
    </div>
  `;
}

function imprimirComunicadoAlumnoActual() {
  const filaSel = parseInt(document.getElementById("alumnoSelect")?.value || "0", 10);
  const est = (estado.estudiantes || []).find(e => e.filaHoja === filaSel);
  if (!est) return;
  const root = document.getElementById("printComunicadosRoot");
  root.classList.add("comunicado-single");
  root.innerHTML = construirTalonComunicadoHTML(est);
  configurarPaginaImpresionA4("portrait", "6mm");
  document.body.classList.remove("print-mode-acta", "print-mode-planilla", "print-mode-registro", "print-mode-ayuda");
  document.body.classList.add("print-mode-comunicado");
  window.print();
  setTimeout(() => {
    document.body.classList.remove("print-mode-comunicado");
    root.classList.remove("comunicado-single");
  }, 700);
}

function imprimirComunicadosCursoCompleto() {
  const activos = (estado.estudiantes || []).filter(e => !esEstudianteTachado(e));
  if (activos.length === 0) return mostrarToast("No hay alumnos activos");
  const root = document.getElementById("printComunicadosRoot");
  root.classList.remove("comunicado-single");
  root.innerHTML = activos.map(est => construirTalonComunicadoHTML(est)).join("");
  configurarPaginaImpresionA4("portrait", "6mm");
  document.body.classList.remove("print-mode-acta", "print-mode-planilla", "print-mode-registro", "print-mode-ayuda");
  document.body.classList.add("print-mode-comunicado");
  window.print();
  setTimeout(() => document.body.classList.remove("print-mode-comunicado"), 700);
}

async function guardarDatosFamiliaUI(filaHoja) {
  const puedeEd = (typeof esPreceptorEnCursoActual === "function" && esPreceptorEnCursoActual()) ||
                  (typeof tieneRolActual === "function" && tieneRolActual("SECRETARIA"));
  if (!puedeEd) {
    mostrarToast("⚠️ Solo el preceptor/a a cargo del curso o Secretaría puede modificar datos del legajo.", 4000);
    return;
  }
  const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(filaHoja));
  if (!est) return;

  const dni = document.getElementById("famInputDni")?.value.trim() || "";
  const adulto = document.getElementById("famInputAdulto")?.value.trim() || "";
  const email = document.getElementById("famInputEmail")?.value.trim() || "";
  const tel = document.getElementById("famInputTel")?.value.trim() || "";
  const tel2 = document.getElementById("famInputTel2")?.value.trim() || "";
  const resetClave = document.getElementById("famChkResetClave")?.checked || false;

  try {
    mostrarToast("⏳ Guardando legajo familiar y habilitando DNI...");
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "guardarDatosFamiliaEstudiante",
        curso: estado.cursoActual,
        datosFamilia: {
          orden: est.orden,
          nombre: est.nombre,
          dni: dni,
          adultoResponsable: adulto,
          emailFamilia: email,
          telefonoFamilia: tel,
          telefonoFamilia2: tel2,
          resetearClave: resetClave
        }
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    mostrarToast(`✅ Legajo familiar guardado (Ingreso habilitado con DNI: ${dni || 'S/D'})`, 4000);
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

function aplicarPlantillaNotificacionAlumno(tipoPlantilla, filaHoja) {
  const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(filaHoja));
  if (!est) return;

  const totFaltas = (est.inasistencias && est.inasistencias.total) || 0;
  const cursoLimpio = (estado.cursoActual || "").replace(/_/g, " ");
  const inpTipo = document.getElementById("notifInputTipo");
  const inpAsunto = document.getElementById("notifInputAsunto");
  const inpMensaje = document.getElementById("notifInputMensaje");

  if (tipoPlantilla === "10_FALTAS") {
    if (inpTipo) inpTipo.value = "CITACION_10";
    if (inpAsunto) inpAsunto.value = `Notificación y Citación por 10 Inasistencias Acumuladas (${totFaltas})`;
    if (inpMensaje) {
      inpMensaje.value =
        `Estimada familia de ${est.nombre} (${cursoLimpio}):\n\n` +
        `Por medio de la presente notificamos que el/la estudiante registra a la fecha un total de ${totFaltas} inasistencias.\n` +
        `Habiendo alcanzado las 10 inasistencias en el marco de la Resolución N° 1650/24, solicitamos la presencia del adulto responsable en la escuela para firmar el acta de compromiso de asistencia a clases.`;
    }
  } else if (tipoPlantilla === "20_FALTAS") {
    if (inpTipo) inpTipo.value = "CITACION_20";
    if (inpAsunto) inpAsunto.value = `URGENTE: Citación por 20 Inasistencias Acumuladas (${totFaltas})`;
    if (inpMensaje) {
      inpMensaje.value =
        `Estimada familia de ${est.nombre} (${cursoLimpio}):\n\n` +
        `Notificamos que el/la estudiante ha alcanzado un total de ${totFaltas} inasistencias acumuladas en el ciclo lectivo.\n` +
        `Conforme a la Resolución N° 1650/24, solicitamos la presencia del adulto responsable en el establecimiento a fin de labrar el acta correspondiente y acordar pautas de acompañamiento para evitar llegar al límite anual de 28 inasistencias.`;
    }
  } else if (tipoPlantilla === "28_FALTAS") {
    if (inpTipo) inpTipo.value = "CITACION_28";
    if (inpAsunto) inpAsunto.value = `CITACIÓN PRIORITARIA: 28 Inasistencias — Rige 75% de Asistencia por Materia`;
    if (inpMensaje) {
      inpMensaje.value =
        `Estimada familia de ${est.nombre} (${cursoLimpio}):\n\n` +
        `Notificamos que el/la estudiante registra ${totFaltas} inasistencias, habiendo alcanzado el límite de 28 inasistencias anuales previsto en la Resolución N° 1650/24.\n` +
        `A partir de esta instancia pasa a contabilizarse el 75% de asistencia sobre las clases efectivamente dictadas en cada materia (Teoría y Taller), debiendo intensificar aquellas materias que no alcancen dicho porcentaje.\n` +
        `Se cita al adulto responsable en el establecimiento.`;
    }
  } else if (tipoPlantilla === "CITACION_GRAL") {
    if (inpTipo) inpTipo.value = "CITACION_FAMILIA";
    if (inpAsunto) inpAsunto.value = `Citación Presencial de Familia - E.E.S.T. N° 2 San Fernando`;
    if (inpMensaje) {
      inpMensaje.value =
        `Estimada familia de ${est.nombre} (${cursoLimpio}):\n\n` +
        `Solicitamos la presencia del adulto responsable en la escuela en la fecha y horario indicados a fin de mantener una reunión sobre la trayectoria escolar del/de la estudiante.`;
    }
  }
}

async function enviarNotificacionFamiliaUI(filaHoja, abrirWhatsAppDespues = false) {
  const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(filaHoja));
  if (!est) return;

  const tipo = document.getElementById("notifInputTipo")?.value || "COMUNICADO";
  const asunto = document.getElementById("notifInputAsunto")?.value.trim() || "";
  const mensaje = document.getElementById("notifInputMensaje")?.value.trim() || "";
  const fechaCitRaw = document.getElementById("notifInputFechaCit")?.value || "";
  const horaCit = document.getElementById("notifInputHoraCit")?.value.trim() || "";
  const telDest = document.getElementById("notifInputTelDest")?.value.trim() || est.telefonoFamilia || est.telefonoFamilia2 || "";

  if (!asunto || !mensaje) {
    mostrarToast("⚠️ Completá el asunto y el mensaje de la notificación");
    return;
  }

  let fechaCitFormateada = "";
  if (fechaCitRaw && /^\d{4}-\d{2}-\d{2}$/.test(fechaCitRaw)) {
    const [y, m, d] = fechaCitRaw.split("-");
    fechaCitFormateada = `${d}/${m}/${y}`;
  }

  try {
    mostrarToast("⏳ Publicando en el Portal de Familias...");
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "enviarNotificacionFamilia",
        curso: estado.cursoActual,
        notificacion: {
          ordenAlumno: est.orden,
          nombreAlumno: est.nombre,
          dniAlumno: est.dni || "",
          tipo: tipo,
          asunto: asunto,
          mensaje: mensaje,
          fechaCitacion: fechaCitFormateada,
          horaCitacion: horaCit,
          emailDestino: est.emailFamilia || "",
          omitirEmailAutomatico: true
        }
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    if (abrirWhatsAppDespues) {
      mostrarToast("✅ Publicada en el Portal. Abriendo WhatsApp...", 3500);
      const cursoLimpio = (estado.cursoActual || "").replace(/_/g, " ");
      const emisor = estado.usuarioActual?.nombre || document.getElementById("asistPreceptor")?.value.trim() || "Preceptoría";
      const lineasWA = [
        `🏫 *E.E.S.T. N° 2 "Pbro. Dr. Manuel de San Ginés"*`,
        `📌 *${asunto}*`,
        `👤 *Estudiante:* ${est.nombre} (${cursoLimpio})`,
        ``,
        mensaje
      ];
      if (fechaCitFormateada) {
        lineasWA.push(``, `📅 *Citación presencial:* ${fechaCitFormateada}${horaCit ? ` a las ${horaCit} hs` : ""}`);
      }
      lineasWA.push(``, `✍️ *Emitido por:* ${emisor}`);
      abrirWhatsAppBusinessDirecto(lineasWA.join("\n"), telDest);
    } else {
      mostrarToast("✅ Notificación publicada en el Portal de Familias", 4000);
    }
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

async function confirmarLecturaNotificacionUI(idNotif) {
  try {
    mostrarToast("⏳ Registrando confirmación de lectura...");
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "confirmarLecturaNotificacion",
        curso: estado.cursoActual,
        idNotificacion: idNotif
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    mostrarToast("✅ Recepción confirmada con fecha y hora");
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

async function eliminarNotificacionUI(idNotif) {
  if (!confirm("¿Eliminar este registro de notificación?")) return;
  try {
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "eliminarNotificacionFamilia",
        curso: estado.cursoActual,
        idNotificacion: idNotif
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);
    aplicarDatosRecibidos(json.data, true);
    mostrarToast("🗑️ Notificación eliminada");
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

const TOPE_MATERIAS_PENDIENTES = 5;

function obtenerPendientesDeEstudiante(est) {
  if (!est) return [];
  const lista = estado.pendientesCurso || [];
  const dniEst = String(est.dni || "").replace(/\D+/g, "").trim();
  const claveEst = normalizarClaveNombreAlumno(est.nombre);

  return lista.filter(p => {
    const dniP = String(p.dniAlumno || "").replace(/\D+/g, "").trim();
    if (dniEst && dniP && dniEst === dniP) return true;
    return normalizarClaveNombreAlumno(p.nombreAlumno) === claveEst;
  });
}

function obtenerAnioCursoActualParaPendientes() {
  const meta = typeof obtenerMetaCurso === "function" ? obtenerMetaCurso(estado.cursoActual) : null;
  if (meta && meta.anio >= 1 && meta.anio <= 7) return meta.anio;
  if (typeof detectarAnioDesdeNombreCurso === "function") {
    const a = detectarAnioDesdeNombreCurso(estado.cursoActual);
    if (a >= 1 && a <= 7) return a;
  }
  return 0;
}

function obtenerEspecialidadCursoActualParaPendientes() {
  const meta = typeof obtenerMetaCurso === "function" ? obtenerMetaCurso(estado.cursoActual) : null;
  if (meta && meta.modalidad && meta.modalidad !== "SIN_CLASIFICAR") return meta.modalidad;
  if (typeof detectarEspecialidadCurso === "function") {
    return detectarEspecialidadCurso(estado.cursoActual, estado.materias);
  }
  return "ELECTROMECANICA";
}

function construirOpcionesCicloPendienteHTML() {
  const cicloBase = parseInt(estado.cicloActual, 10) || new Date().getFullYear();
  let html = "";
  for (let i = 1; i <= 4; i++) {
    const y = cicloBase - i;
    html += `<option value="${y}" ${i === 1 ? "selected" : ""}>${y}</option>`;
  }
  return html;
}

function agregarAnioAnteriorPendiente() {
  const sel = document.getElementById("pendSelectCiclo");
  if (!sel || !sel.options.length) return;
  let minY = Infinity;
  for (let i = 0; i < sel.options.length; i++) {
    const n = parseInt(sel.options[i].value, 10);
    if (!isNaN(n) && n < minY) minY = n;
  }
  if (!isFinite(minY) || minY <= 2010) return;
  const nuevoY = minY - 1;
  const opt = document.createElement("option");
  opt.value = String(nuevoY);
  opt.textContent = String(nuevoY);
  sel.appendChild(opt);
  sel.value = String(nuevoY);
}

function construirOpcionesCursoOrigenPendienteHTML() {
  const anioActual = obtenerAnioCursoActualParaPendientes();
  const espActual = obtenerEspecialidadCursoActualParaPendientes();
  const aniosValidos = [];
  if (anioActual > 1) {
    for (let a = anioActual - 1; a >= 1; a--) aniosValidos.push(a);
  } else if (anioActual === 1) {
    aniosValidos.push(1);
  } else {
    for (let a = 6; a >= 1; a--) aniosValidos.push(a);
  }

  const todosCursos = (estado.cursosTotales && estado.cursosTotales.length > 0)
    ? estado.cursosTotales
    : (estado.cursos || []);
  const ordenados = [...todosCursos].sort(
    typeof compararCursosOrdenNatural === "function" ? compararCursosOrdenNatural : undefined
  );

  let html = "";
  let seleccionoPrimero = false;

  aniosValidos.forEach(a => {
    const espDef = a <= 3 ? "CICLO_BASICO" : (espActual === "CICLO_BASICO" ? "ELECTROMECANICA" : espActual);
    const cursosDelAnio = ordenados.filter(c => {
      const m = typeof obtenerMetaCurso === "function" ? obtenerMetaCurso(c) : null;
      const ca = (m && m.anio) || (typeof detectarAnioDesdeNombreCurso === "function" ? detectarAnioDesdeNombreCurso(c) : 0);
      return ca === a;
    });

    // Priorizar cursos de la misma especialidad que el curso actual (si es Ciclo Superior)
    if (a >= 4 && espActual && espActual !== "CICLO_BASICO") {
      cursosDelAnio.sort((c1, c2) => {
        const m1 = typeof obtenerMetaCurso === "function" ? obtenerMetaCurso(c1).modalidad : "";
        const m2 = typeof obtenerMetaCurso === "function" ? obtenerMetaCurso(c2).modalidad : "";
        const p1 = m1 === espActual ? 0 : 1;
        const p2 = m2 === espActual ? 0 : 1;
        return p1 - p2;
      });
    }

    html += `<optgroup label="${a}° Año">`;
    cursosDelAnio.forEach(c => {
      const m = typeof obtenerMetaCurso === "function" ? obtenerMetaCurso(c) : null;
      const modC = a <= 3
        ? "CICLO_BASICO"
        : ((m && m.modalidad && m.modalidad !== "SIN_CLASIFICAR") ? m.modalidad : espDef);
      const limpio = c.replace(/_/g, " ");
      const infoMod = (typeof MODALIDADES_CURSO_INFO !== "undefined" && a >= 4 && MODALIDADES_CURSO_INFO[modC])
        ? ` (${MODALIDADES_CURSO_INFO[modC].label})`
        : "";
      const val = `${a}|${limpio}|${modC}`;
      const sel = !seleccionoPrimero ? "selected" : "";
      seleccionoPrimero = true;
      html += `<option value="${escHtml(val)}" ${sel}>${escHtml(limpio + infoMod)}</option>`;
    });

    const valGen = `${a}|${a}° Año|${espDef}`;
    const selGen = !seleccionoPrimero ? "selected" : "";
    seleccionoPrimero = true;
    html += `<option value="${escHtml(valGen)}" ${selGen}>${a}° Año (Otra división / Pase)</option>`;
    html += `</optgroup>`;
  });

  return html;
}

function actualizarSelectMateriasPendiente() {
  const selCurso = document.getElementById("pendSelectCursoOrigen");
  const selMat = document.getElementById("pendSelectMateria");
  if (!selCurso || !selMat) return;

  const partes = String(selCurso.value || "").split("|");
  const anio = parseInt(partes[0], 10) || 1;
  const espRaw = partes[2] || (anio <= 3 ? "CICLO_BASICO" : obtenerEspecialidadCursoActualParaPendientes());
  const esp = anio <= 3 ? "CICLO_BASICO" : (espRaw === "CICLO_BASICO" ? "ELECTROMECANICA" : espRaw);

  const listaCat = typeof obtenerMateriasCatalogo === "function"
    ? obtenerMateriasCatalogo(esp, anio)
    : [];

  const teo = [];
  const tal = [];
  const vistas = new Set();
  const normK = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();

  listaCat.forEach(item => {
    const k = normK(item.nombre);
    if (!k || vistas.has(k)) return;
    vistas.add(k);
    if (String(item.modalidad || "").toUpperCase() === "TALLER") {
      tal.push(item.nombre);
    } else {
      teo.push(item.nombre);
    }
  });

  if (anio <= 3 && !vistas.has("TALLER") && !vistas.has("TALLER (GENERAL)")) {
    tal.unshift("Taller (General)");
  }

  let html = `<option value="">-- Elegir materia de ${anio}° Año --</option>`;
  if (teo.length > 0) {
    html += `<optgroup label="📘 Formación General / Teoría">`;
    teo.forEach(nom => {
      html += `<option value="${escHtml(nom)}" data-area="TEORIA">📘 ${escHtml(nom)}</option>`;
    });
    html += `</optgroup>`;
  }
  if (tal.length > 0) {
    const icoT = typeof obtenerIconoTallerCurso === "function" ? obtenerIconoTallerCurso() : "🔧";
    html += `<optgroup label="${icoT} Formación Técnica / Taller">`;
    tal.forEach(nom => {
      html += `<option value="${escHtml(nom)}" data-area="TALLER">${icoT} ${escHtml(nom)}</option>`;
    });
    html += `</optgroup>`;
  }
  html += `<option value="__MANUAL__">✏️ Otra materia (escribir manual)...</option>`;

  selMat.innerHTML = html;
  alCambiarMateriaPendiente();
}

function alCambiarMateriaPendiente() {
  const selMat = document.getElementById("pendSelectMateria");
  const inpManual = document.getElementById("pendInputMateriaManual");
  const selArea = document.getElementById("pendInputArea");
  const badgeAuto = document.getElementById("pendAreaAutoBadge");
  if (!selMat) return;

  const esManual = selMat.value === "__MANUAL__";
  if (inpManual) {
    inpManual.style.display = esManual ? "block" : "none";
    if (esManual) setTimeout(() => inpManual.focus(), 40);
  }

  if (!esManual && selMat.value) {
    const opt = selMat.options[selMat.selectedIndex];
    const areaAuto = (opt && opt.dataset && opt.dataset.area) || "TEORIA";
    if (selArea) selArea.value = areaAuto;
    if (badgeAuto) {
      badgeAuto.textContent = "Auto según Diseño Curricular";
      badgeAuto.style.display = "inline-block";
    }
  } else if (badgeAuto) {
    badgeAuto.style.display = "none";
  }
}

function alEscribirMateriaManualPendiente(texto) {
  const selArea = document.getElementById("pendInputArea");
  if (!selArea || !texto) return;
  if (typeof esMateriaDeTaller === "function") {
    selArea.value = esMateriaDeTaller({ nombre: texto }) ? "TALLER" : "TEORIA";
  }
}

function toggleFormNuevaPendiente() {
  const box = document.getElementById("formNuevaPendienteBox");
  if (!box) return;
  const abrir = (box.style.display === "none" || !box.style.display);
  box.style.display = abrir ? "block" : "none";
  if (abrir) {
    actualizarSelectMateriasPendiente();
  }
}

async function guardarNuevaPendienteUI(filaHoja) {
  const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(filaHoja));
  if (!est) return;

  const selMat = document.getElementById("pendSelectMateria");
  const valSelMat = selMat ? selMat.value : "";
  const materia = valSelMat === "__MANUAL__"
    ? (document.getElementById("pendInputMateriaManual")?.value.trim() || "")
    : valSelMat.trim();

  const cicloOrigen = document.getElementById("pendSelectCiclo")?.value || "";
  const cursoOrigenRaw = document.getElementById("pendSelectCursoOrigen")?.value || "";
  const cursoLabel = (cursoOrigenRaw.split("|")[1] || "").trim();
  const anioOrigen = [cursoLabel, cicloOrigen].filter(Boolean).join(" - ");

  const area = document.getElementById("pendInputArea")?.value || "TEORIA";
  const condicion = document.getElementById("pendInputCondicion")?.value || "COMISION_EVALUADORA";
  const instanciaFecha = document.getElementById("pendInputInstancia")?.value.trim() || "";
  const observaciones = document.getElementById("pendInputObs")?.value.trim() || "";

  if (!materia) {
    mostrarToast("⚠️ Elegí o escribí la materia pendiente");
    return;
  }

  try {
    mostrarToast("⏳ Guardando materia pendiente...");
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "guardarMateriaPendiente",
        curso: estado.cursoActual,
        pendiente: {
          dniAlumno: est.dni || "",
          nombreAlumno: est.nombre,
          anioOrigen: anioOrigen || "Año anterior",
          materia: materia,
          area: area,
          condicion: condicion,
          instanciaFecha: instanciaFecha,
          observaciones: observaciones
        }
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    mostrarToast(`✅ Materia pendiente "${materia.toUpperCase()}" registrada`);
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

async function acreditarPendienteUI(idPendiente, nombreMat) {
  const notaRaw = prompt(`Acreditación en Comisión Evaluadora — "${nombreMat}"\n\nIngresá la calificación de acreditación (4 a 10):`);
  if (notaRaw === null) return;
  const notaNum = parseFloat(String(notaRaw).trim().replace(",", "."));
  if (isNaN(notaNum) || notaNum < 4 || notaNum > 10) {
    mostrarToast("⚠️ Para acreditar la nota debe ser entre 4 y 10");
    return;
  }

  const hoy = new Date();
  const fechaHoy = `${String(hoy.getDate()).padStart(2, "0")}/${String(hoy.getMonth() + 1).padStart(2, "0")}/${hoy.getFullYear()}`;
  const instancia = prompt("Instancia / Mesa y Fecha:", `Comisión Evaluadora (${fechaHoy})`);
  if (instancia === null) return;

  const obs = prompt("Observaciones / Libro y Folio de Acta (Opcional):", "");
  if (obs === null) return;

  try {
    mostrarToast("⏳ Registrando acreditación...");
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "acreditarMateriaPendiente",
        curso: estado.cursoActual,
        acreditacion: {
          idPendiente: idPendiente,
          nota: notaNum,
          instanciaFecha: instancia.trim(),
          observaciones: obs.trim()
        }
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    mostrarToast(`✅ "${nombreMat}" acreditada con ${notaNum}`);
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

async function reabrirPendienteUI(idPendiente, nombreMat) {
  if (!confirm(`¿Volver "${nombreMat}" al estado PENDIENTE (se borrará la nota de acreditación)?`)) return;
  try {
    mostrarToast("⏳ Actualizando estado...");
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "reabrirMateriaPendiente",
        curso: estado.cursoActual,
        idPendiente: idPendiente
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    mostrarToast(`↩️ "${nombreMat}" marcada nuevamente como pendiente`);
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

async function alternarCondicionPendienteUI(idPendiente, condicionActual) {
  const nuevaCond = (condicionActual === "RECURSADO") ? "COMISION_EVALUADORA" : "RECURSADO";
  const labelNueva = (nuevaCond === "RECURSADO") ? "Recursado" : "Comisión Evaluadora";
  try {
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "cambiarCondicionPendiente",
        curso: estado.cursoActual,
        idPendiente: idPendiente,
        nuevaCondicion: nuevaCond
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    mostrarToast(`🔄 Condición cambiada a ${labelNueva}`);
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

async function eliminarPendienteUI(idPendiente, nombreMat) {
  if (!confirm(`¿Eliminar el registro de materia pendiente "${nombreMat}"?`)) return;
  try {
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "eliminarMateriaPendiente",
        curso: estado.cursoActual,
        idPendiente: idPendiente
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    mostrarToast("🗑️ Materia pendiente eliminada");
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

function construirSeccionPendientesAlumnoHTML(est, esFam) {
  const todas = obtenerPendientesDeEstudiante(est);
  const activas = todas.filter(p => p.estado !== "ACREDITADA");
  const acreditadas = todas.filter(p => p.estado === "ACREDITADA");
  const cantActivas = activas.length;

  let badgeTope = "";
  let alertaEDTE = "";
  if (cantActivas === 0) {
    badgeTope = `<span class="badge badge-ok">✅ 0 / ${TOPE_MATERIAS_PENDIENTES} pendientes (Al día)</span>`;
  } else if (cantActivas <= TOPE_MATERIAS_PENDIENTES) {
    badgeTope = `<span class="badge badge-warn">📋 ${cantActivas} / ${TOPE_MATERIAS_PENDIENTES} pendientes — Comisión Evaluadora</span>`;
  } else {
    badgeTope = `<span class="badge badge-danger">🚨 ${cantActivas} / ${TOPE_MATERIAS_PENDIENTES} pendientes — Supera tope (EDTE / Recursado)</span>`;
    alertaEDTE = `
      <div style="background:#fef2f2; border:1.5px solid #fca5a5; color:#991b1b; border-radius:8px; padding:8px 10px; font-size:12px; font-weight:700; margin-bottom:10px;">
        🚨 Supera el tope de ${TOPE_MATERIAS_PENDIENTES} pendientes (<b>${cantActivas}</b>). Requiere definición de EDTE.
      </div>
    `;
  }

  let html = `
    <div class="panel pendientes-panel" style="margin-bottom:14px; border:1px solid #fdba74; background:#fffaf5;">
      <div class="panel-title" style="color:#9a3412;">
        <span>Materias Pendientes de Acreditación <button type="button" class="info-norm-btn" onclick="mostrarInfoNormativa('pendientes_etp')" title="Ver tope ETP (5 materias), Comisiones Evaluadoras y EDTE">ℹ️</button></span>
        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          ${badgeTope}
          ${!esFam ? `<button type="button" class="btn-outline" style="border-color:#c2410c; color:#9a3412;" onclick="toggleFormNuevaPendiente()">+ Cargar Pendiente</button>` : ""}
        </div>
      </div>
      ${alertaEDTE}
  `;

  if (!esFam) {
    html += `
      <div id="formNuevaPendienteBox" style="display:none; background:#ffffff; border:1px solid #fed7aa; border-radius:8px; padding:10px 12px; margin-bottom:12px;">
        <div class="form-grid">
          <div class="form-group">
            <label>Ciclo Lectivo de Origen</label>
            <div class="pend-ciclo-row">
              <select id="pendSelectCiclo">${construirOpcionesCicloPendienteHTML()}</select>
              <button type="button" class="btn-outline pend-ciclo-plus" title="Agregar un ciclo anterior más" onclick="agregarAnioAnteriorPendiente()">+</button>
            </div>
          </div>
          <div class="form-group">
            <label>Año / Curso de Origen</label>
            <select id="pendSelectCursoOrigen" onchange="actualizarSelectMateriasPendiente()">
              ${construirOpcionesCursoOrigenPendienteHTML()}
            </select>
          </div>
          <div class="form-group">
            <label>Materia Pendiente (Diseño Curricular)</label>
            <select id="pendSelectMateria" onchange="alCambiarMateriaPendiente()"></select>
            <input type="text" id="pendInputMateriaManual" style="display:none; margin-top:6px;" placeholder="Escribí el nombre de la materia..." oninput="alEscribirMateriaManualPendiente(this.value)">
          </div>
          <div class="form-group">
            <label>Área <span id="pendAreaAutoBadge" class="pend-area-auto-tag" style="display:none;">Auto</span></label>
            <select id="pendInputArea">
              <option value="TEORIA">📘 Teoría</option>
              <option value="TALLER">${obtenerIconoTallerCurso()} Taller</option>
            </select>
          </div>
          <div class="form-group">
            <label>Condición (RA)</label>
            <select id="pendInputCondicion">
              <option value="COMISION_EVALUADORA">📝 Comisión Evaluadora</option>
              <option value="RECURSADO">🔁 Recursado</option>
            </select>
          </div>
          <div class="form-group">
            <label>Instancia / Mesa Prevista (Opcional)</label>
            <input type="text" id="pendInputInstancia" placeholder="Ej: Comisión Julio / Dic 2026">
          </div>
          <div class="form-group">
            <label>Observaciones (Opcional)</label>
            <input type="text" id="pendInputObs" placeholder="Ej: Profesor / Contenidos / Pase">
          </div>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">
          <button type="button" class="btn-outline" onclick="toggleFormNuevaPendiente()">Cancelar</button>
          <button type="button" class="btn-main btn-print-blue" style="padding:7px 14px; font-size:12px;" onclick="guardarNuevaPendienteUI(${est.filaHoja})">
            💾 Guardar Materia Pendiente
          </button>
        </div>
      </div>
    `;
  }

  if (todas.length === 0) {
    html += `<p style="font-size:12px; color:#64748b;">No se registran materias pendientes de acreditación de años anteriores para este estudiante.</p>`;
  } else {
    activas.forEach(p => {
      const esRec = p.condicion === "RECURSADO";
      const matEsc = p.materia.replace(/'/g, "\'");
      html += `
        <div class="pendiente-item-card ${esRec ? 'pendiente-recursado' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
            <div>
              <strong>${p.area === "TALLER" ? obtenerIconoTallerCurso() : "📘"} ${p.materia}</strong>
              <span class="badge badge-grp" style="margin-left:4px;">${p.anioOrigen || "Año ant."}</span>
              <span class="badge ${esRec ? 'badge-danger' : 'badge-warn'}">${esRec ? '🔁 Recursado' : '📝 Comisión Evaluadora'}</span>
            </div>
            ${!esFam ? `
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
              <button type="button" class="btn-success-outline" style="padding:4px 8px; font-size:11px;" onclick="acreditarPendienteUI('${p.id}', '${matEsc}')">✅ Acreditar</button>
              <button type="button" class="btn-outline" style="padding:4px 8px; font-size:11px;" title="Cambiar entre Comisión Evaluadora y Recursado" onclick="alternarCondicionPendienteUI('${p.id}', '${p.condicion}')">🔁</button>
              <button type="button" class="btn-danger-outline" style="padding:4px 8px; font-size:11px;" onclick="eliminarPendienteUI('${p.id}', '${matEsc}')">🗑️</button>
            </div>` : ""}
          </div>
          ${(p.instanciaFecha || p.observaciones) ? `
          <div style="font-size:11.5px; color:#475569; margin-top:4px;">
            ${p.instanciaFecha ? `📅 <b>Instancia:</b> ${p.instanciaFecha}` : ""}
            ${(p.instanciaFecha && p.observaciones) ? " &nbsp;|&nbsp; " : ""}
            ${p.observaciones ? `📝 ${p.observaciones}` : ""}
          </div>` : ""}
        </div>
      `;
    });

    if (acreditadas.length > 0) {
      html += `<div style="font-size:11px; font-weight:800; color:#15803d; margin:10px 0 6px 0; text-transform:uppercase;">✅ Materias Pendientes ya Acreditadas (${acreditadas.length})</div>`;
      acreditadas.forEach(p => {
        const matEsc = p.materia.replace(/'/g, "\'");
        html += `
          <div class="pendiente-item-card pendiente-acreditada">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
              <div>
                <strong>${p.area === "TALLER" ? obtenerIconoTallerCurso() : "📘"} ${p.materia}</strong>
                <span class="badge badge-grp" style="margin-left:4px;">${p.anioOrigen || "Año ant."}</span>
                <span class="badge badge-ok">✅ Acreditada: ${p.notaAcreditacion}</span>
              </div>
              ${!esFam ? `
              <div style="display:flex; gap:5px;">
                <button type="button" class="btn-outline" style="padding:3px 7px; font-size:11px;" onclick="reabrirPendienteUI('${p.id}', '${matEsc}')">↩️ Reabrir</button>
                <button type="button" class="btn-danger-outline" style="padding:3px 7px; font-size:11px;" onclick="eliminarPendienteUI('${p.id}', '${matEsc}')">🗑️</button>
              </div>` : ""}
            </div>
            ${(p.instanciaFecha || p.observaciones) ? `
            <div style="font-size:11.5px; color:#475569; margin-top:4px;">
              ${p.instanciaFecha ? `📅 ${p.instanciaFecha}` : ""}
              ${(p.instanciaFecha && p.observaciones) ? " &nbsp;|&nbsp; " : ""}
              ${p.observaciones ? `📝 ${p.observaciones}` : ""}
            </div>` : ""}
          </div>
        `;
      });
    }
  }

  html += `</div>`;
  return html;
}

function construirSeccionGraficosAsistenciaHTML(est, resumenPorMateria) {
  const totFaltas = (est.inasistencias && est.inasistencias.total) || 0;
  const partesNormales = (estado.historialAsistencias || []).filter(
    h => (!h.estadoDia || h.estadoDia === "NORMAL") && String(h.nominaAusentes || "").indexOf("[SIN ACTIVIDAD") === -1
  );
  let jornadasEstimadas = 0;
  const fechasUnicasNormales = new Set(partesNormales.map(p => normalizarFechaDDMMYYYY(p.fecha)).filter(Boolean));
  jornadasEstimadas = Math.max(fechasUnicasNormales.size, Math.ceil(totFaltas + 10), 40);

  const porcentajeAnual = Math.max(0, Math.min(100, Math.round(((jornadasEstimadas - totFaltas) / jornadasEstimadas) * 100)));
  const semAnillo = obtenerNivelColorInasistencias(totFaltas);
  const colorAnillo = semAnillo.colorHex;
  const textoEstadoAnual = semAnillo.textoAnillo;

  let maxMes = 4;
  MESES_LISTA.forEach(m => {
    const v = Number((est.inasistencias && est.inasistencias.meses && est.inasistencias.meses[m]) || 0);
    if (v > maxMes) maxMes = v;
  });

  let barrasHTML = "";
  MESES_LISTA.forEach(m => {
    const val = Number((est.inasistencias && est.inasistencias.meses && est.inasistencias.meses[m]) || 0);
    const pctAltura = val > 0 ? Math.max(12, Math.round((val / maxMes) * 100)) : 4;
    const colorBarra = val >= 4 ? "#dc2626" : (val >= 2 ? "#d97706" : (val > 0 ? "#2563eb" : "#cbd5e1"));
    barrasHTML += `
      <div class="bar-month-col">
        <span class="bar-month-val">${val > 0 ? val : "0"}</span>
        <div class="bar-month-fill" style="height:${pctAltura}%; background:${colorBarra};" title="${m}: ${val} inasistencias"></div>
        <span class="bar-month-lbl">${m.slice(0, 3)}</span>
      </div>
    `;
  });

  let filas75 = "";
  resumenPorMateria.forEach(rm => {
    const pctTxt = rm.clasesDictadas > 0 ? `${rm.porcentaje}%` : "100%";
    const badgeEstado = rm.clasesDictadas === 0
      ? `<span class="badge badge-grp">Sin partes</span>`
      : (rm.enRegla75
          ? `<span class="badge badge-ok">Cumple · ${pctTxt}</span>`
          : `<span class="badge badge-danger">Intensifica · ${pctTxt}</span>`);

    filas75 += `
      <div class="asist75-row ${rm.clasesDictadas > 0 && !rm.enRegla75 ? 'asist75-risk' : ''}">
        <div class="asist75-top">
          <strong class="asist75-mat">${rm.esTaller ? obtenerIconoTallerCurso() : '📘'} ${escHtml(rm.nombre)}</strong>
          ${badgeEstado}
        </div>
        <div class="asist75-meta">
          <span>Dictadas: <strong>${rm.clasesDictadas}</strong>${rm.clasesSinProfesor > 0 ? ` <small style="color:#b91c1c;">(-${rm.clasesSinProfesor} s/prof)</small>` : ''}</span>
          <span class="asist75-ok">Asist.: <strong>${rm.asistidasEfectivas}</strong></span>
          <span class="asist75-aus">Aus.: <strong>${rm.ausentesInjustif}</strong>${rm.ausentesJustif > 0 ? ` <small style="color:#6d28d9;">(+${rm.ausentesJustif} J)</small>` : ''}</span>
        </div>
      </div>
    `;
  });

  return `
    <div class="charts-grid-box">
      <div class="chart-card">
        <strong style="font-size:12.5px; color:#0f172a; text-align:center;">📈 Porcentaje de Asistencia Anual</strong>
        <div class="donut-ring" style="background: conic-gradient(${colorAnillo} 0% ${porcentajeAnual}%, #e2e8f0 ${porcentajeAnual}% 100%);">
          <div class="donut-inner">
            <strong style="color:${colorAnillo};">${porcentajeAnual}%</strong>
            <small>Asistencia</small>
          </div>
        </div>
        <div style="font-size:12px; font-weight:800; color:#0f172a; text-align:center;">
          Inasistencias Acumuladas: <span style="color:${colorAnillo};">${totFaltas}</span> / 28
        </div>
        <div style="font-size:11px; color:#475569; font-weight:700; margin-top:4px; text-align:center;">
          ${textoEstadoAnual}
        </div>
      </div>

      <div class="chart-card" style="align-items:stretch;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:4px;">
          <strong style="font-size:12.5px; color:#0f172a;">📊 Evolución Mensual de Inasistencias (Marzo a Diciembre)</strong>
          <span style="font-size:11px; color:#64748b; font-weight:700;">Umbrales de citación: 10 • 20 • 28 faltas</span>
        </div>
        <div class="bars-monthly-wrap">${barrasHTML}</div>
      </div>
    </div>

    <div class="panel" style="margin-bottom:14px; border:1px solid #cbd5e1;">
      <div class="panel-title" style="margin-bottom:6px;">
        <span>Asistencia por Materia (75% mínimo) <button type="button" class="info-norm-btn" onclick="mostrarInfoNormativa('asistencia_75')" title="Ver regla DGCyE de 28 faltas y 75%">ℹ️</button></span>
        <span class="badge ${totFaltas >= 28 ? 'badge-danger' : 'badge-grp'}">
          ${totFaltas >= 28 ? '🚨 Activo (28+ faltas)' : 'Seguimiento 75%'}
        </span>
      </div>

      <div class="asist75-list">
        ${filas75 || '<p style="font-size:12px; color:#64748b; padding:8px;">Sin materias configuradas.</p>'}
      </div>
    </div>
  `;
}

function cambiarSubTabAlumno(tabKey) {
  window._aluSubTabActual = tabKey;
  renderVistaAlumno();
}

function toggleListaNotifsAlumno(seccion) {
  if (seccion === "pend") {
    window._notifPendExpandido = !window._notifPendExpandido;
  } else if (seccion === "hist") {
    window._notifHistExpandido = !window._notifHistExpandido;
  }
  renderVistaAlumno();
}

function construirListaComunicadosSinDuplicarHTML(est, notifsEst, esFam, puedeEditarAlumnoCurso, puedeLabrarActa) {
  const LIMITE_NOTIFS_INICIAL = 3;
  const pendientesLectura = notifsEst.filter(n => n.estadoLectura !== "NOTIFICADO");
  const confirmadosLectura = notifsEst.filter(n => n.estadoLectura === "NOTIFICADO");

  let html = "";

  // 1) BLOQUE DE PENDIENTES (SOLO LOS NO CONFIRMADOS — SIN DUPLICAR ABAJO)
  if (pendientesLectura.length > 0) {
    const mostrarTodasPend = Boolean(window._notifPendExpandido) || pendientesLectura.length <= LIMITE_NOTIFS_INICIAL;
    const pendVisibles = mostrarTodasPend ? pendientesLectura : pendientesLectura.slice(0, LIMITE_NOTIFS_INICIAL);
    const restantesPend = pendientesLectura.length - pendVisibles.length;

    html += `
      <div class="notif-banner-pending">
        <div class="notif-banner-hdr">
          <strong style="font-size:13.5px; color:#b45309;">
            🔔 Pendientes de confirmación (${pendientesLectura.length})
          </strong>
          ${pendientesLectura.length > LIMITE_NOTIFS_INICIAL ? `<span class="badge badge-warn">Mostrando ${pendVisibles.length} de ${pendientesLectura.length}</span>` : ''}
        </div>
        <div class="notif-list-scroll ${mostrarTodasPend && pendientesLectura.length > LIMITE_NOTIFS_INICIAL ? 'expanded' : ''}">
    `;
    pendVisibles.forEach(n => {
      html += `
        <div class="notif-item-card unread" style="margin-bottom:8px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
            <strong style="color:#0f172a; font-size:13px;">📌 ${escHtml(n.asunto)}</strong>
            <span class="badge badge-warn">${escHtml(n.fechaHora)}</span>
          </div>
          <p style="font-size:12.5px; color:#1e293b; white-space:pre-wrap; margin:6px 0;">${escHtml(n.mensaje)}</p>
          ${n.fechaCitacion ? `<div style="font-size:12px; font-weight:800; color:#b45309; margin-bottom:6px;">📅 Fecha de Citación en la Escuela: ${escHtml(n.fechaCitacion)} ${n.horaCitacion ? 'a las ' + escHtml(n.horaCitacion) + ' hs' : ''}</div>` : ''}
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-top:6px;">
            <small style="color:#64748b; font-weight:700;">Emitido por: ${escHtml(n.emitidoPor)}</small>
            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
              <button type="button" class="btn-main btn-w4b" style="padding:6px 13px; font-size:12px;" onclick="confirmarLecturaNotificacionUI('${escHtml(n.id)}')">
                ✅ Confirmar Recepción y Lectura
              </button>
              ${puedeLabrarActa && n.fechaCitacion ? `<button type="button" class="btn-outline" style="padding:5px 8px; font-size:11px;" onclick="prepararActaDesdeAlumno(${est.filaHoja}, 'INCOMPARECENCIA', '${escHtml(n.fechaCitacion)}', '${escHtml(n.horaCitacion || '')}')">📄 Acta Incomparecencia</button>` : ''}
              ${puedeEditarAlumnoCurso ? `<button type="button" class="btn-danger-outline" style="padding:5px 8px; font-size:11px;" onclick="eliminarNotificacionUI('${escHtml(n.id)}')">🗑️</button>` : ''}
            </div>
          </div>
        </div>
      `;
    });
    html += `</div>`;
    if (pendientesLectura.length > LIMITE_NOTIFS_INICIAL) {
      html += `
        <div class="notif-toggle-wrap">
          <button type="button" class="btn-outline notif-toggle-btn" onclick="toggleListaNotifsAlumno('pend')">
            ${mostrarTodasPend ? '▴ Mostrar solo las últimas 3' : `▾ Ver ${restantesPend} comunicado(s) pendiente(s) más`}
          </button>
        </div>
      `;
    }
    html += `</div>`;
  } else {
    html += `
      <div style="background:#f0fdf4; border:1px solid #86efac; color:#166534; border-radius:9px; padding:10px 12px; margin-bottom:12px; font-size:12.5px; font-weight:700;">
        ✅ No hay comunicados pendientes de confirmación.
      </div>
    `;
  }

  // 2) BLOQUE DE CONFIRMADOS / HISTORIAL (SOLO LOS YA LEÍDOS — CERO DUPLICADOS)
  html += `
    <div class="panel" style="margin-bottom:14px;">
      <div class="panel-title">
        <span>✅ Comunicados Confirmados (${confirmadosLectura.length})</span>
        ${confirmadosLectura.length > LIMITE_NOTIFS_INICIAL ? `<span class="badge badge-ok">Mostrando ${Boolean(window._notifHistExpandido) ? confirmadosLectura.length : LIMITE_NOTIFS_INICIAL} de ${confirmadosLectura.length}</span>` : ''}
      </div>
  `;
  if (confirmadosLectura.length === 0) {
    html += `<p style="font-size:12px; color:#64748b;">Todavía no hay comunicados confirmados en el historial.</p>`;
  } else {
    const mostrarTodasHist = Boolean(window._notifHistExpandido) || confirmadosLectura.length <= LIMITE_NOTIFS_INICIAL;
    const histVisibles = mostrarTodasHist ? confirmadosLectura : confirmadosLectura.slice(0, LIMITE_NOTIFS_INICIAL);
    const restantesHist = confirmadosLectura.length - histVisibles.length;

    html += `<div class="notif-list-scroll ${mostrarTodasHist && confirmadosLectura.length > LIMITE_NOTIFS_INICIAL ? 'expanded' : ''}">`;
    histVisibles.forEach(n => {
      html += `
        <div class="notif-item-card">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
            <div>
              <span class="badge badge-ok">✅ NOTIFICADO: ${escHtml(n.fechaLectura)}</span>
              <strong style="font-size:13px; margin-left:6px;">${escHtml(n.asunto)}</strong>
            </div>
            <small style="color:#64748b; font-weight:700;">${escHtml(n.fechaHora)}</small>
          </div>
          <p style="font-size:12px; color:#1e293b; white-space:pre-wrap; margin:6px 0;">${escHtml(n.mensaje)}</p>
          ${n.fechaCitacion ? `<div style="font-size:11.5px; font-weight:800; color:#b45309;">📅 Citación: ${escHtml(n.fechaCitacion)} ${escHtml(n.horaCitacion || '')}</div>` : ''}
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px; flex-wrap:wrap; gap:6px;">
            <small style="color:#64748b;">Emitido por: ${escHtml(n.emitidoPor)}</small>
            <div style="display:flex; gap:6px;">
              ${puedeLabrarActa && n.fechaCitacion ? `<button type="button" class="btn-outline" style="padding:4px 8px; font-size:11px;" onclick="prepararActaDesdeAlumno(${est.filaHoja}, 'INCOMPARECENCIA', '${escHtml(n.fechaCitacion)}', '${escHtml(n.horaCitacion || '')}')">📄 Acta Incomparecencia</button>` : ''}
              ${puedeEditarAlumnoCurso ? `<button type="button" class="btn-danger-outline" style="padding:4px 8px; font-size:11px;" onclick="eliminarNotificacionUI('${escHtml(n.id)}')">🗑️</button>` : ''}
            </div>
          </div>
        </div>
      `;
    });
    html += `</div>`;
    if (confirmadosLectura.length > LIMITE_NOTIFS_INICIAL) {
      html += `
        <div class="notif-toggle-wrap">
          <button type="button" class="btn-outline notif-toggle-btn" onclick="toggleListaNotifsAlumno('hist')">
            ${mostrarTodasHist ? '▴ Mostrar solo los últimos 3' : `▾ Ver ${restantesHist} comunicado(s) confirmado(s) anterior(es)`}
          </button>
        </div>
      `;
    }
  }
  html += `</div>`;
  return html;
}

function renderVistaAlumno() {
  const cont = document.getElementById("contenedorFichaAlumno");
  if (!cont) return;
  const filaSel = parseInt(document.getElementById("alumnoSelect")?.value || "0", 10);
  const est = (estado.estudiantes || []).find(e => e.filaHoja === filaSel) || (estado.estudiantes || [])[0];
  if (!est) {
    cont.innerHTML = `<p style="padding:12px; color:#64748b;">No se encontró el legajo del estudiante.</p>`;
    return;
  }

  const esFam = (typeof esRolFamiliaActual === "function" && esRolFamiliaActual());
  const puedeEditarAlumnoCurso = !esFam && (
    (typeof esPreceptorEnCursoActual === "function" && esPreceptorEnCursoActual()) ||
    (typeof tieneRolActual === "function" && tieneRolActual("SECRETARIA"))
  );
  const puedeLabrarActa = !esFam && (
    typeof tieneAlgunRolActual === "function" &&
    tieneAlgunRolActual(["ADMIN", "DIRECTIVO", "JEFE_PR", "PRECEPTOR", "EOE"])
  );
  const tachado = esEstudianteTachado(est);
  const totFaltas = (est.inasistencias && est.inasistencias.total) || 0;
  const amb = configInformeAlumno.ambito;
  const nombreApp = obtenerEtiquetaAppWA();
  const resumenPorMateria = calcularAsistenciaPorMateriaEstudiante(est);

  const claveEst = normalizarClaveNombreAlumno(est.nombre);
  const notifsEst = (estado.notificacionesCurso || []).filter(n => {
    if (n.nombreAlumno === "CURSO COMPLETO" || n.ordenAlumno === "TODOS") return true;
    if (est.dni && n.dniAlumno && String(est.dni) === String(n.dniAlumno)) return true;
    return normalizarClaveNombreAlumno(n.nombreAlumno) === claveEst;
  });
  const pendientesLectura = notifsEst.filter(n => n.estadoLectura !== "NOTIFICADO");

  if (window._notifAlumnoIdActual !== String(est.filaHoja)) {
    window._notifAlumnoIdActual = String(est.filaHoja);
    window._notifPendExpandido = false;
    window._notifHistExpandido = false;
  }

  const subTabsValidas = ["asistencia", "calificaciones", "comunicados", "datos"];
  if (!subTabsValidas.includes(window._aluSubTabActual)) {
    window._aluSubTabActual = (esFam && pendientesLectura.length > 0) ? "comunicados" : "asistencia";
  }
  const tabActiva = window._aluSubTabActual;

  const matsIntPortal = obtenerMateriasAIntensificarInforme(est, obtenerMateriasOrdenadasVisualmente());
  const pendPreviasAct = obtenerPendientesDeEstudiante(est).filter(p => p.estado !== "ACREDITADA");
  const alertasNotasCount = matsIntPortal.length + pendPreviasAct.length;

  let html = "";

  // 1) CABECERA COMPACTA DEL ESTUDIANTE (SIEMPRE VISIBLE)
  html += `
    <div class="student-admin-bar">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <div>
          <div class="stu-name ${tachado ? 'tachado-text' : ''}" style="font-size:15.5px;">${est.orden}. ${escHtml(est.nombre)}</div>
          <div style="font-size:12px; color:#475569; margin-top:3px;">
            <strong>Curso:</strong> ${escHtml((estado.cursoActual || "").replace(/_/g, " "))} &nbsp;|&nbsp;
            <strong>DNI:</strong> ${escHtml(est.dni || "Sin cargar")} &nbsp;|&nbsp;
            <strong>Grupo:</strong> ${escHtml(est.grupo)} &nbsp;|&nbsp;
            <strong>Faltas Acumuladas:</strong> <span class="badge ${obtenerNivelColorInasistencias(totFaltas).claseBadge}">${totFaltas}</span>
          </div>
          ${(!esFam && !puedeEditarAlumnoCurso) ? `<div style="margin-top:5px;"><span class="badge badge-warn">Solo consulta</span></div>` : ''}
        </div>
        ${!esFam ? `
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${puedeLabrarActa ? `<button type="button" class="btn-outline" onclick="prepararActaDesdeAlumno(${est.filaHoja}, 'INASISTENCIAS')">📄 Labrar Acta (10/20/28)</button>
          <button type="button" class="btn-outline" onclick="prepararActaDesdeAlumno(${est.filaHoja}, 'INCOMPARECENCIA')">📄 Acta Incomparecencia</button>` : ''}
          ${puedeEditarAlumnoCurso ? `<button type="button" class="btn-outline" onclick="editarDatosEstudiante(${est.filaHoja})">✏️ Editar Orden / Nombre</button>
          ${tachado ? `<button type="button" class="btn-success-outline" onclick="alternarEstadoTachado(${est.filaHoja})">✅ Activar</button>` : `<button type="button" class="btn-danger-outline" onclick="alternarEstadoTachado(${est.filaHoja})">🚫 Tachar</button>`}` : ''}
        </div>` : ''}
      </div>
      ${(!esFam && typeof construirBotonesContactoRapidoHTML === "function") ? construirBotonesContactoRapidoHTML(est.telefonoFamilia, est.telefonoFamilia2) : ''}
    </div>
  `;

  // 2) AVISO COMPACTO DE 1 LÍNEA SI HAY COMUNICADOS PENDIENTES Y ESTÁ EN OTRA PESTAÑA
  if (pendientesLectura.length > 0 && tabActiva !== "comunicados") {
    html += `
      <div class="notif-alert-strip">
        <span>🔔 Tenés <strong>${pendientesLectura.length}</strong> comunicado(s) o citación(es) pendiente(s) de confirmación.</span>
        <button type="button" class="btn-main btn-w4b" style="padding:5px 12px; font-size:11.5px;" onclick="cambiarSubTabAlumno('comunicados')">
          Ver comunicados →
        </button>
      </div>
    `;
  }

  // 3) BARRA DE SECCIONES (PESTAÑAS LIMPIAS PARA EVITAR SCROLL INFINITO)
  const svgAsist = '<svg class="subtab-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg>';
  const svgNotas = '<svg class="subtab-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>';
  const svgCom = '<svg class="subtab-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
  const svgDatos = '<svg class="subtab-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';

  const badgePendTab = pendientesLectura.length > 0
    ? `<span class="alu-tab-badge badge-alert">${pendientesLectura.length}</span>`
    : (notifsEst.length > 0 ? `<span class="alu-tab-badge">${notifsEst.length}</span>` : '');
  const badgeNotasTab = alertasNotasCount > 0
    ? `<span class="alu-tab-badge badge-warn-dot">${alertasNotasCount}</span>`
    : '';

  const ordenTabs = esFam
    ? [
        { key: "comunicados", label: "Comunicados", svg: svgCom, badge: badgePendTab },
        { key: "asistencia", label: "Asistencia", svg: svgAsist, badge: "" },
        { key: "calificaciones", label: "Calificaciones", svg: svgNotas, badge: badgeNotasTab },
        { key: "datos", label: "Datos", svg: svgDatos, badge: "" }
      ]
    : [
        { key: "asistencia", label: "Asistencia", svg: svgAsist, badge: "" },
        { key: "calificaciones", label: "Calificaciones", svg: svgNotas, badge: badgeNotasTab },
        { key: "comunicados", label: "Comunicados", svg: svgCom, badge: badgePendTab },
        { key: "datos", label: "Datos de Familia", svg: svgDatos, badge: "" }
      ];

  html += `<div class="alu-subtabs-bar" role="tablist">`;
  ordenTabs.forEach(t => {
    html += `
      <button type="button" role="tab" aria-selected="${tabActiva === t.key ? 'true' : 'false'}" class="alu-subtab-btn ${tabActiva === t.key ? 'active' : ''}" onclick="cambiarSubTabAlumno('${t.key}')">
        ${t.svg}
        <span>${t.label}</span>
        ${t.badge}
      </button>
    `;
  });
  html += `</div>`;

  // 4) CONTENIDO DE LA SECCIÓN ACTIVA
  if (tabActiva === "asistencia") {
    html += construirSeccionGraficosAsistenciaHTML(est, resumenPorMateria);
  } else if (tabActiva === "calificaciones") {
    if (matsIntPortal.length > 0) {
      html += `
        <div style="background:#fffbeb; border:1px solid #f59e0b; border-left:5px solid #d97706; border-radius:8px; padding:10px 12px; margin-bottom:12px; color:#92400e; font-size:12.5px; line-height:1.45;">
          <strong>Debe intensificar (${matsIntPortal.length}):</strong>
          ${matsIntPortal.map(m => `${escHtml(m.nombre)} (${escHtml(m.detalle)})`).join(", ")}.
        </div>
      `;
    }

    html += construirSeccionPendientesAlumnoHTML(est, !puedeEditarAlumnoCurso);

    html += `
      <div class="scope-pill-bar" style="margin-top:4px;">
        <button type="button" class="scope-pill ${amb === 'TODO' ? 'active-TODO' : ''}" onclick="cambiarAmbitoInformeAlumno('TODO')">📋 Todas las materias</button>
        <button type="button" class="scope-pill ${amb === 'TEORIA' ? 'active-TEORIA' : ''}" onclick="cambiarAmbitoInformeAlumno('TEORIA')">📘 Solo Teoría</button>
        <button type="button" class="scope-pill ${amb === 'TALLER' ? 'active-TALLER' : ''}" onclick="cambiarAmbitoInformeAlumno('TALLER')">${obtenerIconoTallerCurso()} Solo Taller</button>
      </div>
    `;

    if (puedeEditarAlumnoCurso) html += construirBannerMigracionDicFebHTML();
    const materiasOrdenadas = obtenerMateriasOrdenadasVisualmente();
    let mostroBannerTeoria = false;
    let mostroBannerTaller = false;

    materiasOrdenadas.forEach(mat => {
      const esTal = esMateriaDeTaller(mat);
      if (amb === "TALLER" && !esTal) return;
      if (amb === "TEORIA" && esTal) return;

      if (!esTal && !mostroBannerTeoria) {
        html += `<div class="section-divider-banner divider-teoria">📘 Calificaciones — Materias de Teoría</div>`;
        mostroBannerTeoria = true;
      }
      if (esTal && !mostroBannerTaller) {
        html += `<div class="section-divider-banner divider-taller">${obtenerIconoTallerCurso()} Calificaciones — Materias de Taller</div>`;
        mostroBannerTaller = true;
      }

      const notasMat = (est.notas && est.notas[mat.indice]) || {};
      const esResumenTaller = Boolean(mat.esResumenTallerCB);
      const evIntCard = evaluarEstadoIntensificacionMateria(notasMat);

      const soloLecturaMat = esFam || (typeof puedeEditarNotasMateriaActual === 'function' ? !puedeEditarNotasMateriaActual(mat) : false);
      const docsMatAlu = esResumenTaller ? [] : obtenerDocentesDeMateria(mat, esTal ? est.grupo : "");
      const docsAluHTML = esResumenTaller
        ? construirDocentesResumenTallerCBHTML(est.grupo, true)
        : (docsMatAlu.length > 0 ? `<span class="mat-docente-inline">👩‍🏫 ${escHtml(docsMatAlu.join(" / "))}</span>` : "");
      html += `<div class="grade-card ${esResumenTaller ? 'resumen-taller-card' : ''} ${soloLecturaMat ? 'grade-card-ro' : ''}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
          <div style="display:flex; flex-direction:column; gap:2px;">
            <strong style="font-size:13px; color:#1e3a8a;">${escHtml(limpiarNombreMateria(mat.nombre))}${esResumenTaller ? ' (Promedio)' : ''}</strong>
            ${docsAluHTML}
          </div>
          <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">
            ${evIntCard.debeIntensificar ? `<span class="badge val-CI">Intensifica (${escHtml(evIntCard.detalle)})</span>` : ""}
            <span class="tag-tipo-mat ${esTal ? 'tag-tipo-taller' : 'tag-tipo-teoria'}" ${puedeEditarAlumnoCurso ? `title="Tocá para cambiar entre Teoría y Taller" onclick="alternarTipoMateriaTallerTeoria(${mat.indice})"` : ''}>${esTal ? 'Taller' : 'Teoría'}</span>
          </div>
        </div>`;

      if (soloLecturaMat) {
        html += `<div class="ro-grades-grid">`;
        SUB_CAMPOS.forEach(sc => {
          const valRaw = String(notasMat[sc.key] || "").trim();
          const clNota = obtenerClaseColorNota(valRaw);
          html += `
            <div class="ro-grade-cell ${clNota ? clNota : 'ro-empty'}">
              <span class="ro-grade-lbl">${sc.shortLabel}</span>
              <strong class="ro-grade-val">${valRaw ? escHtml(valRaw) : '—'}</strong>
            </div>`;
        });
        html += `</div>${esResumenTaller ? construirDesgloseSubModulosTallerCBHTML(est) : ""}</div>`;
      } else {
        html += `<div class="grade-inputs-grid">`;
        SUB_CAMPOS.forEach(sc => {
          const colHoja = obtenerColumnaHojaSubCampo(mat, sc);
          const etiquetaCampo = (sc.key === "final") ? `${sc.label} (Auto)` : sc.label;
          html += `<div class="mini-field"><label>${etiquetaCampo}</label><div>${crearSelectorNotaHTML(est.filaHoja, colHoja, notasMat[sc.key], sc.tipo, sc.key, esResumenTaller, notasMat, false)}</div></div>`;
        });
        html += `</div>${esResumenTaller ? construirDesgloseSubModulosTallerCBHTML(est) : ""}</div>`;
      }
    });
  } else if (tabActiva === "comunicados") {
    html += construirListaComunicadosSinDuplicarHTML(est, notifsEst, esFam, puedeEditarAlumnoCurso, puedeLabrarActa);

    if (puedeEditarAlumnoCurso) {
      html += `
        <div class="panel" style="background:#eff6ff; border:1px solid #bfdbfe; margin-bottom:14px;">
          <div class="panel-title">
            <span>Nueva Notificación o Citación (Portal + WhatsApp)</span>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">
            <button type="button" class="btn-outline" onclick="aplicarPlantillaNotificacionAlumno('10_FALTAS', ${est.filaHoja})">🔔 Plantilla 10 Faltas</button>
            <button type="button" class="btn-outline" onclick="aplicarPlantillaNotificacionAlumno('20_FALTAS', ${est.filaHoja})">⚠️ Plantilla 20 Faltas</button>
            <button type="button" class="btn-outline" onclick="aplicarPlantillaNotificacionAlumno('28_FALTAS', ${est.filaHoja})">🚨 Plantilla 28 Faltas (75%)</button>
            <button type="button" class="btn-outline" onclick="aplicarPlantillaNotificacionAlumno('CITACION_GRAL', ${est.filaHoja})">📅 Citación de Familia</button>
          </div>
          <div class="form-grid">
            <div class="form-group">
              <label>Tipo de Aviso</label>
              <select id="notifInputTipo">
                <option value="COMUNICADO">Comunicado Institucional</option>
                <option value="CITACION_10">1° Citación (10 Inasistencias)</option>
                <option value="CITACION_20">2° Citación (20 Inasistencias)</option>
                <option value="CITACION_28">3° Citación (28 Inasistencias - 75%)</option>
                <option value="CITACION_FAMILIA">Citación Presencial de Familia</option>
              </select>
            </div>
            <div class="form-group">
              <label>WhatsApp Destino ${(est.telefonoFamilia && est.telefonoFamilia2) ? `<span style="font-weight:700; text-transform:none;">(<a href="#" onclick="event.preventDefault(); document.getElementById('notifInputTelDest').value='${escHtml(est.telefonoFamilia)}';">Tel 1</a> | <a href="#" onclick="event.preventDefault(); document.getElementById('notifInputTelDest').value='${escHtml(est.telefonoFamilia2)}';">Tel 2</a>)</span>` : ""}</label>
              <input type="tel" id="notifInputTelDest" value="${escHtml(est.telefonoFamilia || est.telefonoFamilia2 || '')}" placeholder="Ej: 1154829301">
            </div>
            <div class="form-group">
              <label>Fecha de Citación (Si aplica)</label>
              <input type="date" id="notifInputFechaCit">
            </div>
            <div class="form-group">
              <label>Hora de Citación (Si aplica)</label>
              <input type="time" id="notifInputHoraCit" value="14:00">
            </div>
          </div>
          <div class="form-group" style="margin-top:8px;">
            <label>Asunto de la Notificación</label>
            <input type="text" id="notifInputAsunto" placeholder="Ej: Citación por Inasistencias Acumuladas">
          </div>
          <div class="form-group" style="margin-top:8px;">
            <label>Mensaje Oficial</label>
            <textarea id="notifInputMensaje" rows="4" placeholder="Escribí el mensaje o tocá una de las plantillas rápidas de arriba..."></textarea>
          </div>
          <div style="display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap; margin-top:10px;">
            <button type="button" class="btn-main btn-print-blue" style="padding:9px 15px; font-size:12.5px;" onclick="enviarNotificacionFamiliaUI(${est.filaHoja}, false)">
              📢 Publicar en el Portal
            </button>
            <button type="button" class="btn-main btn-w4b" style="padding:9px 16px; font-size:12.5px;" onclick="enviarNotificacionFamiliaUI(${est.filaHoja}, true)">
              💬 Publicar + Enviar por WhatsApp
            </button>
          </div>
        </div>

        <div class="report-config-card">
          <strong style="font-size:13.5px; color:#15803d;">Comunicado Individual (WhatsApp / Cuaderno)</strong>
          <div class="scope-pill-bar">
            <button type="button" class="scope-pill ${amb === 'TODO' ? 'active-TODO' : ''}" onclick="cambiarAmbitoInformeAlumno('TODO')">📋 Todo</button>
            <button type="button" class="scope-pill ${amb === 'TALLER' ? 'active-TALLER' : ''}" onclick="cambiarAmbitoInformeAlumno('TALLER')">${obtenerIconoTallerCurso()} Solo Taller</button>
            <button type="button" class="scope-pill ${amb === 'TEORIA' ? 'active-TEORIA' : ''}" onclick="cambiarAmbitoInformeAlumno('TEORIA')">📘 Solo Teoría</button>
          </div>
          <div class="form-grid">
            <div class="form-group">
              <label>WhatsApp Familiar ${(est.telefonoFamilia && est.telefonoFamilia2) ? `<span style="font-weight:700; text-transform:none;">(<a href="#" onclick="event.preventDefault(); document.getElementById('infTelefonoPadre').value='${escHtml(est.telefonoFamilia)}'; actualizarConfigInformeDesdeInputs();">Tel 1</a> | <a href="#" onclick="event.preventDefault(); document.getElementById('infTelefonoPadre').value='${escHtml(est.telefonoFamilia2)}'; actualizarConfigInformeDesdeInputs();">Tel 2</a>)</span>` : ""}</label>
              <input type="tel" id="infTelefonoPadre" placeholder="Ej: 1154829301" value="${escHtml(configInformeAlumno.telefonoPadre || est.telefonoFamilia || est.telefonoFamilia2 || "")}" oninput="actualizarConfigInformeDesdeInputs()">
            </div>
            <div class="form-group">
              <label>📲 App de WhatsApp</label>
              <select id="infTipoAppWA" onchange="cambiarPreferenciaAppWA(this.value)">
                <option value="W4B" ${preferenciaAppWA === "W4B" ? "selected" : ""}>WhatsApp Business</option>
                <option value="PERSONAL" ${preferenciaAppWA === "PERSONAL" ? "selected" : ""}>WhatsApp Personal (Común)</option>
              </select>
            </div>
            <div class="form-group"><label>Fechas Teoría Extra</label><input type="text" id="infFechasExtraTeo" value="${escHtml(configInformeAlumno.fechasExtraTeo || "")}" oninput="actualizarConfigInformeDesdeInputs()"></div>
            <div class="form-group"><label>Fechas Taller Extra</label><input type="text" id="infFechasExtraTal" value="${escHtml(configInformeAlumno.fechasExtraTal || "")}" oninput="actualizarConfigInformeDesdeInputs()"></div>
            <div class="form-group"><label>Nota Opcional</label><input type="text" id="infNotaAdicional" value="${escHtml(configInformeAlumno.notaAdicional || "")}" oninput="actualizarConfigInformeDesdeInputs()"></div>
          </div>
          <div class="action-buttons" style="margin-top:10px;">
            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap:8px;">
              <button type="button" class="btn-main btn-w4b" onclick="enviarInformeAlumnoImagenWhatsApp()">🖼️ Enviar Imagen por WhatsApp</button>
              <button type="button" class="btn-main btn-print-blue" onclick="imprimirComunicadoAlumnoActual()">🖨️ Imprimir / PDF</button>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" id="btnEnviarWAAlumno" class="btn-outline" style="flex:1;" onclick="enviarInformeAlumnoWhatsApp()">💬 Enviar texto por ${nombreApp}</button>
              <button type="button" class="btn-outline" style="flex:1;" onclick="copiarInformeAlumnoPortapapeles()">📋 Copiar Texto</button>
              <button type="button" class="btn-outline" style="flex:1;" onclick="imprimirComunicadosCursoCompleto()">🖨️ Lote Todo el Curso</button>
            </div>
          </div>
          <div class="wa-preview-box" id="waAlumnoPreviewBox">${escHtml(construirMensajeWhatsAppAlumno(est))}</div>
        </div>
      `;
    }
  } else if (tabActiva === "datos") {
    if (esFam) {
      html += `
        <div class="panel" style="background:#f8fafc; border:1px solid #cbd5e1; margin-bottom:14px;">
          <div class="panel-title" style="margin-bottom:10px;">
            <span>Mis Datos de Contacto</span>
          </div>
          <div id="famEditPropioError" style="display:none; background:#fee2e2; color:#b91c1c; padding:8px 10px; border-radius:8px; font-size:12px; font-weight:700; margin-bottom:10px;"></div>
          <div class="form-grid">
            <div class="form-group">
              <label>Adulto Responsable</label>
              <input type="text" id="famPropAdulto" placeholder="Apellido y Nombre" value="${escHtml(est.adultoResponsable || '')}">
            </div>
            <div class="form-group">
              <label>Domicilio</label>
              <input type="text" id="famPropDomicilio" placeholder="Calle, altura y localidad" value="${escHtml(est.domicilio || '')}">
            </div>
            <div class="form-group">
              <label>Tel. Madre / Tutor 1</label>
              <input type="tel" id="famPropTel1" inputmode="tel" placeholder="Ej: 1154829301" value="${escHtml(est.telefonoFamilia || '')}">
            </div>
            <div class="form-group">
              <label>Tel. Padre / Tutor 2</label>
              <input type="tel" id="famPropTel2" inputmode="tel" placeholder="Ej: 1167392048" value="${escHtml(est.telefonoFamilia2 || '')}">
            </div>
            <div class="form-group">
              <label>Email de contacto</label>
              <input type="email" id="famPropEmail" placeholder="familia@email.com" value="${escHtml(est.emailFamilia || estado.usuarioActual?.emailAbc || '')}">
            </div>
          </div>
          <div style="display:flex; justify-content:flex-end; margin-top:12px;">
            <button type="button" id="btnGuardarDatosContactoFamPropio" class="btn-main btn-w4b" style="padding:10px 18px; font-size:13px;" onclick="guardarDatosContactoFamiliaPropioUI('${escHtml(est._uuid || '')}')">
              💾 Guardar mis datos de contacto
            </button>
          </div>
        </div>
      `;
    } else if (puedeEditarAlumnoCurso) {
      html += `
        <div class="panel" style="background:#f8fafc; border:1px solid #93c5fd; margin-bottom:14px;">
          <div class="panel-title">
            <span>Datos de Familia y Acceso</span>
            ${est.datosFamiliaVerificados
              ? `<span class="badge badge-ok">✅ Verificado por la familia${est.datosFamiliaVerificadosEn ? ' (' + escHtml(est.datosFamiliaVerificadosEn) + ')' : ''}</span>`
              : `<span class="badge" style="background:#f1f5f9; color:#64748b;">⏳ Pendiente de verificación familiar</span>`}
          </div>
          <div class="form-grid">
            <div class="form-group">
              <label>DNI del Estudiante</label>
              <input type="text" id="famInputDni" placeholder="Solo números, ej: 47839104" value="${escHtml(est.dni || '')}">
            </div>
            <div class="form-group">
              <label>Adulto Responsable (Apellido y Nombre)</label>
              <input type="text" id="famInputAdulto" placeholder="Ej: FERREYRA, VALERIA" value="${escHtml(est.adultoResponsable || '')}">
            </div>
            <div class="form-group">
              <label>Email de la Familia</label>
              <input type="email" id="famInputEmail" placeholder="familia@email.com" value="${escHtml(est.emailFamilia || '')}">
            </div>
            <div class="form-group">
              <label>Tel. Madre / Tutor 1 (WhatsApp)</label>
              <div class="dp-tel-wrap">
                <input type="tel" id="famInputTel" placeholder="Ej: 1154829301" value="${escHtml(est.telefonoFamilia || '')}" style="flex:1; min-width:0;">
                ${typeof construirMiniAccionesTelefonoHTML === "function" ? construirMiniAccionesTelefonoHTML(est.telefonoFamilia, "Tutor 1") : ""}
              </div>
            </div>
            <div class="form-group">
              <label>Tel. Padre / Tutor 2 (WhatsApp)</label>
              <div class="dp-tel-wrap">
                <input type="tel" id="famInputTel2" placeholder="Ej: 1167392048" value="${escHtml(est.telefonoFamilia2 || '')}" style="flex:1; min-width:0;">
                ${typeof construirMiniAccionesTelefonoHTML === "function" ? construirMiniAccionesTelefonoHTML(est.telefonoFamilia2, "Tutor 2") : ""}
              </div>
            </div>
          </div>
          <div style="display:flex; justify-content:flex-end; align-items:center; flex-wrap:wrap; gap:8px; margin-top:10px;">
            <button type="button" class="btn-main btn-print-blue" style="padding:8px 14px; font-size:12.5px;" onclick="guardarDatosFamiliaUI(${est.filaHoja})">
              💾 Guardar Datos de Familia
            </button>
          </div>
        </div>
      `;
    } else {
      html += `
        <div class="panel" style="background:#f8fafc; border:1px solid #cbd5e1; margin-bottom:14px;">
          <div class="panel-title" style="margin-bottom:8px;">
            <span>📞 Datos de Familia (Solo lectura)</span>
          </div>
          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:10px; font-size:12.5px; color:#1e293b;">
            <div><strong>Adulto Responsable:</strong><br>${escHtml(est.adultoResponsable || "Sin cargar")}</div>
            <div><strong>DNI:</strong><br>${escHtml(est.dni || "Sin cargar")}</div>
            <div><strong>Domicilio:</strong><br>${escHtml(est.domicilio || "Sin cargar")}</div>
            <div><strong>Tel. Madre / Tutor 1:</strong><br>${escHtml(est.telefonoFamilia || "Sin cargar")} ${typeof construirMiniAccionesTelefonoHTML === "function" ? construirMiniAccionesTelefonoHTML(est.telefonoFamilia, "Tutor 1") : ""}</div>
            <div><strong>Tel. Padre / Tutor 2:</strong><br>${escHtml(est.telefonoFamilia2 || "Sin cargar")} ${typeof construirMiniAccionesTelefonoHTML === "function" ? construirMiniAccionesTelefonoHTML(est.telefonoFamilia2, "Tutor 2") : ""}</div>
            <div><strong>Email:</strong><br>${escHtml(est.emailFamilia || "Sin cargar")}</div>
          </div>
        </div>
      `;
    }
  }

  cont.innerHTML = html;
}

let estadoGeneradorActa = {
  filaHojaAlumno: 0,         // Número de fila del alumno o "BLANCO" para plantilla vacía a mano
  tipoActa: "INASISTENCIAS", // INASISTENCIAS | INCOMPARECENCIA
  escalonForzado: "AUTO",    // AUTO | 10 | 20 | 28
  fechaActa: "",
  horaActa: "14:00",
  fechaCitacionPrevia: "",
  horaCitacionPrevia: "",
  adultoResponsable: "",
  dniAdulto: "",
  autoridades: "",
  cuerpoEditable: ""
};

function esModoActaEnBlanco() {
  return String(estadoGeneradorActa.filaHojaAlumno) === "BLANCO";
}

function inicializarValoresGeneradorActa() {
  const hoy = new Date();
  const dd = String(hoy.getDate()).padStart(2, "0");
  const mm = String(hoy.getMonth() + 1).padStart(2, "0");
  const yyyy = hoy.getFullYear();
  if (!estadoGeneradorActa.fechaActa) {
    estadoGeneradorActa.fechaActa = `${dd}/${mm}/${yyyy}`;
  }
  if (!estadoGeneradorActa.autoridades) {
    const prec = document.getElementById("asistPreceptor")?.value.trim() || "Preceptoría";
    estadoGeneradorActa.autoridades = `Equipo de Conducción, E.O.E. y Preceptor/a ${prec}`;
  }
}

function activarActaEnBlancoParaImprimir() {
  inicializarValoresGeneradorActa();
  estadoGeneradorActa.filaHojaAlumno = "BLANCO";
  regenerarTextoBaseActa();
  renderVistaActas();
  mostrarToast("📝 Modo Acta en Blanco activado (listo para imprimir y completar a mano)");
}

function prepararActaDesdeAlumno(filaHoja, tipoActa = "INASISTENCIAS", fechaCit = "", horaCit = "") {
  inicializarValoresGeneradorActa();
  estadoGeneradorActa.filaHojaAlumno = Number(filaHoja);
  estadoGeneradorActa.tipoActa = tipoActa;
  estadoGeneradorActa.escalonForzado = "AUTO";

  const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(filaHoja));
  if (est) {
    estadoGeneradorActa.adultoResponsable = est.adultoResponsable || "";
    if (fechaCit) {
      estadoGeneradorActa.fechaCitacionPrevia = fechaCit;
      estadoGeneradorActa.horaCitacionPrevia = horaCit || "14:00";
    } else {
      const claveEst = normalizarClaveNombreAlumno(est.nombre);
      const ultCit = (estado.notificacionesCurso || []).find(
        n => normalizarClaveNombreAlumno(n.nombreAlumno) === claveEst && n.fechaCitacion
      );
      if (ultCit) {
        estadoGeneradorActa.fechaCitacionPrevia = ultCit.fechaCitacion;
        estadoGeneradorActa.horaCitacionPrevia = ultCit.horaCitacion || "14:00";
      } else {
        estadoGeneradorActa.fechaCitacionPrevia = estadoGeneradorActa.fechaActa;
        estadoGeneradorActa.horaCitacionPrevia = "13:30";
      }
    }
  }

  regenerarTextoBaseActa();
  mostrarVista("actas");
}

function determinarEscalonInasistencias(totFaltas) {
  if (estadoGeneradorActa.escalonForzado !== "AUTO") {
    return Number(estadoGeneradorActa.escalonForzado);
  }
  if (esModoActaEnBlanco()) return 10;
  if (totFaltas >= 28) return 28;
  if (totFaltas >= 20) return 20;
  return 10;
}

function regenerarTextoBaseActa() {
  inicializarValoresGeneradorActa();

  // 1. MODO PLANTILLA EN BLANCO (PARA COMPLETAR A MANO EN CUALQUIER CURSO O ESTUDIANTE)
  if (esModoActaEnBlanco()) {
    const escalonBlanco = determinarEscalonInasistencias(0);

    if (estadoGeneradorActa.tipoActa === "INCOMPARECENCIA") {
      estadoGeneradorActa.cuerpoEditable =
        `En la ciudad de San Fernando, a los ______ días del mes de ________________ de 202___, siendo las ____:____ hs., reunidos en la sede de la E.E.S.T. N° 2, las autoridades intervinientes: ________________________________________________________________________, se procede a labrar la presente ACTA DE INCOMPARECENCIA en el marco del Decreto N° 2299/11 y la Resolución N° 1650/24.\n\n` +
        `MOTIVO: Dejar constancia formal de la incomparecencia del adulto responsable a la citación cursada por el registro de inasistencias acumuladas del/de la estudiante.\n\n` +
        `DESARROLLO: En el día de la fecha, se deja constancia de que el/la Sr./Sra. ________________________________________, adulto responsable del/de la estudiante ________________________________________ (DNI N° ____________________) de ______ Año ______ División (Grupo ________), no se ha presentado en el establecimiento. Se verifica que la familia había sido debidamente notificada de esta reunión a través del Cuaderno de Comunicados enviado con fecha ____/____/202___, registrando a la fecha un total de ________ inasistencias institucionales.\n\n` +
        `CONCLUSIONES Y ACUERDOS INSTITUCIONALES:\n` +
        `1. Se labra la presente acta para respaldar el accionar institucional y se archiva en el Legajo del estudiante.\n` +
        `2. Se procede a realizar una nueva citación formal a la familia mediante el Cuaderno de Comunicados para garantizar la firma del compromiso de asistencia a clases, dando intervención al Equipo de Orientación Escolar (E.O.E.).\n\n` +
        `Sin más temas que tratar, se da por finalizada el acta a las ____:____ hs. Se labran dos (2) ejemplares de un mismo tenor, firmas y aclaración de las mismas.`;
      return;
    }

    if (escalonBlanco === 10 || escalonBlanco === 20) {
      const txtUmbral = estadoGeneradorActa.escalonForzado === "AUTO"
        ? "______ (10 / 20)"
        : String(escalonBlanco);
      estadoGeneradorActa.cuerpoEditable =
        `En la ciudad de San Fernando, a los ______ días del mes de ________________ de 202___, siendo las ____:____ hs., reunidos en la sede de la E.E.S.T. N° 2, las autoridades intervinientes: ________________________________________________________________________, y el/la Sr./Sra. ________________________________________ (DNI N° ____________________), adulto responsable del/de la estudiante ________________________________________ de ______ Año ______ División (Grupo ________), se procede a labrar la presente Acta en el marco del Decreto N° 2299/11 y la Resolución N° 1650/24.\n\n` +
        `MOTIVO: Notificación por haber alcanzado las ${txtUmbral} inasistencias acumuladas y firma del compromiso de asistencia a clases.\n\n` +
        `DESARROLLO: En el día de la fecha se hace presente el adulto responsable en respuesta a la citación enviada a través del Cuaderno de Comunicados. Se informa a la familia que el/la estudiante registra a la fecha un total de ________ inasistencias institucionales. Cedida la palabra al familiar, manifiesta que:\n` +
        `________________________________________________________________________________________________________________________\n` +
        `________________________________________________________________________________________________________________________\n` +
        `________________________________________________________________________________________________________________________\n` +
        `Se deja constancia de que toda documentación entregada por la familia se incorpora al Legajo del estudiante.\n\n` +
        `CONCLUSIONES Y ACUERDOS INSTITUCIONALES:\n` +
        `1. El adulto responsable se notifica de las inasistencias registradas y se compromete a garantizar la asistencia regular y puntual del/de la estudiante a clases, recordando que el límite anual es de 28 inasistencias.\n` +
        `2. La familia se compromete a mantener comunicación mediante el Cuaderno de Comunicados y presentar en Preceptoría las constancias correspondientes en caso de inasistencia.\n` +
        `3. Observaciones: ______________________________________________________________________________________________________\n\n` +
        `Sin más temas que tratar, se da por finalizada el acta a las ____:____ hs. Se labran dos (2) ejemplares de un mismo tenor, firmas y aclaración de las mismas.`;
      return;
    }

    // Plantilla en blanco para 28 inasistencias (75% por materia)
    estadoGeneradorActa.cuerpoEditable =
      `En la ciudad de San Fernando, a los ______ días del mes de ________________ de 202___, siendo las ____:____ hs., reunidos en la sede de la E.E.S.T. N° 2, las autoridades intervinientes: ________________________________________________________________________, y el/la Sr./Sra. ________________________________________ (DNI N° ____________________), adulto responsable del/de la estudiante ________________________________________ de ______ Año ______ División (Grupo ________), se procede a labrar la presente Acta en el marco del Decreto N° 2299/11 y la Resolución N° 1650/24.\n\n` +
      `MOTIVO: Notificación por haber alcanzado el límite de 28 inasistencias institucionales (Total registrado: ________) y aplicación del 75% de asistencia por materia.\n\n` +
      `DESARROLLO: En el día de la fecha se hace presente el adulto responsable en respuesta a la citación enviada a través del Cuaderno de Comunicados. Se informa a la familia que el/la estudiante continúa como alumno/a regular, pero al haber alcanzado las 28 inasistencias pasa a contabilizarse el 75% de asistencia sobre las clases efectivamente dictadas en cada materia. En aquellas materias donde no alcance el 75% de asistencia, deberá concurrir a las instancias de intensificación correspondientes. Cedida la palabra al familiar, manifiesta que:\n` +
      `________________________________________________________________________________________________________________________\n` +
      `________________________________________________________________________________________________________________________\n\n` +
      `MATERIAS OBSERVADAS / ESTADO DE ASISTENCIA POR MATERIA:\n` +
      `________________________________________________________________________________________________________________________\n` +
      `________________________________________________________________________________________________________________________\n\n` +
      `CONCLUSIONES Y ACUERDOS INSTITUCIONALES:\n` +
      `1. Se acuerda un Plan de Continuidad Pedagógica Personalizado con seguimiento de Preceptoría y del Equipo de Orientación Escolar (E.O.E.).\n` +
      `2. La familia se notifica mediante la presente acta y el Cuaderno de Comunicados, comprometiéndose a sostener la asistencia del/de la estudiante durante el resto del ciclo lectivo.\n\n` +
      `Sin más temas que tratar, se da por finalizada el acta a las ____:____ hs. Se labran dos (2) ejemplares de un mismo tenor, firmas y aclaración de las mismas.`;
    return;
  }

  // 2. MODO AUTOMÁTICO CON DATOS DEL ESTUDIANTE SELECCIONADO
  const listaEst = estado.estudiantes || [];
  let est = listaEst.find(e => e.filaHoja === Number(estadoGeneradorActa.filaHojaAlumno));
  if (!est && listaEst.length > 0) {
    est = listaEst[0];
    estadoGeneradorActa.filaHojaAlumno = est.filaHoja;
  }
  if (!est) return;

  const cursoLimpio = (estado.cursoActual || "").replace(/_/g, " ");
  const totFaltas = (est.inasistencias && est.inasistencias.total) || 0;
  const adulto = estadoGeneradorActa.adultoResponsable || est.adultoResponsable || "___________________________";
  const dniAlu = est.dni || "___________";
  const resumenMeses = obtenerResumenMensualAbreviado(est) || "Sin detalle mensual";

  if (estadoGeneradorActa.tipoActa === "INCOMPARECENCIA") {
    const fCit = estadoGeneradorActa.fechaCitacionPrevia || estadoGeneradorActa.fechaActa;
    const hCit = estadoGeneradorActa.horaCitacionPrevia || "14:00";
    estadoGeneradorActa.cuerpoEditable =
      `En la ciudad de San Fernando, a los ${estadoGeneradorActa.fechaActa}, siendo las ${estadoGeneradorActa.horaActa} hs., reunidos en la sede de la E.E.S.T. N° 2, las autoridades intervinientes (${estadoGeneradorActa.autoridades}), se procede a labrar la presente ACTA DE INCOMPARECENCIA en el marco del Decreto N° 2299/11 y la Resolución N° 1650/24.\n\n` +
      `MOTIVO: Dejar constancia formal de la incomparecencia del adulto responsable a la citación cursada por el registro de inasistencias acumuladas del/de la estudiante.\n\n` +
      `DESARROLLO: En el día de la fecha, se deja constancia de que el/la Sr./Sra. ${adulto}, adulto responsable del/de la estudiante ${est.nombre} (DNI N° ${dniAlu}) de ${cursoLimpio} (${est.grupo}), no se ha presentado en el establecimiento a la reunión citada para el día ${fCit} a las ${hCit} hs. Se verifica que la familia había sido debidamente notificada de esta reunión a través del Cuaderno de Comunicados, registrando a la fecha un total de ${totFaltas} inasistencias institucionales.\n\n` +
      `CONCLUSIONES Y ACUERDOS INSTITUCIONALES:\n` +
      `1. Se labra la presente acta para respaldar el accionar institucional y se archiva en el Legajo del estudiante.\n` +
      `2. Se procede a realizar una nueva citación formal a la familia mediante el Cuaderno de Comunicados para garantizar la firma del compromiso de asistencia a clases, dando intervención al Equipo de Orientación Escolar (E.O.E.).\n\n` +
      `Sin más temas que tratar, se da por finalizada el acta en el lugar y fecha indicados. Se labran dos (2) ejemplares de un mismo tenor, firmas y aclaración de las mismas.`;
    return;
  }

  // ACTA DE NOTIFICACIÓN DE INASISTENCIAS ACUMULADAS (10, 20 y 28)
  const escalon = determinarEscalonInasistencias(totFaltas);
  if (escalon === 10 || escalon === 20) {
    estadoGeneradorActa.cuerpoEditable =
      `En la ciudad de San Fernando, a los ${estadoGeneradorActa.fechaActa}, siendo las ${estadoGeneradorActa.horaActa} hs., reunidos en la sede de la E.E.S.T. N° 2, las autoridades intervinientes (${estadoGeneradorActa.autoridades}) y el/la Sr./Sra. ${adulto}, adulto responsable del/de la estudiante ${est.nombre} (DNI N° ${dniAlu}) de ${cursoLimpio} (${est.grupo}), se procede a labrar la presente Acta en el marco del Decreto N° 2299/11 y la Resolución N° 1650/24.\n\n` +
      `MOTIVO: Notificación por haber alcanzado las ${escalon} inasistencias acumuladas y firma del compromiso de asistencia a clases.\n\n` +
      `DESARROLLO: En el día de la fecha se hace presente el adulto responsable en respuesta a la citación enviada a través del Cuaderno de Comunicados. Se informa a la familia que el/la estudiante registra a la fecha un total de ${totFaltas} inasistencias institucionales acumuladas (Detalle por mes: ${resumenMeses}). Se conversa sobre los motivos de las ausencias y se recuerda la importancia de sostener la asistencia regular tanto en Teoría como en Taller, teniendo en cuenta que el límite anual es de 28 inasistencias. Toda constancia o documentación entregada por la familia se incorpora al Legajo del estudiante.\n\n` +
      `CONCLUSIONES Y ACUERDOS INSTITUCIONALES:\n` +
      `1. El adulto responsable se notifica de las inasistencias registradas y se compromete a garantizar la asistencia regular y puntual del/de la estudiante a clases.\n` +
      `2. La familia se compromete a mantener comunicación mediante el Cuaderno de Comunicados y presentar en Preceptoría las constancias correspondientes en caso de inasistencia.\n` +
      `3. Se realizará el seguimiento de asistencia desde Preceptoría y el Equipo de Orientación Escolar (E.O.E.).\n\n` +
      `Sin más temas que tratar, se da por finalizada el acta en el lugar y fecha indicados. Se labran dos (2) ejemplares de un mismo tenor, firmas y aclaración de las mismas.`;
  } else {
    // Escalón 28 inasistencias: Rige el 75% de asistencia por materia sobre clases efectivamente dictadas
    const resumen75 = calcularAsistenciaPorMateriaEstudiante(est);
    const lineasMat = resumen75.map(r =>
      `• ${r.nombre}: ${r.asistidasEfectivas}/${r.clasesDictadas} clases asistidas (${r.porcentaje}%) — ${r.enRegla75 ? 'Cumple >=75%' : 'Debe intensificar (<75%)'}`
    ).join("\n");

    estadoGeneradorActa.cuerpoEditable =
      `En la ciudad de San Fernando, a los ${estadoGeneradorActa.fechaActa}, siendo las ${estadoGeneradorActa.horaActa} hs., reunidos en la sede de la E.E.S.T. N° 2, las autoridades intervinientes (${estadoGeneradorActa.autoridades}) y el/la Sr./Sra. ${adulto}, adulto responsable del/de la estudiante ${est.nombre} (DNI N° ${dniAlu}) de ${cursoLimpio} (${est.grupo}), se procede a labrar la presente Acta en el marco del Decreto N° 2299/11 y la Resolución N° 1650/24.\n\n` +
      `MOTIVO: Notificación por haber alcanzado el límite de 28 inasistencias institucionales (Total registrado: ${totFaltas}) y aplicación del 75% de asistencia por materia.\n\n` +
      `DESARROLLO: En el día de la fecha se hace presente el adulto responsable en respuesta a la citación enviada a través del Cuaderno de Comunicados. Se informa a la familia que, al haber alcanzado el límite de 28 inasistencias anuales, el/la estudiante continúa como alumno/a regular debiendo asistir normalmente a clases, pero a partir de esta instancia pasa a contabilizarse el 75% de asistencia sobre las clases efectivamente dictadas en cada materia. En aquellas materias donde no alcance el 75% de asistencia, deberá concurrir a las instancias de intensificación correspondientes.\n\n` +
      `REGISTRO ACTUAL DE ASISTENCIA POR MATERIA:\n${lineasMat || 'Sin partes registrados.'}\n\n` +
      `CONCLUSIONES Y ACUERDOS INSTITUCIONALES:\n` +
      `1. Se acuerda un Plan de Continuidad Pedagógica Personalizado con seguimiento de Preceptoría y del Equipo de Orientación Escolar (E.O.E.).\n` +
      `2. La familia se notifica mediante la presente acta y a través del Cuaderno de Comunicados de las materias que requieren recuperar asistencia, comprometiéndose a sostener la concurrencia del/de la estudiante durante el resto del ciclo lectivo.\n\n` +
      `Sin más temas que tratar, se da por finalizada el acta en el lugar y fecha indicados. Se labran dos (2) ejemplares de un mismo tenor, firmas y aclaración de las mismas.`;
  }
}

function alCambiarSelectorAlumnoActa(nuevoValor) {
  if (nuevoValor === "BLANCO") {
    estadoGeneradorActa.filaHojaAlumno = "BLANCO";
    estadoGeneradorActa.adultoResponsable = "";
  } else {
    estadoGeneradorActa.filaHojaAlumno = Number(nuevoValor);
    const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(nuevoValor));
    if (est) {
      estadoGeneradorActa.adultoResponsable = est.adultoResponsable || "";
    }
  }
  regenerarTextoBaseActa();
  renderVistaActas();
}

function alCambiarTipoOEscalonActa() {
  estadoGeneradorActa.tipoActa = document.getElementById("actaSelectTipo")?.value || "INASISTENCIAS";
  estadoGeneradorActa.escalonForzado = document.getElementById("actaSelectEscalon")?.value || "AUTO";
  regenerarTextoBaseActa();
  renderVistaActas();
}

function sincronizarCamposActaDesdeDOM() {
  estadoGeneradorActa.fechaActa = document.getElementById("actaInputFecha")?.value.trim() || estadoGeneradorActa.fechaActa;
  estadoGeneradorActa.horaActa = document.getElementById("actaInputHora")?.value.trim() || estadoGeneradorActa.horaActa;
  estadoGeneradorActa.adultoResponsable = document.getElementById("actaInputAdulto")?.value.trim() || "";
  estadoGeneradorActa.autoridades = document.getElementById("actaInputAutoridades")?.value.trim() || "";
  estadoGeneradorActa.cuerpoEditable = document.getElementById("actaTextareaCuerpo")?.value || "";

  const preview = document.getElementById("actaPreviewSheetContainer");
  if (preview) preview.innerHTML = construirDocumentoActaOficialHTML();
}

function construirDocumentoActaOficialHTML() {
  const enBlanco = esModoActaEnBlanco();
  const est = !enBlanco
    ? ((estado.estudiantes || []).find(e => e.filaHoja === Number(estadoGeneradorActa.filaHojaAlumno)) || (estado.estudiantes || [])[0])
    : null;

  const cursoLimpio = enBlanco ? "____________________" : (estado.cursoActual || "").replace(/_/g, " ");
  const totFaltas = (!enBlanco && est && est.inasistencias) ? est.inasistencias.total : "________";
  const escalon = determinarEscalonInasistencias(Number(totFaltas) || 0);

  let tituloActa = "";
  if (estadoGeneradorActa.tipoActa === "INCOMPARECENCIA") {
    tituloActa = "ACTA DE INCOMPARECENCIA DE ADULTO RESPONSABLE";
  } else if (enBlanco && estadoGeneradorActa.escalonForzado === "AUTO") {
    tituloActa = "ACTA DE NOTIFICACIÓN DE INASISTENCIAS ACUMULADAS";
  } else {
    tituloActa = `ACTA DE NOTIFICACIÓN DE INASISTENCIAS ACUMULADAS (${escalon === 28 ? '28 INASISTENCIAS — RIGE 75% POR MATERIA' : escalon + ' INASISTENCIAS'})`;
  }

  const fechaMostrar = enBlanco ? "____/____/202___" : estadoGeneradorActa.fechaActa;
  const horaMostrar = enBlanco ? "____:____" : estadoGeneradorActa.horaActa;

  const tiraEstudianteHTML = enBlanco
    ? `
      <div style="border:1px solid #000; padding:8px 10px; margin-bottom:14px; font-size:12px; background:#f8fafc; line-height:1.8;">
        <strong>ESTUDIANTE:</strong> ________________________________________________ &nbsp;|&nbsp;
        <strong>DNI N°:</strong> ________________________<br>
        <strong>CURSO / GRUPO:</strong> ________________________ &nbsp;|&nbsp;
        <strong>INASISTENCIAS ACUMULADAS:</strong> ____________ &nbsp;|&nbsp;
        <strong>ACTA N°:</strong> ________
      </div>
    `
    : `
      <div style="border:1px solid #000; padding:6px 10px; margin-bottom:12px; font-size:12px; background:#f8fafc;">
        <strong>ESTUDIANTE:</strong> ${est ? (est.orden + '. ' + est.nombre) : ''} &nbsp;|&nbsp;
        <strong>DNI:</strong> ${(est && est.dni) ? est.dni : "___________"} &nbsp;|&nbsp;
        <strong>CURSO / GRUPO:</strong> ${cursoLimpio} (${(est && est.grupo) ? est.grupo : "-"}) &nbsp;|&nbsp;
        <strong>INASISTENCIAS ACUMULADAS:</strong> ${totFaltas}
      </div>
    `;

  // BLOQUE DE FIRMAS SEGÚN TIPO DE ACTA (SIN FIRMA DEL ESTUDIANTE EN NINGÚN CASO)
  let firmasHTML = "";
  if (estadoGeneradorActa.tipoActa === "INCOMPARECENCIA") {
    // En Incomparecencia el adulto responsable no asistió: solo firman las autoridades de la institución
    firmasHTML = `
      <div class="acta-sign-grid" style="grid-template-columns: repeat(2, 1fr);">
        <div>
          <div class="acta-sign-line">
            Firma y Aclaración — Preceptor/a Interviniente<br>
            <small>E.E.S.T. N° 2 San Fernando</small>
          </div>
        </div>
        <div>
          <div class="acta-sign-line">
            Firma y Aclaración — Equipo Directivo / Jefe de Preceptores / E.O.E.<br>
            <small>E.E.S.T. N° 2 San Fernando</small>
          </div>
        </div>
      </div>
    `;
  } else {
    // En Notificación de Inasistencias firman el Adulto Responsable y las Autoridades (sin firma del alumno)
    const aclaracionAdulto = enBlanco
      ? "Aclaración y DNI N°: ___________________________"
      : (estadoGeneradorActa.adultoResponsable ? `${estadoGeneradorActa.adultoResponsable} — DNI: _______________` : "Aclaración y DNI N°: ___________________________");

    firmasHTML = `
      <div class="acta-sign-grid" style="grid-template-columns: repeat(3, 1fr);">
        <div>
          <div class="acta-sign-line">
            Firma del Adulto Responsable<br>
            <small>${aclaracionAdulto}</small>
          </div>
        </div>
        <div>
          <div class="acta-sign-line">
            Firma y Aclaración — Preceptor/a<br>
            <small>E.E.S.T. N° 2 San Fernando</small>
          </div>
        </div>
        <div>
          <div class="acta-sign-line">
            Firma y Aclaración — Equipo Directivo / E.O.E.<br>
            <small>E.E.S.T. N° 2 San Fernando</small>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="acta-preview-sheet">
      <div class="acta-header-oficial">
        <div class="print-crest-hdr">
          <img src="logo.png" class="print-crest-md" alt="" onerror="this.style.display='none'">
          <div>
            <div style="font-size:14px; font-weight:bold; text-transform:uppercase;">Dirección General de Cultura y Educación — Provincia de Buenos Aires</div>
            <div style="font-size:15px; font-weight:900;">E.E.S.T. N° 2 "Pbro. Dr. Manuel de San Ginés" — Distrito San Fernando</div>
            <div style="font-size:11.5px;">Estados Administrativos Escolares — Registro de Actas Institucionales</div>
          </div>
        </div>
        <div style="text-align:right; font-size:11.5px; font-weight:bold;">
          Fecha: ${fechaMostrar} · ${horaMostrar} hs.<br>
          ${enBlanco ? "Ciclo Lectivo: 202___" : escHtml(obtenerMetadatosEncabezadoImpresion().ciclo)}<br>
          Curso: ${cursoLimpio}${(!enBlanco && est && est.grupo && (typeof esGrupoSinAsignar !== "function" || !esGrupoSinAsignar(est.grupo))) ? " · " + escHtml(est.grupo) : ""}
        </div>
      </div>

      <h3 style="text-align:center; font-size:14px; text-decoration:underline; margin:10px 0 14px 0; text-transform:uppercase;">
        ${tituloActa}
      </h3>

      ${tiraEstudianteHTML}

      <div style="white-space:pre-wrap; text-align:justify; font-size:12.5px; line-height:1.6;">${estadoGeneradorActa.cuerpoEditable}</div>

      ${firmasHTML}
    </div>
  `;
}

function renderVistaActas() {
  const cont = document.getElementById("contenedorGeneradorActas");
  const contHist = document.getElementById("tablaHistorialActasCurso");
  if (!cont) return;

  inicializarValoresGeneradorActa();
  const listaEst = estado.estudiantes || [];

  if (!esModoActaEnBlanco()) {
    if (listaEst.length === 0) {
      estadoGeneradorActa.filaHojaAlumno = "BLANCO";
      regenerarTextoBaseActa();
    } else if (!estadoGeneradorActa.filaHojaAlumno || !listaEst.some(e => e.filaHoja === Number(estadoGeneradorActa.filaHojaAlumno))) {
      estadoGeneradorActa.filaHojaAlumno = listaEst[0].filaHoja;
      estadoGeneradorActa.adultoResponsable = listaEst[0].adultoResponsable || "";
      regenerarTextoBaseActa();
    } else if (!estadoGeneradorActa.cuerpoEditable) {
      regenerarTextoBaseActa();
    }
  } else if (!estadoGeneradorActa.cuerpoEditable) {
    regenerarTextoBaseActa();
  }

  const enBlanco = esModoActaEnBlanco();
  const estActual = !enBlanco
    ? (listaEst.find(e => e.filaHoja === Number(estadoGeneradorActa.filaHojaAlumno)) || listaEst[0])
    : null;
  const totFaltas = (estActual && estActual.inasistencias) ? (estActual.inasistencias.total || 0) : 0;

  let optsAlumnos = `<option value="BLANCO" ${enBlanco ? 'selected' : ''}>📝 ACTA EN BLANCO (Para completar a mano — Cualquier curso/alumno)</option>`;
  listaEst.forEach(e => {
    const f = (e.inasistencias && e.inasistencias.total) || 0;
    const sel = (!enBlanco && estActual && e.filaHoja === estActual.filaHoja) ? "selected" : "";
    optsAlumnos += `<option value="${e.filaHoja}" ${sel}>${e.orden}. ${e.nombre} (Acum: ${f} faltas)</option>`;
  });

  cont.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px; background:#eff6ff; border:1px solid #bfdbfe; padding:10px 12px; border-radius:8px;">
      <div style="font-size:12.5px; color:#1e3a8a; font-weight:700;">
        Seleccioná un estudiante o usá el formato en blanco para completar a mano.
      </div>
      <button type="button" class="btn-outline" style="border-color:#1e3a8a; color:#1e3a8a;" onclick="activarActaEnBlancoParaImprimir()">
        📝 Poner Acta en Blanco (Para llenar a mano)
      </button>
    </div>

    <div class="form-grid" style="background:#f8fafc; padding:12px; border:1px solid #cbd5e1; border-radius:8px; margin-bottom:12px;">
      <div class="form-group">
        <label>Estudiante o Formato en Blanco</label>
        <select id="actaSelectAlumno" onchange="alCambiarSelectorAlumnoActa(this.value)">${optsAlumnos}</select>
      </div>
      <div class="form-group">
        <label>Tipo de Acta Institucional</label>
        <select id="actaSelectTipo" onchange="alCambiarTipoOEscalonActa()">
          <option value="INASISTENCIAS" ${estadoGeneradorActa.tipoActa === "INASISTENCIAS" ? "selected" : ""}>📊 Acta de Notificación de Inasistencias Acumuladas</option>
          <option value="INCOMPARECENCIA" ${estadoGeneradorActa.tipoActa === "INCOMPARECENCIA" ? "selected" : ""}>🚫 Acta de Incomparecencia (Familiar citado no asiste)</option>
        </select>
      </div>
      <div class="form-group" style="${estadoGeneradorActa.tipoActa === 'INCOMPARECENCIA' ? 'display:none;' : ''}">
        <label>Escalón Normativo (Res. 1650/24)</label>
        <select id="actaSelectEscalon" onchange="alCambiarTipoOEscalonActa()">
          <option value="AUTO" ${estadoGeneradorActa.escalonForzado === "AUTO" ? "selected" : ""}>${enBlanco ? 'Genérico 10 / 20 Inasistencias (A completar)' : `Automático según faltas (${totFaltas} -> Escalón ${determinarEscalonInasistencias(totFaltas)})`}</option>
          <option value="10" ${estadoGeneradorActa.escalonForzado === "10" ? "selected" : ""}>1° Citación: 10 Inasistencias</option>
          <option value="20" ${estadoGeneradorActa.escalonForzado === "20" ? "selected" : ""}>2° Citación: 20 Inasistencias</option>
          <option value="28" ${estadoGeneradorActa.escalonForzado === "28" ? "selected" : ""}>3° Citación: 28 Inasistencias (75% por materia)</option>
        </select>
      </div>
      <div class="form-group">
        <label>Fecha del Acta</label>
        <input type="text" id="actaInputFecha" value="${estadoGeneradorActa.fechaActa}" ${enBlanco ? 'disabled title="En modo en blanco se imprime con línea para escribir a mano"' : ''} oninput="sincronizarCamposActaDesdeDOM()">
      </div>
      <div class="form-group">
        <label>Hora</label>
        <input type="text" id="actaInputHora" value="${estadoGeneradorActa.horaActa}" ${enBlanco ? 'disabled title="En modo en blanco se imprime con línea para escribir a mano"' : ''} oninput="sincronizarCamposActaDesdeDOM()">
      </div>
      <div class="form-group">
        <label>Adulto Responsable (Citado / Presente)</label>
        <input type="text" id="actaInputAdulto" value="${estadoGeneradorActa.adultoResponsable || ''}" placeholder="Apellido y Nombre del Familiar" ${enBlanco ? 'disabled' : ''} oninput="sincronizarCamposActaDesdeDOM()">
      </div>
      <div class="form-group" style="grid-column: 1 / -1;">
        <label>Autoridades Presentes / Intervinientes</label>
        <input type="text" id="actaInputAutoridades" value="${estadoGeneradorActa.autoridades}" oninput="sincronizarCamposActaDesdeDOM()">
      </div>
      <div class="form-group" style="grid-column: 1 / -1;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <label>Texto del Acta (Podés editar o agregar observaciones antes de imprimir y guardar)</label>
          <button type="button" class="btn-outline" style="padding:3px 8px; font-size:11px;" onclick="regenerarTextoBaseActa(); renderVistaActas();">🔄 Restaurar redacción automática</button>
        </div>
        <textarea id="actaTextareaCuerpo" rows="9" oninput="sincronizarCamposActaDesdeDOM()">${estadoGeneradorActa.cuerpoEditable}</textarea>
      </div>
    </div>

    ${(!enBlanco && typeof tieneAlgunRolActual === "function" && tieneAlgunRolActual(["ADMIN", "DIRECTIVO", "EOE"])) ? `
    <div style="margin-bottom:10px; background:#fef2f2; border:1px solid #fecaca; border-radius:7px; padding:8px 10px;">
      <label style="display:flex; align-items:center; gap:7px; font-size:12px; font-weight:800; color:#991b1b; cursor:pointer;">
        <input type="checkbox" id="actaChkReservada" style="width:16px; height:16px;">
        🔒 Acta reservada (solo visible en el historial para EOE y Equipo Directivo)
      </label>
    </div>` : ""}

    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
      <button type="button" class="btn-main btn-print-blue" style="flex:1; min-width:190px;" onclick="imprimirActaActualA4()">
        🖨️ Imprimir Acta Oficial A4 / PDF
      </button>
      <button type="button" class="btn-main pd-btn-img" style="flex:1; min-width:165px;" onclick="enviarActaActualImagen()">
        🖼️ Generar Imagen
      </button>
      ${!enBlanco ? `
      <button type="button" class="btn-main btn-w4b" style="flex:1; min-width:190px;" onclick="guardarActaActualEnSheet()">
        💾 Registrar Acta en Libro Digital
      </button>` : ''}
    </div>

    <div id="actaPreviewSheetContainer">${construirDocumentoActaOficialHTML()}</div>
  `;

  if (contHist) {
    const listaActas = estado.actasCurso || [];
    if (listaActas.length === 0) {
      contHist.innerHTML = `<p style="padding:10px; color:#64748b;">Aún no hay actas registradas en este curso.</p>`;
    } else {
      let h = `<table class="app-table"><thead><tr><th>Fecha</th><th>Estudiante</th><th>Tipo de Acta</th><th>Faltas</th><th>Adulto Responsable</th><th>Labrada Por</th><th>Acciones</th></tr></thead><tbody>`;
      listaActas.forEach((ac, idx) => {
        h += `
          <tr>
            <td><strong>${ac.fecha}</strong> <small>${ac.hora}</small></td>
            <td class="td-left">${ac.ordenAlumno}. ${ac.nombreAlumno}</td>
            <td><span class="badge badge-grp">${ac.tipoActa} (${ac.escalon})</span></td>
            <td><strong>${ac.totalFaltas}</strong></td>
            <td>${ac.adultoResponsable || "-"}</td>
            <td>${ac.labradaPor || "-"}</td>
            <td>
              <button type="button" class="btn-outline" style="padding:3px 7px; font-size:11px;" onclick="cargarActaGuardadaDesdeHistorial(${idx})">👁️ Ver / Imprimir</button>
              <button type="button" class="btn-danger-outline" style="padding:3px 7px; font-size:11px;" onclick="eliminarActaGuardadaUI('${ac.id}')">🗑️</button>
            </td>
          </tr>
        `;
      });
      h += `</tbody></table>`;
      contHist.innerHTML = h;
    }
  }
}

function imprimirActaActualA4() {
  sincronizarCamposActaDesdeDOM();
  const root = document.getElementById("printActasRoot");
  if (!root) return;
  root.innerHTML = construirDocumentoActaOficialHTML();
  configurarPaginaImpresionA4("portrait", "8mm");
  document.body.classList.remove("print-mode-comunicado", "print-mode-planilla", "print-mode-registro", "print-mode-ayuda");
  document.body.classList.add("print-mode-acta");
  window.print();
  setTimeout(() => document.body.classList.remove("print-mode-acta"), 700);
}

function generarImagenActaActualBlobSync() {
  sincronizarCamposActaDesdeDOM();
  const enBlanco = esModoActaEnBlanco();
  const est = !enBlanco
    ? ((estado.estudiantes || []).find(e => e.filaHoja === Number(estadoGeneradorActa.filaHojaAlumno)) || (estado.estudiantes || [])[0])
    : null;

  const meta = obtenerMetadatosEncabezadoImpresion(est ? est.grupo : "");
  const cursoLimpio = enBlanco ? "____________________" : meta.curso;
  const cicloTxt = enBlanco ? "Ciclo Lectivo: 202___" : meta.ciclo;
  const grpTxt = (!enBlanco && est && est.grupo) ? est.grupo : (enBlanco ? "________" : "-");
  const totFaltas = (!enBlanco && est && est.inasistencias) ? est.inasistencias.total : "________";
  const escalon = determinarEscalonInasistencias(Number(totFaltas) || 0);

  let tituloActa = "";
  if (estadoGeneradorActa.tipoActa === "INCOMPARECENCIA") {
    tituloActa = "ACTA DE INCOMPARECENCIA DE ADULTO RESPONSABLE";
  } else if (enBlanco && estadoGeneradorActa.escalonForzado === "AUTO") {
    tituloActa = "ACTA DE NOTIFICACIÓN DE INASISTENCIAS ACUMULADAS";
  } else {
    tituloActa = `ACTA DE NOTIFICACIÓN DE INASISTENCIAS (${escalon === 28 ? "28 FALTAS — RIGE 75%" : escalon + " INASISTENCIAS"})`;
  }

  const fechaMostrar = enBlanco ? "____/____/202___" : estadoGeneradorActa.fechaActa;
  const horaMostrar = enBlanco ? "____:____" : estadoGeneradorActa.horaActa;

  const W = 900;
  const PAD = 22;
  const CW = W - PAD * 2;
  const SCALE = 1.6;

  const tmp = document.createElement("canvas");
  const mctx = tmp.getContext("2d");
  mctx.font = "13px Georgia, 'Times New Roman', serif";

  const parrafos = String(estadoGeneradorActa.cuerpoEditable || "").split(/\r?\n/);
  const lineasCuerpo = [];
  parrafos.forEach(p => {
    if (!p.trim()) {
      lineasCuerpo.push("");
    } else {
      lineasCuerpo.push(...envolverTextoCanvas(mctx, p, CW - 12));
    }
  });

  const stripTxt = enBlanco
    ? "ESTUDIANTE: __________________________________  |  DNI: ________________  |  GRUPO: ______"
    : `ESTUDIANTE: ${est ? est.orden + ". " + est.nombre : "-"}  |  DNI: ${(est && est.dni) || "-"}  |  GRUPO: ${grpTxt}  |  FALTAS: ${totFaltas}`;

  const LINE_H = 19;
  const cuerpoH = lineasCuerpo.length * LINE_H;
  const H = PAD + 52 + 10 + 28 + 32 + 12 + cuerpoH + 20 + 70 + PAD;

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
  if (typeof dibujarEscudoHeaderCanvas === "function") {
    dibujarEscudoHeaderCanvas(ctx, PAD, y + 2, 42, imgEscudo, false);
  }
  const xTit = imgEscudo ? (PAD + 50) : PAD;
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 12px Georgia, serif";
  ctx.fillText("DIRECCIÓN GENERAL DE CULTURA Y EDUCACIÓN — PROVINCIA DE BUENOS AIRES", xTit, y + 14);
  ctx.font = "bold 14.5px Georgia, serif";
  ctx.fillText('E.E.S.T. N° 2 "Pbro. Dr. Manuel de San Ginés" — Distrito San Fernando', xTit, y + 31);
  ctx.font = "11px Georgia, serif";
  ctx.fillStyle = "#334155";
  ctx.fillText("Estados Administrativos Escolares — Registro de Actas Institucionales", xTit, y + 46);

  ctx.textAlign = "right";
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 11.5px Georgia, serif";
  ctx.fillText(`Fecha: ${fechaMostrar} · ${horaMostrar} hs.`, PAD + CW, y + 14);
  ctx.fillText(cicloTxt, PAD + CW, y + 30);
  ctx.fillText(`Curso: ${cursoLimpio}`, PAD + CW, y + 46);
  ctx.textAlign = "left";

  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(PAD, y + 52);
  ctx.lineTo(PAD + CW, y + 52);
  ctx.stroke();
  y += 64;

  // Título centrado
  ctx.textAlign = "center";
  ctx.fillStyle = "#000000";
  ctx.font = "bold 13.5px Georgia, serif";
  ctx.fillText(tituloActa, W / 2, y + 14);
  ctx.textAlign = "left";
  y += 28;

  // Franja del estudiante
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(PAD, y, CW, 28);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1;
  ctx.strokeRect(PAD, y, CW, 28);
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 11.5px Georgia, serif";
  ctx.fillText(truncarTextoCanvas(ctx, stripTxt, CW - 14), PAD + 8, y + 18);
  y += 40;

  // Cuerpo
  ctx.fillStyle = "#111827";
  ctx.font = "13px Georgia, 'Times New Roman', serif";
  lineasCuerpo.forEach(ln => {
    if (ln) ctx.fillText(ln, PAD + 4, y + 13);
    y += LINE_H;
  });

  // Firmas
  y += 24;
  const colsFirmas = estadoGeneradorActa.tipoActa === "INCOMPARECENCIA"
    ? ["Firma y Aclaración — Preceptor/a", "Firma y Aclaración — Equipo Directivo / E.O.E."]
    : ["Firma Adulto Responsable (DNI)", "Firma y Aclaración — Preceptor/a", "Firma y Aclaración — Equipo Directivo / E.O.E."];
  const gapF = 24;
  const fw = (CW - gapF * (colsFirmas.length - 1)) / colsFirmas.length;
  colsFirmas.forEach((lbl, idx) => {
    const fx = PAD + idx * (fw + gapF);
    ctx.strokeStyle = "#111827";
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(fx, y + 26);
    ctx.lineTo(fx + fw, y + 26);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = "center";
    ctx.fillStyle = "#111827";
    ctx.font = "bold 10.5px Georgia, serif";
    ctx.fillText(lbl, fx + fw / 2, y + 42);
    ctx.textAlign = "left";
  });

  if (typeof dibujarMarcaAguaEscudoCanvas === "function") {
    dibujarMarcaAguaEscudoCanvas(ctx, W, H, imgEscudo, PAD + 60, 0.05);
  }

  return canvasABlobPNGSync(canvas);
}

async function enviarActaActualImagen() {
  try {
    const blob = generarImagenActaActualBlobSync();
    const meta = obtenerMetadatosEncabezadoImpresion();
    const cursoSlug = meta.curso.replace(/\s+/g, "_");
    const est = !esModoActaEnBlanco()
      ? (estado.estudiantes || []).find(e => e.filaHoja === Number(estadoGeneradorActa.filaHojaAlumno))
      : null;
    const aluSlug = est ? String(est.nombre || "").replace(/[^A-Za-z0-9]+/g, "_").slice(0, 24) : "En_Blanco";
    const nombreArchivo = `Acta_${cursoSlug}_${aluSlug}.png`;
    await compartirODescargarImagenPNG(blob, nombreArchivo, `Acta Oficial — ${meta.curso}`, `E.E.S.T. N° 2 — Acta (${meta.curso} · ${meta.ciclo})`);
  } catch (err) {
    mostrarToast("⚠️ Error al generar imagen del acta: " + err.message, 4000);
  }
}

async function guardarActaActualEnSheet() {
  if (esModoActaEnBlanco()) {
    mostrarToast("ℹ️ El acta en blanco es para imprimir y llenar a mano.");
    return;
  }
  sincronizarCamposActaDesdeDOM();
  const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(estadoGeneradorActa.filaHojaAlumno));
  if (!est) return;

  const totFaltas = (est.inasistencias && est.inasistencias.total) || 0;
  const esReservada = document.getElementById("actaChkReservada")?.checked || false;
  const escalonBase = estadoGeneradorActa.tipoActa === "INCOMPARECENCIA"
    ? "INCOMPARECENCIA"
    : `UMBRAL_${determinarEscalonInasistencias(totFaltas)}`;
  const escalon = esReservada ? `${escalonBase} [RESERVADA]` : escalonBase;

  try {
    mostrarToast("⏳ Guardando acta en Registro_Actas...");
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "guardarActa",
        curso: estado.cursoActual,
        acta: {
          fecha: estadoGeneradorActa.fechaActa,
          hora: estadoGeneradorActa.horaActa,
          ordenAlumno: est.orden,
          nombreAlumno: est.nombre,
          dniAlumno: est.dni || "",
          tipoActa: estadoGeneradorActa.tipoActa,
          escalon: escalon,
          totalFaltas: totFaltas,
          adultoResponsable: estadoGeneradorActa.adultoResponsable,
          autoridades: estadoGeneradorActa.autoridades,
          cuerpoTexto: estadoGeneradorActa.cuerpoEditable
        }
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    mostrarToast("✅ Acta registrada en Libro Digital");
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

function cargarActaGuardadaDesdeHistorial(idx) {
  const ac = (estado.actasCurso || [])[idx];
  if (!ac) return;
  const est = (estado.estudiantes || []).find(
    e => normalizarClaveNombreAlumno(e.nombre) === normalizarClaveNombreAlumno(ac.nombreAlumno)
  );
  if (est) estadoGeneradorActa.filaHojaAlumno = est.filaHoja;
  estadoGeneradorActa.tipoActa = ac.tipoActa || "INASISTENCIAS";
  estadoGeneradorActa.fechaActa = ac.fecha || estadoGeneradorActa.fechaActa;
  estadoGeneradorActa.horaActa = ac.hora || "14:00";
  estadoGeneradorActa.adultoResponsable = ac.adultoResponsable || "";
  estadoGeneradorActa.autoridades = ac.autoridades || "";
  estadoGeneradorActa.cuerpoEditable = ac.cuerpoTexto || "";

  renderVistaActas();
  window.scrollTo({ top: 0, behavior: "smooth" });
  mostrarToast("📄 Acta cargada en el editor");
}

async function eliminarActaGuardadaUI(idActa) {
  if (!confirm("¿Eliminar este registro de acta del historial?")) return;
  try {
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "eliminarActa",
        curso: estado.cursoActual,
        idActa: idActa
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);
    aplicarDatosRecibidos(json.data, true);
    mostrarToast("🗑️ Acta eliminada");
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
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