// ============================================================================
// ASISTENCIA.JS — Asistencia Diaria, 75% por Materia, Parte WhatsApp e Historial
// ============================================================================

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
