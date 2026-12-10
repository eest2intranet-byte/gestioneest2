// ============================================================================
// ALUMNO_FAMILIAS.JS — Legajo Individual, Portal Familias, Pendientes y Comunicados
// ============================================================================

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
