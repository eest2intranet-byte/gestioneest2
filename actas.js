// ============================================================================
// ACTAS.JS — Generador Oficial de Actas (Dec. 2299/11 y Res. 1650/24)
// ============================================================================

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
