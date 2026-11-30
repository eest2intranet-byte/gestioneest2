// ============================================================================
// MÓDULO DE REGISTRO ANUAL / CIERRE MENSUAL DE ASISTENCIAS Y MOVIMIENTOS
// E.E.S.T. N° 2 "Pbro. Dr. Manuel de San Ginés" — San Fernando
// ============================================================================

let filaMovimientoEnEdicion = 0;

function obtenerFechaHoyISO() {
  const h = new Date();
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-${String(h.getDate()).padStart(2, "0")}`;
}

function isoADDMMYYYY(isoStr) {
  if (!isoStr) return "";
  const m = String(isoStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return normalizarFechaDDMMYYYY(isoStr);
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function ddmmyyyyAISO(ddmmStr) {
  const norm = normalizarFechaDDMMYYYY(ddmmStr);
  const m = norm.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return obtenerFechaHoyISO();
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function obtenerMesDeFechaDDMMYYYY(fechaStr) {
  const norm = normalizarFechaDDMMYYYY(fechaStr);
  const m = norm.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return "";
  const numMes = parseInt(m[2], 10);
  const mapa = {
    3: "Marzo", 4: "Abril", 5: "Mayo", 6: "Junio", 7: "Julio",
    8: "Agosto", 9: "Septiembre", 10: "Octubre", 11: "Noviembre", 12: "Diciembre"
  };
  return mapa[numMes] || "";
}

function formatearBadgeMovimientoEstudiante(est) {
  if (!est) return "";
  const tipo = String(est.tipoMovimiento || "").toUpperCase();
  const motivo = String(est.motivoMovimiento || "").trim();
  const fecha = String(est.fechaMovimiento || "").trim();
  const estStr = String(est.estado || "Activo").trim();
  const fechaTxt = fecha ? ` (${fecha})` : "";

  if (!esEstudianteTachado(est)) {
    if (est.fechaIngreso) {
      return `<span class="badge badge-ok" style="font-size:10px;">📥 Ingreso${est.fechaIngreso ? " " + escHtml(est.fechaIngreso) : ""}</span>`;
    }
    return "";
  }

  if (tipo === "PASE_INTERNO" || motivo.toLowerCase().startsWith("pase de ")) {
    const txt = motivo || (est.cursoDestino ? `Pase a ${est.cursoDestino.replace(/_/g, " ")}` : "Pase de curso");
    return `<span class="badge badge-mov-pase-int">🔄 ${escHtml(txt)}${escHtml(fechaTxt)}</span>`;
  }
  if (tipo === "PASE_OTRA_ESCUELA") {
    const txt = motivo ? `Pase a otra escuela: ${motivo}` : "Pase a otra escuela";
    return `<span class="badge badge-mov-pase-ext">🏫 ${escHtml(txt)}${escHtml(fechaTxt)}</span>`;
  }
  if (motivo) {
    return `<span class="badge badge-mov-baja">📋 ${escHtml(motivo)}${escHtml(fechaTxt)}</span>`;
  }
  if (estStr.toLowerCase() !== "tachado en lista") {
    return `<span class="badge badge-mov-baja">📋 ${escHtml(estStr)}${escHtml(fechaTxt)}</span>`;
  }
  return `<span class="badge badge-mov-sinmotivo">⚠️ Baja sin motivo especificado${escHtml(fechaTxt)}</span>`;
}

// ============================================================================
// 1. MODAL DE MOVIMIENTO DE MATRÍCULA (REEMPLAZA EL TACHADO SIMPLE)
// ============================================================================

function abrirModalMovimientoEstudiante(filaHoja) {
  const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(filaHoja));
  if (!est) return;
  filaMovimientoEnEdicion = est.filaHoja;

  const modal = document.getElementById("modalMovimientoEstudiante");
  if (!modal) return;

  const cursoLimpio = (estado.cursoActual || "").replace(/_/g, " ");
  document.getElementById("movEstTitulo").textContent = `${est.orden}. ${est.nombre} (${cursoLimpio})`;

  const selTipo = document.getElementById("movSelectTipo");
  const inpFecha = document.getElementById("movInputFecha");
  const selDest = document.getElementById("movSelectCursoDestino");
  const inpMotivo = document.getElementById("movInputMotivo");
  const chkCopiar = document.getElementById("movChkCopiarDestino");
  const inpFechaIng = document.getElementById("movInputFechaIngreso");

  // Poblar selector de cursos destino (todos los demás cursos del ciclo)
  const todosCursos = (estado.cursosTotales && estado.cursosTotales.length > 0) ? estado.cursosTotales : (estado.cursos || []);
  const otrosCursos = [...todosCursos]
    .filter(c => c !== estado.cursoActual)
    .sort((a, b) => typeof compararCursosOrdenNatural === "function" ? compararCursosOrdenNatural(a, b) : a.localeCompare(b));

  selDest.innerHTML = otrosCursos.map(c =>
    `<option value="${escHtml(c)}" ${c === est.cursoDestino ? "selected" : ""}>${escHtml(c.replace(/_/g, " "))}</option>`
  ).join("") || `<option value="">(Sin otros cursos creados)</option>`;

  let tipoDef = String(est.tipoMovimiento || "").toUpperCase();
  if (!tipoDef) {
    tipoDef = esEstudianteTachado(est) ? "BAJA" : "PASE_INTERNO";
  } else if (tipoDef === "ACTIVO" && !esEstudianteTachado(est)) {
    // Si viene activo y toca el botón de baja/pase, preseleccionar Pase Interno para agilizar
    tipoDef = "PASE_INTERNO";
  }
  selTipo.value = tipoDef;

  inpFecha.value = est.fechaMovimiento ? ddmmyyyyAISO(est.fechaMovimiento) : obtenerFechaHoyISO();
  inpFechaIng.value = est.fechaIngreso ? ddmmyyyyAISO(est.fechaIngreso) : "";
  inpMotivo.value = est.motivoMovimiento || "";
  if (chkCopiar) chkCopiar.checked = true;

  alCambiarTipoMovimientoUI();
  modal.classList.add("open");
}

function cerrarModalMovimientoEstudiante() {
  const modal = document.getElementById("modalMovimientoEstudiante");
  if (modal) modal.classList.remove("open");
  filaMovimientoEnEdicion = 0;
}

function alCambiarTipoMovimientoUI() {
  const tipo = document.getElementById("movSelectTipo")?.value || "ACTIVO";
  const boxDest = document.getElementById("movBoxCursoDestino");
  const boxMot = document.getElementById("movBoxMotivoTexto");
  const boxFecMov = document.getElementById("movBoxFechaEvento");
  const boxFecIng = document.getElementById("movBoxFechaIngreso");
  const lblMot = document.getElementById("movLblMotivoTexto");
  const inpMot = document.getElementById("movInputMotivo");

  if (boxDest) boxDest.style.display = (tipo === "PASE_INTERNO") ? "block" : "none";
  if (boxFecMov) boxFecMov.style.display = (tipo !== "ACTIVO") ? "block" : "none";
  if (boxFecIng) boxFecIng.style.display = (tipo === "ACTIVO") ? "block" : "none";
  if (boxMot) boxMot.style.display = (tipo === "PASE_OTRA_ESCUELA" || tipo === "BAJA") ? "block" : "none";

  if (tipo === "PASE_OTRA_ESCUELA") {
    if (lblMot) lblMot.textContent = "Escuela destino / Detalle del pase";
    if (inpMot) inpMot.placeholder = "Ej: E.E.S.T. N° 1 San Fernando / E.E.S. N° 4";
  } else if (tipo === "BAJA") {
    if (lblMot) lblMot.textContent = "Motivo de la baja / salida";
    if (inpMot) inpMot.placeholder = "Ej: Cambio de domicilio, Abandono, Egreso...";
  }
}

async function guardarMovimientoEstudianteUI() {
  const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(filaMovimientoEnEdicion));
  if (!est) return;

  const tipo = document.getElementById("movSelectTipo")?.value || "ACTIVO";
  const fechaIso = document.getElementById("movInputFecha")?.value || "";
  const fechaMov = fechaIso ? isoADDMMYYYY(fechaIso) : "";
  const fechaIngIso = document.getElementById("movInputFechaIngreso")?.value || "";
  const fechaIng = fechaIngIso ? isoADDMMYYYY(fechaIngIso) : "";
  const cursoDest = document.getElementById("movSelectCursoDestino")?.value || "";
  const motivoRaw = (document.getElementById("movInputMotivo")?.value || "").trim();
  const copiarADestino = document.getElementById("movChkCopiarDestino")?.checked || false;

  const cursoOrigLimpio = (estado.cursoActual || "").replace(/_/g, " ");
  let estadoTexto = "Activo";
  let motivoFinal = "";

  if (tipo === "ACTIVO") {
    estadoTexto = "Activo";
    motivoFinal = "";
  } else if (tipo === "PASE_INTERNO") {
    if (!cursoDest) return mostrarToast("⚠️ Seleccioná el curso de destino.");
    const destLimpio = cursoDest.replace(/_/g, " ");
    motivoFinal = `Pase de ${cursoOrigLimpio} a ${destLimpio}`;
    estadoTexto = motivoFinal;
  } else if (tipo === "PASE_OTRA_ESCUELA") {
    motivoFinal = motivoRaw || "Otra institución";
    estadoTexto = `Pase a otra escuela: ${motivoFinal}`;
  } else {
    if (!motivoRaw) return mostrarToast("⚠️ Escribí el motivo de la baja o salida.");
    motivoFinal = motivoRaw;
    estadoTexto = `Baja: ${motivoFinal}`;
  }

  const btn = document.getElementById("btnGuardarMovimientoEst");
  try {
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Guardando..."; }
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "registrarMovimientoEstudiante",
        curso: estado.cursoActual,
        filaHoja: est.filaHoja,
        movimiento: {
          estado: estadoTexto,
          tipoMovimiento: tipo,
          motivoMovimiento: motivoFinal,
          fechaMovimiento: tipo === "ACTIVO" ? "" : fechaMov,
          cursoDestino: tipo === "PASE_INTERNO" ? cursoDest : "",
          fechaIngreso: tipo === "ACTIVO" ? fechaIng : (est.fechaIngreso || ""),
          copiarADestino: (tipo === "PASE_INTERNO" && copiarADestino)
        }
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    cerrarModalMovimientoEstudiante();
    mostrarToast(`✅ Movimiento guardado: ${estadoTexto}`, 4000);
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4500);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "💾 Guardar Movimiento"; }
  }
}

// Sobrescribir alternarEstadoTachado para abrir siempre el modal de movimiento con motivo y fecha
window.alternarEstadoTachado = function(filaHoja) {
  abrirModalMovimientoEstudiante(filaHoja);
};

// ============================================================================
// 2. REGISTRO ANUAL / PLANILLA DE CIERRE MENSUAL DE ASISTENCIAS
// ============================================================================

let mesRegistroSeleccionado = "";
let diasClaseManualRegistro = null;

function inicializarMesRegistroDefault() {
  if (mesRegistroSeleccionado && MESES_LISTA.includes(mesRegistroSeleccionado)) return mesRegistroSeleccionado;
  const selAsistMes = document.getElementById("asistMes")?.value;
  if (selAsistMes && MESES_LISTA.includes(selAsistMes)) {
    mesRegistroSeleccionado = selAsistMes;
    return mesRegistroSeleccionado;
  }
  const numMes = new Date().getMonth() + 1;
  const mapa = { 3: "Marzo", 4: "Abril", 5: "Mayo", 6: "Junio", 7: "Julio", 8: "Agosto", 9: "Septiembre", 10: "Octubre", 11: "Noviembre", 12: "Diciembre" };
  mesRegistroSeleccionado = mapa[numMes] || "Noviembre";
  return mesRegistroSeleccionado;
}

function cambiarMesRegistroMensual(nuevoMes) {
  mesRegistroSeleccionado = nuevoMes;
  diasClaseManualRegistro = null;
  renderVistaRegistroMensual();
}

function actualizarDiasClaseManualRegistro(val) {
  const n = parseInt(val, 10);
  diasClaseManualRegistro = (!isNaN(n) && n > 0) ? n : null;
  renderVistaRegistroMensual();
}

function clasificarAreaTurnoParte(turnoStr) {
  const t = String(turnoStr || "").toUpperCase();
  if (t.includes("FÍSICA") || t.includes("FISICA")) return "ED_FISICA";
  if (t.includes("TALLER") || t.includes("GRUPO ") || t.includes("GR.")) return "TALLER";
  return "TEORIA";
}

function calcularDatosCierreMensual(mesElegido) {
  const idxMes = MESES_LISTA.indexOf(mesElegido);
  const hist = estado.historialAsistencias || [];
  const ests = estado.estudiantes || [];

  // Partes del mes seleccionado con estado NORMAL
  const partesMes = hist.filter(p => {
    const esNormal = (!p.estadoDia || p.estadoDia === "NORMAL") && String(p.nominaAusentes || "").indexOf("[SIN ACTIVIDAD") === -1;
    if (!esNormal) return false;
    const mesParte = String(p.mes || "").trim() || obtenerMesDeFechaDDMMYYYY(p.fecha);
    return mesParte.toLowerCase() === mesElegido.toLowerCase();
  });

  // Días de clase únicos en el mes
  const fechasUnicasMes = new Set(partesMes.map(p => normalizarFechaDDMMYYYY(p.fecha)).filter(Boolean));
  const diasClaseAuto = fechasUnicasMes.size;
  const diasClase = diasClaseManualRegistro !== null ? diasClaseManualRegistro : diasClaseAuto;

  // Matrícula: Entrados en el mes, Salidos en el mes, Activos al cierre
  const entradosMes = [];
  const salidosMes = [];
  let activosCierre = 0;

  ests.forEach(e => {
    const mesIng = obtenerMesDeFechaDDMMYYYY(e.fechaIngreso);
    const mesMov = obtenerMesDeFechaDDMMYYYY(e.fechaMovimiento);
    const esSalido = esEstudianteTachado(e);

    if (mesIng && mesIng.toLowerCase() === mesElegido.toLowerCase()) {
      entradosMes.push(e);
    }
    if (esSalido && mesMov && mesMov.toLowerCase() === mesElegido.toLowerCase()) {
      salidosMes.push(e);
    }
    if (!esSalido) {
      activosCierre++;
    } else if (mesMov) {
      const idxMov = MESES_LISTA.findIndex(m => m.toLowerCase() === mesMov.toLowerCase());
      // Si salió en un mes POSTERIOR al que estamos consultando, al cierre de este mes seguía activo
      if (idxMov > idxMes && idxMes >= 0) {
        activosCierre++;
      }
    }
  });

  const matriculaInicio = Math.max(0, activosCierre - entradosMes.length + salidosMes.length);

  // Detalle por estudiante
  let sumaAsistenciasCurso = 0;
  let sumaInasistenciasCurso = 0;

  const filasAlumnos = ests.map(est => {
    const esSalido = esEstudianteTachado(est);
    const mesMov = obtenerMesDeFechaDDMMYYYY(est.fechaMovimiento);
    const idxMov = mesMov ? MESES_LISTA.findIndex(m => m.toLowerCase() === mesMov.toLowerCase()) : -1;
    const estuvoActivoEnMes = !esSalido || (idxMov >= idxMes && idxMes >= 0);

    let inasJustif = 0;
    let inasInjustif = 0;
    let inasTeoria = 0;
    let inasTaller = 0;
    let inasEdFis = 0;
    let tardanzas = 0;
    let asistenciasMes = 0;

    partesMes.forEach(p => {
      const area = clasificarAreaTurnoParte(p.turnoGrupo);
      const valAus = Number(p.valorAusencia || 0.5);

      // Si el parte es de un grupo de taller específico que no es el del alumno, no aplica
      if (area === "TALLER") {
        const mGrp = String(p.turnoGrupo || "").match(/\(([^)]+)\)/);
        const grpParte = mGrp ? normalizarLetraGrupo(mGrp[1]) : normalizarLetraGrupo(p.turnoGrupo);
        const grpAlu = normalizarLetraGrupo(est.grupo);
        if (grpParte !== "ALL" && grpAlu !== "ALL" && grpParte !== grpAlu) return;
      }

      const infoAus = buscarEstudianteEnNominaConDetalle(p.nominaAusentes, est);
      const infoTar = buscarEstudianteEnNominaConDetalle(p.nominaTardes, est);

      if (infoAus.presenteEnNomina) {
        if (infoAus.esJustificada) {
          inasJustif += valAus;
        } else {
          inasInjustif += valAus;
        }
        if (area === "TALLER") inasTaller += valAus;
        else if (area === "ED_FISICA") inasEdFis += valAus;
        else inasTeoria += valAus;
      } else if (infoTar.presenteEnNomina) {
        tardanzas += 0.25;
        inasInjustif += 0.25;
        if (area === "TALLER") inasTaller += 0.25;
        else if (area === "ED_FISICA") inasEdFis += 0.25;
        else inasTeoria += 0.25;
      }
    });

    const round2 = (v) => Math.round(v * 100) / 100;
    inasJustif = round2(inasJustif);
    inasInjustif = round2(inasInjustif);
    inasTeoria = round2(inasTeoria);
    inasTaller = round2(inasTaller);
    inasEdFis = round2(inasEdFis);

    // Total computable del mes (tomamos el mayor entre lo registrado en asistencias_mensual y el desglose de partes)
    const inasMesPlanilla = Number((est.inasistencias && est.inasistencias.meses && est.inasistencias.meses[mesElegido]) || 0);
    const totalMes = round2(Math.max(inasMesPlanilla, inasInjustif));

    // Acumulado hasta mes anterior
    let acumAnterior = 0;
    for (let i = 0; i < idxMes; i++) {
      acumAnterior += Number((est.inasistencias && est.inasistencias.meses && est.inasistencias.meses[MESES_LISTA[i]]) || 0);
    }
    acumAnterior = round2(acumAnterior);
    const totalAcumulado = round2(acumAnterior + totalMes);

    // Asistencias del mes: días de clase dictados - total inasistencias del mes (si estuvo activo)
    if (estuvoActivoEnMes && diasClase > 0) {
      asistenciasMes = round2(Math.max(0, diasClase - totalMes - inasJustif));
      sumaAsistenciasCurso += asistenciasMes;
      sumaInasistenciasCurso += (totalMes + inasJustif);
    }

    return {
      est,
      estuvoActivoEnMes,
      asistenciasMes,
      inasJustif,
      inasInjustif,
      inasTeoria,
      inasTaller,
      inasEdFis,
      acumAnterior,
      totalMes,
      totalAcumulado
    };
  });

  const round2 = (v) => Math.round(v * 100) / 100;
  sumaAsistenciasCurso = round2(sumaAsistenciasCurso);
  sumaInasistenciasCurso = round2(sumaInasistenciasCurso);

  const mediaAsistencia = diasClase > 0 ? round2(sumaAsistenciasCurso / diasClase) : 0;
  const denomPct = sumaAsistenciasCurso + sumaInasistenciasCurso;
  const pctAsistencia = denomPct > 0 ? round2((sumaAsistenciasCurso / denomPct) * 100) : 100;

  return {
    mes: mesElegido,
    diasClaseAuto,
    diasClase,
    matriculaInicio,
    entradosMes,
    salidosMes,
    matriculaFinal: activosCierre,
    asistenciaTotal: sumaAsistenciasCurso,
    inasistenciaTotal: sumaInasistenciasCurso,
    mediaAsistencia,
    pctAsistencia,
    filasAlumnos
  };
}

function construirHTMLContenidoRegistroMensual(datos, paraImpresion = false) {
  const cursoLimpio = (estado.cursoActual || "").replace(/_/g, " ");
  const prec = document.getElementById("asistPreceptor")?.value.trim() || "Preceptoría";
  const fmt = (v) => (v && Number(v) > 0) ? String(v) : "-";

  let html = "";
  if (paraImpresion) {
    html += `
      <div style="border-bottom:2px solid #0f172a; padding-bottom:6px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;">
        <div class="print-crest-hdr">
          <img src="logo.png" class="print-crest-md" alt="" onerror="this.style.display='none'">
          <div>
            <div style="font-size:14px; font-weight:900; color:#0f172a;">E.E.S.T. N° 2 "Pbro. Dr. Manuel de San Ginés" — San Fernando</div>
            <div style="font-size:12px; font-weight:800; color:#1e3a8a;">PLANILLA DE CIERRE MENSUAL — REGISTRO ANUAL DE ASISTENCIAS</div>
          </div>
        </div>
        <div style="text-align:right; font-size:11px; font-weight:700;">
          Curso: ${escHtml(cursoLimpio)} | Ciclo ${escHtml(estado.cicloActual || "2026")}<br>
          Mes: <b>${escHtml(datos.mes.toUpperCase())}</b> | Preceptor/a: ${escHtml(prec)}
        </div>
      </div>
    `;
  }

  // CUADRO RESUMEN DE CIERRE MENSUAL (OFICIAL REGISTRO DE ASISTENCIA)
  html += `
    <div class="reg-summary-grid">
      <div class="reg-sum-card">
        <h4>📊 Movimiento de Matrícula (${escHtml(datos.mes)})</h4>
        <div class="reg-kv-row"><span>Inscriptos al inicio del mes:</span><strong>${datos.matriculaInicio}</strong></div>
        <div class="reg-kv-row"><span>Entrados en el mes:</span><strong style="color:#15803d;">+${datos.entradosMes.length}</strong></div>
        <div class="reg-kv-row"><span>Salidos en el mes:</span><strong style="color:#b91c1c;">-${datos.salidosMes.length}</strong></div>
        <div class="reg-kv-row reg-kv-total"><span>Total Final de Matrícula:</span><strong>${datos.matriculaFinal}</strong></div>
      </div>

      <div class="reg-sum-card reg-sum-card-blue">
        <h4>📈 Cierre Estadístico del Mes</h4>
        <div class="reg-kv-row"><span>Días de clase dictados:</span><strong>${datos.diasClase}</strong></div>
        <div class="reg-kv-row"><span>Asistencia Total del Curso:</span><strong style="color:#15803d;">${datos.asistenciaTotal}</strong></div>
        <div class="reg-kv-row"><span>Inasistencia Total del Curso:</span><strong style="color:#b91c1c;">${datos.inasistenciaTotal}</strong></div>
        <div class="reg-kv-row"><span>Media de Asistencia (Asist. / Días):</span><strong style="color:#1e3a8a;">${datos.mediaAsistencia}</strong></div>
        <div class="reg-kv-row reg-kv-total"><span>% de Asistencia Mensual:</span><strong style="color:${datos.pctAsistencia >= 85 ? '#15803d' : '#b45309'};">${datos.pctAsistencia}%</strong></div>
      </div>
    </div>
  `;

  if (datos.entradosMes.length > 0 || datos.salidosMes.length > 0) {
    html += `<div class="reg-movs-box">`;
    if (datos.entradosMes.length > 0) {
      html += `<div><strong style="color:#15803d;">📥 Entrados (${datos.entradosMes.length}):</strong> ${datos.entradosMes.map(e => `${escHtml(e.nombre)} (${escHtml(e.fechaIngreso)})`).join(" • ")}</div>`;
    }
    if (datos.salidosMes.length > 0) {
      html += `<div style="margin-top:4px;"><strong style="color:#b91c1c;">📤 Salidos (${datos.salidosMes.length}):</strong> ${datos.salidosMes.map(e => `${escHtml(e.nombre)} — ${escHtml(e.motivoMovimiento || e.estado)} (${escHtml(e.fechaMovimiento)})`).join(" • ")}</div>`;
    }
    html += `</div>`;
  }

  // TABLA PRINCIPAL POR ESTUDIANTE
  html += `
    <div class="table-wrap">
      <table class="app-table reg-mensual-table">
        <thead>
          <tr>
            <th rowspan="2">Ord</th>
            <th rowspan="2" style="min-width:170px;">Estudiante</th>
            <th rowspan="2">Grp</th>
            <th rowspan="2" style="background:#dcfce7; color:#15803d;">Asist.<br>${escHtml(datos.mes.slice(0,3))}</th>
            <th colspan="2" style="background:#fee2e2; color:#991b1b;">Inasistencias del Mes</th>
            <th colspan="3" style="background:#e8f0fe; color:#0d47a1;">Desglose por Área (${escHtml(datos.mes.slice(0,3))})</th>
            <th colspan="3" style="background:#ffedd5; color:#9a3412;">Totales Acumulados</th>
            ${!paraImpresion ? '<th rowspan="2">Mov.</th>' : ''}
          </tr>
          <tr>
            <th style="background:#f5f3ff; color:#6d28d9;">Justif.</th>
            <th style="background:#fef2f2; color:#b91c1c;">Injust.</th>
            <th style="background:#f1f5f9;">Teoría</th>
            <th style="background:#e8f0fe; color:#0d47a1;">Taller</th>
            <th style="background:#ecfdf5; color:#065f46;">Ed. Fís.</th>
            <th>Mes Ant.</th>
            <th>Total Mes</th>
            <th>Acum.</th>
          </tr>
        </thead>
        <tbody>
  `;

  datos.filasAlumnos.forEach(f => {
    const e = f.est;
    const tachado = esEstudianteTachado(e);
    const clAcum = f.totalAcumulado >= 28 ? "cal-rojo" : (f.totalAcumulado >= 20 ? "cal-rojo" : (f.totalAcumulado >= 10 ? "val-CI" : ""));
    const badgeMov = formatearBadgeMovimientoEstudiante(e);

    html += `
      <tr class="${tachado ? 'fila-tachada' : ''}">
        <td><strong>${e.orden}</strong></td>
        <td class="td-left">
          <div>${escHtml(e.nombre)}</div>
          ${badgeMov ? `<div style="margin-top:2px;">${badgeMov}</div>` : ''}
        </td>
        <td>${escHtml(e.grupo)}</td>
        <td style="background:#f0fdf4; font-weight:800; color:#15803d;">${f.estuvoActivoEnMes ? f.asistenciasMes : "-"}</td>
        <td style="color:#6d28d9; font-weight:700;">${fmt(f.inasJustif)}</td>
        <td style="color:#b91c1c; font-weight:700;">${fmt(f.inasInjustif)}</td>
        <td>${fmt(f.inasTeoria)}</td>
        <td style="color:#0d47a1; font-weight:700;">${fmt(f.inasTaller)}</td>
        <td style="color:#065f46; font-weight:700;">${fmt(f.inasEdFis)}</td>
        <td>${fmt(f.acumAnterior)}</td>
        <td><strong>${fmt(f.totalMes)}</strong></td>
        <td class="${clAcum}"><strong>${f.totalAcumulado}</strong></td>
        ${!paraImpresion ? `<td><button type="button" class="btn-outline" style="padding:3px 6px; font-size:10.5px;" title="Registrar pase, baja o ingreso" onclick="abrirModalMovimientoEstudiante(${e.filaHoja})">🔄</button></td>` : ''}
      </tr>
    `;
  });

  html += `</tbody></table></div>`;
  return html;
}

let subVistaRegistroMensual = "ASISTENCIAS"; // "ASISTENCIAS" | "DATOS_PERSONALES"
let mostrarBajasEnDatosPersonales = true;

function cambiarSubVistaRegistro(nuevaSub) {
  subVistaRegistroMensual = nuevaSub === "DATOS_PERSONALES" ? "DATOS_PERSONALES" : "ASISTENCIAS";
  renderVistaRegistroMensual();
}

function toggleMostrarBajasDatosPersonales(checked) {
  mostrarBajasEnDatosPersonales = Boolean(checked);
  renderVistaRegistroMensual();
}

function normalizarFechaNacimientoISO(valor) {
  const s = String(valor || "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}

function formatearFechaNacDDMMYYYY(valor) {
  const iso = normalizarFechaNacimientoISO(valor);
  if (!iso) return "-";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function calcularEdadAutomatica(fechaNacStr) {
  const iso = normalizarFechaNacimientoISO(fechaNacStr);
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || y < 1950 || y > 2040) return "";
  const hoy = new Date();
  let edad = hoy.getFullYear() - y;
  const mesActual = hoy.getMonth() + 1;
  const diaActual = hoy.getDate();
  if (mesActual < m || (mesActual === m && diaActual < d)) {
    edad--;
  }
  return (edad >= 0 && edad <= 99) ? String(edad) : "";
}

function puedeEditarDatosPersonalesActual() {
  if (typeof esRolFamiliaActual === "function" && esRolFamiliaActual()) return false;
  if (typeof esPreceptorEnCursoActual === "function" && esPreceptorEnCursoActual()) return true;
  if (typeof tieneAlgunRolActual === "function" && tieneAlgunRolActual(["ADMIN", "DIRECTIVO", "SECRETARIA", "JEFE_PR"])) return true;
  return false;
}

function construirHTMLGrillaDatosPersonales(paraImpresion = false) {
  const cursoLimpio = (estado.cursoActual || "").replace(/_/g, " ");
  const prec = document.getElementById("asistPreceptor")?.value.trim() || "Preceptoría";
  const puedeEditar = !paraImpresion && puedeEditarDatosPersonalesActual();
  const ests = (estado.estudiantes || []).filter(e => mostrarBajasEnDatosPersonales || !esEstudianteTachado(e));

  let html = "";
  if (paraImpresion) {
    html += `
      <div style="border-bottom:2px solid #0f172a; padding-bottom:6px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;">
        <div class="print-crest-hdr">
          <img src="logo.png" class="print-crest-md" alt="" onerror="this.style.display='none'">
          <div>
            <div style="font-size:14px; font-weight:900; color:#0f172a;">E.E.S.T. N° 2 "Pbro. Dr. Manuel de San Ginés" — San Fernando</div>
            <div style="font-size:12px; font-weight:800; color:#1e3a8a;">REGISTRO DE DATOS PERSONALES DE ESTUDIANTES</div>
          </div>
        </div>
        <div style="text-align:right; font-size:11px; font-weight:700;">
          Curso: ${escHtml(cursoLimpio)} | Ciclo ${escHtml(estado.cicloActual || "2026")}<br>
          Preceptor/a: ${escHtml(prec)}
        </div>
      </div>
    `;
  }

  if (paraImpresion) {
    html += `
      <table class="app-table reg-dp-table reg-dp-table-print">
        <thead>
          <tr>
            <th style="width:3%;">N°</th>
            <th style="width:16%;">Apellido y Nombres</th>
            <th style="width:4%; background:#eff6ff; color:#1e3a8a;">Edad</th>
            <th style="width:7.5%;">Fecha Nac.</th>
            <th style="width:7.5%;">Nacionalidad</th>
            <th style="width:6%;">Legajo</th>
            <th style="width:9%;">Documento</th>
            <th style="width:16%;">Domicilio</th>
            <th style="width:13%;">Adulto Responsable</th>
            <th style="width:9%;">Tel. Madre / Tutor 1</th>
            <th style="width:9%;">Tel. Padre / Tutor 2</th>
          </tr>
        </thead>
        <tbody>
    `;
  } else {
    html += `
      <div class="table-wrap">
        <table class="app-table reg-dp-table">
          <thead>
            <tr>
              <th style="width:42px;">N°</th>
              <th style="min-width:190px;">Apellido y Nombres</th>
              <th style="width:58px; background:#eff6ff; color:#1e3a8a;" title="Calculada automáticamente según la fecha de nacimiento (no editable)">Edad<br><small style="font-weight:700; font-size:9px;">(Auto)</small></th>
              <th style="min-width:132px;">Fecha de<br>Nacimiento</th>
              <th style="min-width:115px;">Nacionalidad</th>
              <th style="min-width:90px;">N° de<br>Legajo</th>
              <th style="min-width:162px;">Tipo y N° de<br>Documento</th>
              <th style="min-width:210px;">Domicilio (Calle, Nro, Localidad, CP)</th>
              <th style="min-width:175px;">Adulto Responsable</th>
              <th style="min-width:132px;">Tel. Madre /<br>Tutor 1</th>
              <th style="min-width:132px;">Tel. Padre /<br>Tutor 2</th>
            </tr>
          </thead>
          <tbody>
    `;
  }

  if (ests.length === 0) {
    html += `<tr><td colspan="11" style="padding:14px; color:#64748b;">No hay estudiantes cargados en este curso.</td></tr>`;
  } else {
    ests.forEach(e => {
      const tachado = esEstudianteTachado(e);
      const fechaIso = normalizarFechaNacimientoISO(e.fechaNacimiento);
      const edadAuto = calcularEdadAutomatica(fechaIso);
      const badgeMov = formatearBadgeMovimientoEstudiante(e);
      const tipoDoc = String(e.tipoDocumento || "DNI").toUpperCase();

      if (paraImpresion || !puedeEditar) {
        const docTxt = e.dni ? `${tipoDoc} ${e.dni}` : "-";
        html += `
          <tr class="${tachado ? 'fila-tachada' : ''}">
            <td><strong>${e.orden}</strong></td>
            <td class="td-left">
              <div>${escHtml(e.nombre)}</div>
              ${badgeMov ? `<div style="margin-top:2px;">${badgeMov}</div>` : ""}
            </td>
            <td style="background:#f8fafc; font-weight:800; color:#1e3a8a;">${edadAuto || "-"}</td>
            <td>${formatearFechaNacDDMMYYYY(fechaIso)}</td>
            <td>${escHtml(e.nacionalidad || "-")}</td>
            <td><strong>${escHtml(e.numeroLegajo || "-")}</strong></td>
            <td>${escHtml(docTxt)}</td>
            <td class="td-left">${escHtml(e.domicilio || "-")}</td>
            <td class="td-left">${escHtml(e.adultoResponsable || "-")}</td>
            <td>${escHtml(e.telefonoFamilia || "-")}${(!paraImpresion && typeof construirMiniAccionesTelefonoHTML === "function") ? " " + construirMiniAccionesTelefonoHTML(e.telefonoFamilia, "Tutor 1") : ""}</td>
            <td>${escHtml(e.telefonoFamilia2 || "-")}${(!paraImpresion && typeof construirMiniAccionesTelefonoHTML === "function") ? " " + construirMiniAccionesTelefonoHTML(e.telefonoFamilia2, "Tutor 2") : ""}</td>
          </tr>
        `;
      } else {
        html += `
          <tr class="${tachado ? 'fila-tachada' : ''}" data-fila-dp="${e.filaHoja}">
            <td><strong>${e.orden}</strong></td>
            <td class="td-left">
              <div>${escHtml(e.nombre)}</div>
              ${badgeMov ? `<div style="margin-top:2px;">${badgeMov}</div>` : ""}
            </td>
            <td class="dp-edad-cell" id="dpEdad-${e.filaHoja}" title="Se calcula y actualiza automáticamente al cumplir años">${edadAuto || "-"}</td>
            <td>
              <input type="date" class="dp-inp" value="${escHtml(fechaIso)}" onchange="guardarCampoDatoPersonal(${e.filaHoja}, 'fechaNacimiento', this.value, this)">
            </td>
            <td>
              <input type="text" class="dp-inp" placeholder="ARGENTINA" value="${escHtml(e.nacionalidad || "")}" onchange="guardarCampoDatoPersonal(${e.filaHoja}, 'nacionalidad', this.value, this)">
            </td>
            <td>
              <input type="text" class="dp-inp dp-inp-center" placeholder="N° Legajo" value="${escHtml(e.numeroLegajo || "")}" onchange="guardarCampoDatoPersonal(${e.filaHoja}, 'numeroLegajo', this.value, this)">
            </td>
            <td>
              <div class="dp-doc-wrap">
                <select class="dp-sel-doc" onchange="guardarCampoDatoPersonal(${e.filaHoja}, 'tipoDocumento', this.value, this)">
                  ${["DNI", "CI", "PAS", "PRE"].map(td => `<option value="${td}" ${tipoDoc === td ? "selected" : ""}>${td}</option>`).join("")}
                </select>
                <input type="text" class="dp-inp" inputmode="numeric" placeholder="Sin puntos" value="${escHtml(e.dni || "")}" onchange="guardarCampoDatoPersonal(${e.filaHoja}, 'dni', this.value, this)">
              </div>
            </td>
            <td>
              <input type="text" class="dp-inp" placeholder="Calle, Nro, Localidad..." value="${escHtml(e.domicilio || "")}" onchange="guardarCampoDatoPersonal(${e.filaHoja}, 'domicilio', this.value, this)">
            </td>
            <td>
              <input type="text" class="dp-inp" placeholder="Apellido y Nombre" value="${escHtml(e.adultoResponsable || "")}" onchange="guardarCampoDatoPersonal(${e.filaHoja}, 'adultoResponsable', this.value, this)">
            </td>
            <td>
              <div class="dp-tel-wrap">
                <input type="tel" class="dp-inp" inputmode="tel" placeholder="Ej: 1154829301" value="${escHtml(e.telefonoFamilia || "")}" onchange="guardarCampoDatoPersonal(${e.filaHoja}, 'telefonoFamilia', this.value, this)">
                ${typeof construirMiniAccionesTelefonoHTML === "function" ? construirMiniAccionesTelefonoHTML(e.telefonoFamilia, "Tutor 1") : ""}
              </div>
            </td>
            <td>
              <div class="dp-tel-wrap">
                <input type="tel" class="dp-inp" inputmode="tel" placeholder="Ej: 1167392048" value="${escHtml(e.telefonoFamilia2 || "")}" onchange="guardarCampoDatoPersonal(${e.filaHoja}, 'telefonoFamilia2', this.value, this)">
                ${typeof construirMiniAccionesTelefonoHTML === "function" ? construirMiniAccionesTelefonoHTML(e.telefonoFamilia2, "Tutor 2") : ""}
              </div>
            </td>
          </tr>
        `;
      }
    });
  }

  html += paraImpresion ? `</tbody></table>` : `</tbody></table></div>`;
  return html;
}

async function guardarCampoDatoPersonal(filaHoja, campo, valorRaw, inputEl) {
  const est = (estado.estudiantes || []).find(e => e.filaHoja === Number(filaHoja));
  if (!est) return;

  let valor = String(valorRaw || "").trim();
  if (campo === "dni") {
    valor = valor.replace(/\D+/g, "");
    if (inputEl) inputEl.value = valor;
  } else if (["nacionalidad", "numeroLegajo", "domicilio", "tipoDocumento", "adultoResponsable"].includes(campo)) {
    valor = valor.toUpperCase();
    if (inputEl && inputEl.tagName === "INPUT") inputEl.value = valor;
  }

  // Actualizar edad automáticamente en pantalla si cambió la fecha de nacimiento
  if (campo === "fechaNacimiento") {
    const tdEdad = document.getElementById(`dpEdad-${filaHoja}`);
    if (tdEdad) {
      const edadNueva = calcularEdadAutomatica(valor);
      tdEdad.textContent = edadNueva || "-";
    }
  }

  const payloadDatos = {};
  payloadDatos[campo] = valor;

  try {
    if (inputEl) inputEl.classList.add("dp-saving");
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "guardarDatosPersonalesEstudiante",
        curso: estado.cursoActual,
        filaHoja: est.filaHoja,
        datosPersonales: payloadDatos
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    est[campo] = valor;
    if (inputEl) {
      inputEl.classList.remove("dp-saving");
      inputEl.classList.add("dp-saved");
      setTimeout(() => inputEl.classList.remove("dp-saved"), 1100);
    }
  } catch (err) {
    if (inputEl) inputEl.classList.remove("dp-saving");
    mostrarToast("⚠️ Error al guardar dato: " + err.message, 4000);
  }
}

function renderVistaRegistroMensual() {
  const cont = document.getElementById("contenedorVistaRegistroMensual");
  if (!cont) return;

  const subTabsHTML = `
    <div class="reg-subtabs-bar">
      <button type="button" class="reg-subtab-btn ${subVistaRegistroMensual === "ASISTENCIAS" ? "active" : ""}" onclick="cambiarSubVistaRegistro('ASISTENCIAS')">
        📊 Cierre Mensual de Asistencias
      </button>
      <button type="button" class="reg-subtab-btn ${subVistaRegistroMensual === "DATOS_PERSONALES" ? "active" : ""}" onclick="cambiarSubVistaRegistro('DATOS_PERSONALES')">
        🗂️ Datos Personales (Grilla Editable)
      </button>
    </div>
  `;

  if (subVistaRegistroMensual === "DATOS_PERSONALES") {
    const toolbarDP = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px; margin-bottom:12px;">
        <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
          <span style="font-size:12px; font-weight:800; color:#1e3a8a;">
            ✏️ Guardado automático al modificar cada celda — La <b>Edad</b> se calcula sola y <b>Adulto Responsable, DNI y Teléfonos</b> se sincronizan con el Legajo.
          </span>
          <label style="font-size:12px; font-weight:700; color:#475569; display:inline-flex; align-items:center; gap:5px; cursor:pointer;">
            <input type="checkbox" ${mostrarBajasEnDatosPersonales ? "checked" : ""} onchange="toggleMostrarBajasDatosPersonales(this.checked)">
            Mostrar bajas / pases
          </label>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          ${puedeEditarDatosPersonalesActual() ? `
            <button type="button" class="btn-outline" onclick="abrirModalNuevoAlumno()">+ Alumno</button>
            <button type="button" class="btn-outline" onclick="abrirModalCargaMasivaAlumnos()">+ Lote</button>
            <button type="button" class="btn-outline" onclick="abrirModalAsignarGrupos()">🏷️ Grupos</button>
            <button type="button" class="btn-outline" onclick="renumerarOrdenEstudiantesCurso(false)">🔢 Renumerar</button>
          ` : ""}
          <button type="button" class="btn-main btn-print-blue" style="padding:8px 14px; font-size:12.5px;" onclick="imprimirDatosPersonalesA4()">
            🖨️ Imprimir / PDF
          </button>
        </div>
      </div>
    `;
    cont.innerHTML = subTabsHTML + toolbarDP + construirHTMLGrillaDatosPersonales(false);
    return;
  }

  const mes = inicializarMesRegistroDefault();
  const datos = calcularDatosCierreMensual(mes);

  const toolbarHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px; margin-bottom:12px;">
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <label style="font-size:12px; font-weight:800; color:#1e3a8a;">Mes de Cierre:</label>
        <select id="regSelectMes" onchange="cambiarMesRegistroMensual(this.value)" style="padding:6px 10px; border:1.5px solid #93c5fd; border-radius:6px; font-weight:800; font-size:13px;">
          ${MESES_LISTA.map(m => `<option value="${m}" ${m === mes ? "selected" : ""}>${m}</option>`).join("")}
        </select>

        <label style="font-size:12px; font-weight:800; color:#475569; margin-left:6px;">Días de clase del mes:</label>
        <input type="number" min="1" max="31" value="${datos.diasClase}" onchange="actualizarDiasClaseManualRegistro(this.value)" style="width:62px; padding:5px 7px; border:1px solid #cbd5e1; border-radius:6px; font-weight:800; text-align:center;" title="Detectado automáticamente por partes cargados (${datos.diasClaseAuto}). Podés ajustarlo si faltó cargar algún día.">
        <small style="color:#64748b; font-size:11px;">(Auto: ${datos.diasClaseAuto} días con parte)</small>
      </div>

      <button type="button" class="btn-main btn-print-blue" style="padding:8px 14px; font-size:12.5px;" onclick="imprimirRegistroMensualA4()">
        🖨️ Imprimir / PDF Cierre de ${escHtml(mes)}
      </button>
    </div>
  `;

  cont.innerHTML = subTabsHTML + toolbarHTML + construirHTMLContenidoRegistroMensual(datos, false);
}

function imprimirRegistroMensualA4() {
  const root = document.getElementById("printRegistroRoot");
  if (!root) return;
  const mes = inicializarMesRegistroDefault();
  const datos = calcularDatosCierreMensual(mes);
  root.innerHTML = construirHTMLContenidoRegistroMensual(datos, true);
  document.body.classList.remove("print-mode-comunicado", "print-mode-acta", "print-mode-ayuda");
  document.body.classList.add("print-mode-registro");
  window.print();
  setTimeout(() => document.body.classList.remove("print-mode-registro"), 600);
}

function setOrientacionImpresionTemporal(orientacion) {
  let st = document.getElementById("dynamicPrintPageStyle");
  if (!st) {
    st = document.createElement("style");
    st.id = "dynamicPrintPageStyle";
    document.head.appendChild(st);
  }
  if (orientacion === "landscape") {
    st.textContent = "@media print { @page { size: A4 landscape; margin: 5mm; } }";
  } else {
    st.textContent = "";
  }
}

function imprimirDatosPersonalesA4() {
  const root = document.getElementById("printRegistroRoot");
  if (!root) return;
  root.innerHTML = construirHTMLGrillaDatosPersonales(true);
  document.body.classList.remove("print-mode-comunicado", "print-mode-acta", "print-mode-ayuda");
  document.body.classList.add("print-mode-registro");
  setOrientacionImpresionTemporal("landscape");
  window.print();
  setTimeout(() => {
    document.body.classList.remove("print-mode-registro");
    setOrientacionImpresionTemporal("");
  }, 600);
}


// Mostrar automáticamente el Grupo seleccionado debajo del turno en el Parte Diario imprimible
(function parchearGrupoEnParteDiario() {
  if (typeof window.construirDatosParteDinamico === "function" && !window.construirDatosParteDinamico._conGrupoTag) {
    const origConstruir = window.construirDatosParteDinamico;
    const wrapped = function() {
      const dias = origConstruir.apply(this, arguments);
      if (Array.isArray(dias)) {
        dias.forEach(d => {
          (d.subjects || []).forEach(s => {
            const grp = String(s.grupo || "").trim().toUpperCase();
            if (
              s.isTaller &&
              grp &&
              !["TEORÍA", "TEORIA", "TEO", "CURSO", "SIN ASIGNAR", "TALLER"].includes(grp) &&
              !String(s.shift || "").toUpperCase().includes(grp)
            ) {
              s.shift = `${s.shift}<span class="pd-grp-tag">${escHtml(grp)}</span>`;
            }
          });
        });
      }
      return dias;
    };
    wrapped._conGrupoTag = true;
    window.construirDatosParteDinamico = wrapped;
  }
})();
