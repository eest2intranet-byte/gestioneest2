// ============================================================================
// MÓDULO HOME INSTITUCIONAL + NÓMINA DE PERSONAL (personal_home.js)
// E.E.S.T. N° 2 "Pbro. Dr. Manuel de San Ginés" — San Fernando
// ============================================================================

let nominaPersonalCache = [];
let filtroPersonalRol = "TODOS";
let filtroPersonalTexto = "";
let personalEnEdicionId = "";
let materiasPersonalEditTemp = [];
let catalogoCursosMatsPersonal = [];

function puedeVerPersonalEscuelaActual() {
  return typeof tieneAlgunRolActual === "function" && tieneAlgunRolActual(["ADMIN", "DIRECTIVO", "SECRETARIA"]);
}

// ============================================================================
// 1. VISTA INICIO (HOME INSTITUCIONAL CON LOGO Y TARJETAS GRANDES)
// ============================================================================

function renderVistaHome() {
  const cont = document.getElementById("contenedorVistaHome");
  if (!cont) return;

  const u = estado.usuarioActual || {};
  const roles = typeof obtenerRolesActuales === "function" ? obtenerRolesActuales() : [];
  const esFam = typeof esRolFamiliaActual === "function" && esRolFamiliaActual();
  const esJefe = typeof esAdminODirectivoActual === "function" && esAdminODirectivoActual();
  const esPRCurso = typeof esPreceptorEnCursoActual === "function" && esPreceptorEnCursoActual();
  const puedeVerPersonal = puedeVerPersonalEscuelaActual();
  const tieneCurso = Boolean(estado.cursoActual && (estado.cursos || []).length > 0);
  const cursoLimpio = tieneCurso ? estado.cursoActual.replace(/_/g, " ") : "Sin curso asignado";
  const cantActivos = (estado.estudiantes || []).filter(e => typeof esEstudianteTachado === "function" ? !esEstudianteTachado(e) : true).length;

  const tarjetas = [];

  if (!esFam) {
    if (esPRCurso && tieneCurso) {
      tarjetas.push({
        icon: "📋", title: "Asistencia Diaria", desc: "Tomar lista, registrar tardanzas/justificaciones y enviar parte por WhatsApp",
        cls: "home-card-blue", action: "mostrarVista('asistencia')"
      });
      tarjetas.push({
        icon: "🖨️", title: "Parte Diario Imprimible", desc: "Generar el Parte Diario mensual o anual en formato A4 listo para imprimir",
        cls: "home-card-teal", action: "mostrarVista('parte')"
      });
      tarjetas.push({
        icon: "📆", title: "Registro Mensual (Cierre)", desc: "Planilla de cierre mensual: asistencias, justificadas, taller/ed. física, media y %",
        cls: "home-card-cyan", action: "mostrarVista('registro')"
      });
    }

    if ((esPRCurso || roles.includes("DOCENTE") || roles.includes("SECRETARIA")) && tieneCurso) {
      tarjetas.push({
        icon: "📚", title: "Calificaciones por Materia", desc: "Cargar valoraciones TEA/TEP/TED, cuatrimestres e intensificaciones",
        cls: "home-card-indigo", action: "mostrarVista('materia')"
      });
    }

    if ((esPRCurso || roles.includes("EOE") || roles.includes("SECRETARIA")) && tieneCurso) {
      tarjetas.push({
        icon: "👤", title: "Legajo por Estudiante", desc: "Asistencia 75% por materia, materias pendientes, comunicados y boletín",
        cls: "home-card-green", action: "mostrarVista('alumno')"
      });
    }

    if ((esPRCurso || roles.includes("EOE")) && tieneCurso) {
      tarjetas.push({
        icon: "📄", title: "Actas Institucionales", desc: "Actas de 10/20/28 inasistencias, incomparecencia y actas reservadas",
        cls: "home-card-amber", action: "mostrarVista('actas')"
      });
    }

    if ((esPRCurso || roles.includes("EOE") || roles.includes("SECRETARIA")) && tieneCurso) {
      tarjetas.push({
        icon: "📊", title: "Planilla General", desc: "Vista completa de todas las materias y estudiantes del curso activo",
        cls: "home-card-slate", action: "mostrarVista('planilla')"
      });
    }

    if (puedeVerPersonal) {
      tarjetas.push({
        icon: "👔", title: "Personal de la Escuela", desc: "Nómina de docentes, preceptores, secretaría, EOE y asignación de cursos",
        cls: "home-card-purple", action: "mostrarVista('personal')"
      });
    }

    tarjetas.push({
      icon: "🏫", title: "Cursos de la Escuela", desc: tieneCurso ? `Curso activo: ${cursoLimpio} — Tocá para cambiar o buscar` : "Ver cursos disponibles",
      cls: "home-card-sky", action: "abrirModalSelectorCurso(false)"
    });

    tarjetas.push({
      icon: "🔎", title: "Buscar Estudiante", desc: "Buscador en toda la escuela por Apellido, Nombre o DNI para consultar su legajo",
      cls: "home-card-green", action: "abrirModalBuscadorEstudiantes()"
    });

    if (esPRCurso && tieneCurso) {
      tarjetas.push({
        icon: "🗓️", title: "Horarios del Parte", desc: "Editar bloques horarios, profesores del parte y preceptores por turno",
        cls: "home-card-cyan", action: "abrirModalConfigHorario()"
      });
    }

    tarjetas.push({
      icon: "🎯", title: "Mis Cargos y Cursos", desc: "Ver tus cursos/materias asignados, sincronizar o sumar un 2° cargo",
      cls: "home-card-blue-soft", action: "abrirModalMisAsignaciones()"
    });

    if (esJefe) {
      tarjetas.push({
        icon: "👥", title: "Usuarios y Códigos", desc: "Auditoría de accesos, códigos de autoregistro e importación de backup",
        cls: "home-card-indigo-soft", action: "abrirModalGestionUsuarios()"
      });
      tarjetas.push({
        icon: "📅", title: "Ciclos Lectivos", desc: "Administrar años lectivos y asistente de cierre / pase de año",
        cls: "home-card-teal-soft", action: "abrirModalCiclosLectivos()"
      });
    }

    tarjetas.push({
      icon: "❓", title: "Guía de Uso y RA", desc: "Tutorial por rol y normativa DGCyE (Res. 1650/24, asistencias y notas)",
      cls: "home-card-neutral", action: "abrirModalAyuda()"
    });
  }

  const avisoSinCursos = (!esFam && !tieneCurso) ? `
    <div style="background:#fffbeb; border:1.5px solid #f59e0b; color:#92400e; border-radius:10px; padding:12px 14px; margin-bottom:14px; font-size:13px; line-height:1.45;">
      <strong>📌 Todavía no tenés cursos asignados en tu perfil.</strong><br>
      Tocá <b>🎯 Mis Cargos y Cursos ➔ 🔄 Sincronizar desde Horarios</b> o solicitá a Jefatura de Preceptores / Dirección que te asignen desde <i>Personal de la Escuela</i>.
    </div>
  ` : "";

  cont.innerHTML = `
    <div class="home-hero-card">
      <div class="home-hero-logo-wrap">
        <img class="school-logo-eest2" alt="Escudo E.E.S.T. N° 2">
      </div>
      <div class="home-hero-info">
        <div class="home-hero-school">E.E.S.T. N° 2 "Pbro. Dr. Manuel de San Ginés" — San Fernando</div>
        <h2 class="home-hero-greeting">Hola, ${escHtml(u.nombre || "Usuario")}</h2>
        <div class="home-hero-badges">
          <span class="home-pill home-pill-role">👤 ${escHtml(roles.join(" + ") || "USUARIO")}</span>
          <span class="home-pill home-pill-cycle">📅 Ciclo ${escHtml(estado.cicloActual || "2026")}</span>
          <span class="home-pill home-pill-course">🏫 ${escHtml(cursoLimpio)}${tieneCurso ? ` (${cantActivos} activos)` : ""}</span>
        </div>
      </div>
    </div>

    ${(() => {
      const misCursosHome = (!esFam && typeof obtenerCursosPropiosUsuario === "function")
        ? obtenerCursosPropiosUsuario(estado.cursos || [])
        : [];
      if (misCursosHome.length === 0) return "";
      return `
        <div class="home-my-courses-bar">
          <span class="hmc-label">⭐ Mis Cursos:</span>
          <div class="hmc-btns">
            ${misCursosHome.map(c => {
              const isAct = c === estado.cursoActual;
              const limpio = c.replace(/_/g, " ");
              const cEsc = escHtml(c).replace(/'/g, "\'");
              return `<button type="button" class="home-my-course-btn ${isAct ? "active" : ""}" onclick="cambiarCurso('${cEsc}')">${isAct ? "✓ " : ""}${escHtml(limpio)}</button>`;
            }).join("")}
            <button type="button" class="home-my-course-btn home-my-course-btn-more" onclick="abrirModalSelectorCurso(false, true)">🔎 Otros cursos</button>
          </div>
        </div>
      `;
    })()}

    ${avisoSinCursos}

    <div class="home-cards-grid">
      ${tarjetas.map(t => `
        <button type="button" class="home-action-card ${t.cls}" onclick="${t.action}">
          <span class="hac-icon">${t.icon}</span>
          <span class="hac-body">
            <strong>${t.title}</strong>
            <small>${t.desc}</small>
          </span>
          <span class="hac-arrow">›</span>
        </button>
      `).join("")}
    </div>
  `;

  if (typeof cargarLogosEscudoEEST2 === "function") cargarLogosEscudoEEST2();
}

// ============================================================================
// 2. VISTA PERSONAL DE LA ESCUELA (ADMIN / DIRECTIVO / SECRETARIA)
// ============================================================================

async function renderVistaPersonal() {
  const cont = document.getElementById("contenedorVistaPersonal");
  if (!cont) return;

  if (!puedeVerPersonalEscuelaActual()) {
    cont.innerHTML = `<p style="padding:14px; color:#b91c1c;">Esta sección es exclusiva para Dirección, Secretaría y Administración.</p>`;
    return;
  }

  cont.innerHTML = `<p style="padding:14px; color:#64748b;">⏳ Cargando nómina de personal de la escuela...</p>`;

  try {
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: "listarNominaPersonal" })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    nominaPersonalCache = json.personal || [];
    catalogoCursosMatsPersonal = json.catalogoCursos || [];
    dibujarInterfazPersonal();
  } catch (err) {
    cont.innerHTML = `<div style="padding:14px; color:#b91c1c; background:#fef2f2; border:1px solid #fecaca; border-radius:8px;">
      ⚠️ Error al cargar Personal de la Escuela: ${escHtml(err.message)}<br>
      <small>Si todavía no ejecutaste <b>actualizacion_personal_eest2.sql</b> en Supabase SQL Editor, hacelo primero y recargá.</small>
    </div>`;
  }
}

function dibujarInterfazPersonal() {
  const cont = document.getElementById("contenedorVistaPersonal");
  if (!cont) return;

  const todosCursos = (estado.cursosTotales && estado.cursosTotales.length > 0) ? estado.cursosTotales : (estado.cursos || []);
  const conteos = { TODOS: nominaPersonalCache.length, DOCENTE: 0, PRECEPTOR: 0, SECRETARIA: 0, JEFE_PR: 0, EOE: 0, DIRECTIVO: 0 };
  nominaPersonalCache.forEach(p => {
    const rs = [p.rol, p.rol_secundario].filter(Boolean);
    rs.forEach(r => { if (conteos[r] !== undefined) conteos[r]++; });
  });

  const filtrados = nominaPersonalCache.filter(p => {
    if (filtroPersonalRol !== "TODOS") {
      if (p.rol !== filtroPersonalRol && p.rol_secundario !== filtroPersonalRol) return false;
    }
    if (filtroPersonalTexto) {
      const busq = `${p.apellido} ${p.nombre} ${p.dni} ${p.email_abc} ${p.rol} ${p.rol_secundario} ${(p.cursos_asignados || []).join(" ")}`.toLowerCase();
      if (!busq.includes(filtroPersonalTexto)) return false;
    }
    return true;
  });

  const chipsRoles = [
    { k: "TODOS", l: `Todos (${conteos.TODOS})` },
    { k: "DOCENTE", l: `📚 Docentes (${conteos.DOCENTE})` },
    { k: "PRECEPTOR", l: `📋 Preceptores (${conteos.PRECEPTOR})` },
    { k: "SECRETARIA", l: `🗂️ Secretaría (${conteos.SECRETARIA})` },
    { k: "JEFE_PR", l: `⭐ Jef. Preceptores (${conteos.JEFE_PR})` },
    { k: "EOE", l: `🤝 EOE (${conteos.EOE})` },
    { k: "DIRECTIVO", l: `🏛️ Directivos (${conteos.DIRECTIVO})` }
  ];

  const htmlForm = `
    <div id="boxFormPersonalEscuela" style="background:#f8fafc; border:1.5px solid #cbd5e1; border-radius:10px; padding:14px; margin-bottom:16px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <h3 id="lblTituloFormPersonal" style="font-size:14px; color:#1e3a8a; font-weight:900;">➕ Cargar o Editar Personal de la Escuela</h3>
        <button type="button" class="btn-outline" style="font-size:11.5px;" onclick="limpiarFormPersonalEscuela()">🧹 Limpiar formulario</button>
      </div>

      <div class="form-grid">
        <div class="form-group">
          <label>Apellido (Principal)</label>
          <input type="text" id="perFormApellido" placeholder="Ej: NAVARRO">
        </div>
        <div class="form-group">
          <label>Primer Nombre</label>
          <input type="text" id="perFormNombre" placeholder="Ej: ESTEBAN">
        </div>
        <div class="form-group">
          <label>DNI (sin puntos — Opcional)</label>
          <input type="text" id="perFormDni" inputmode="numeric" placeholder="Ej: 33920415">
        </div>
        <div class="form-group">
          <label>Correo @abc.gob.ar (Recomendado)</label>
          <input type="email" id="perFormEmail" placeholder="usuario@abc.gob.ar">
        </div>
        <div class="form-group">
          <label>Cargo / Rol Principal</label>
          <select id="perFormRol" onchange="actualizarCamposAsignacionPersonal()">
            <option value="DOCENTE">📚 DOCENTE</option>
            <option value="PRECEPTOR">📋 PRECEPTOR/A</option>
            <option value="SECRETARIA">🗂️ SECRETARÍA</option>
            <option value="JEFE_PR">⭐ JEFE/A DE PRECEPTORES</option>
            <option value="EOE">🤝 EOE / TRAYECTORIAS</option>
            <option value="DIRECTIVO">🏛️ DIRECTIVO</option>
            <option value="ADMIN">🛡️ ADMIN</option>
          </select>
        </div>
        <div class="form-group">
          <label>2° Cargo (Opcional)</label>
          <select id="perFormRol2" onchange="actualizarCamposAsignacionPersonal()">
            <option value="">Ninguno</option>
            <option value="DOCENTE">📚 DOCENTE</option>
            <option value="PRECEPTOR">📋 PRECEPTOR/A</option>
            <option value="SECRETARIA">🗂️ SECRETARÍA</option>
            <option value="JEFE_PR">⭐ JEFE/A DE PRECEPTORES</option>
            <option value="EOE">🤝 EOE / TRAYECTORIAS</option>
            <option value="DIRECTIVO">🏛️ DIRECTIVO</option>
          </select>
        </div>
      </div>

      <div id="perBoxCursosPR" style="display:none; margin-top:10px; background:#f0fdf4; border:1px solid #86efac; border-radius:8px; padding:10px;">
        <label style="font-size:11.5px; font-weight:800; color:#15803d; display:block; margin-bottom:6px;">📋 Cursos asignados como Preceptor/a:</label>
        <div id="perCheckboxesCursos" style="display:flex; flex-wrap:wrap; gap:8px;">
          ${todosCursos.map(c => `
            <label style="display:inline-flex; align-items:center; gap:5px; background:#fff; border:1px solid #bbf7d0; padding:4px 8px; border-radius:6px; font-size:12px; font-weight:700; cursor:pointer;">
              <input type="checkbox" class="chk-per-curso" value="${escHtml(c)}"> ${escHtml(c.replace(/_/g, " "))}
            </label>
          `).join("") || `<span style="font-size:12px; color:#64748b;">Todavía no hay cursos creados.</span>`}
        </div>
      </div>

      <div id="perBoxMateriasDoc" style="display:none; margin-top:10px; background:#fffbeb; border:1px solid #fcd34d; border-radius:8px; padding:10px;">
        <label style="font-size:11.5px; font-weight:800; color:#92400e; display:block; margin-bottom:6px;">📚 Cursos y Materias asignadas como Docente:</label>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:flex-end; margin-bottom:8px;">
          <div class="form-group" style="flex:1; min-width:140px;">
            <label>Curso</label>
            <select id="perSelCursoMat" onchange="alCambiarCursoMatPersonal()">
              ${catalogoCursosMatsPersonal.map(c => `<option value="${escHtml(c.curso)}">${escHtml(c.curso.replace(/_/g, " "))}</option>`).join("")}
            </select>
          </div>
          <div class="form-group" style="flex:1.5; min-width:180px;">
            <label>Materia</label>
            <select id="perSelMateriaDoc"></select>
          </div>
          <button type="button" class="btn-outline" style="border-color:#d97706; color:#92400e; height:36px;" onclick="agregarMateriaPersonalTemp()">+ Agregar Materia</button>
        </div>
        <div id="perChipsMateriasDoc" style="display:flex; flex-wrap:wrap; gap:6px;"></div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-top:12px;">
        <small style="color:#475569; font-weight:600;">Al guardar, si la persona ya ingresó con @abc.gob.ar sus permisos se actualizan al instante.</small>
        <button type="button" id="btnGuardarPersonalEscuela" class="btn-main btn-print-blue" style="padding:9px 16px; font-size:12.5px;" onclick="guardarPersonalNominaUI()">
          💾 Guardar en Nómina de Personal
        </button>
      </div>
    </div>
  `;

  let htmlTabla = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
      <input type="text" id="inpBuscarPersonal" class="course-nav-search" style="max-width:340px;" placeholder="🔎 Buscar por apellido, nombre, DNI o curso..." value="${escHtml(filtroPersonalTexto)}" oninput="filtrarPersonalTextoUI(this.value)">
      <div style="display:flex; flex-wrap:wrap; gap:5px;">
        ${chipsRoles.map(ch => `<button type="button" class="cnav-chip ${filtroPersonalRol === ch.k ? 'active' : ''}" onclick="filtrarPersonalRolUI('${ch.k}')">${ch.l}</button>`).join("")}
      </div>
    </div>
  `;

  if (filtrados.length === 0) {
    htmlTabla += `<p style="padding:14px; color:#64748b; text-align:center;">No hay personal cargado con ese filtro. Cargá el primer agente usando el formulario de arriba.</p>`;
  } else {
    htmlTabla += `<div class="table-wrap"><table class="app-table"><thead><tr>
      <th>Apellido y Nombre</th><th>DNI</th><th>Correo @abc</th><th>Cargo(s)</th><th>Cursos / Materias Asignadas</th><th>Estado</th><th>Acciones</th>
    </tr></thead><tbody>`;
    filtrados.forEach(p => {
      const rolesStr = p.rol + (p.rol_secundario ? ` + ${p.rol_secundario}` : "");
      const cursosTxt = (p.cursos_asignados || []).map(c => c.replace(/_/g, " ")).join(", ");
      const matsArr = Array.isArray(p.materias_asignadas) ? p.materias_asignadas : [];
      const matsTxt = matsArr.map(m => `${String(m.curso || "").replace(/_/g, " ")}: ${m.materia}`).join(" | ");
      const asigDisplay = [cursosTxt ? `🏫 ${cursosTxt}` : "", matsTxt ? `📚 ${matsTxt}` : ""].filter(Boolean).join("<br>") || "<span style='color:#94a3b8;'>Sin asignar</span>";
      const estCuenta = p.cuenta_vinculada
        ? `<span class="badge badge-ok">✅ Activo en App</span>`
        : `<span class="badge badge-warn">⏳ Precargado</span>`;

      htmlTabla += `
        <tr>
          <td class="td-left"><strong>${escHtml(p.apellido)}, ${escHtml(p.nombre)}</strong></td>
          <td>${escHtml(p.dni || "-")}</td>
          <td style="font-size:11.5px;">${escHtml(p.email_abc || "-")}</td>
          <td><span class="badge badge-grp">${escHtml(rolesStr)}</span></td>
          <td class="td-left" style="font-size:11.5px; max-width:260px;">${asigDisplay}</td>
          <td>${estCuenta}</td>
          <td style="white-space:nowrap;">
            <button type="button" class="btn-outline" style="padding:3px 7px; font-size:11px;" onclick="editarPersonalEnForm('${p.id}')">✏️ Editar</button>
            <button type="button" class="btn-danger-outline" style="padding:3px 7px; font-size:11px;" onclick="eliminarPersonalNominaUI('${p.id}', '${escHtml(p.apellido)}, ${escHtml(p.nombre)}')">🗑️</button>
          </td>
        </tr>
      `;
    });
    htmlTabla += `</tbody></table></div>`;
  }

  cont.innerHTML = htmlForm + htmlTabla;
  actualizarCamposAsignacionPersonal();
  alCambiarCursoMatPersonal();
  renderChipsMateriasPersonalTemp();
}

function filtrarPersonalRolUI(rol) {
  filtroPersonalRol = rol;
  dibujarInterfazPersonal();
}

function filtrarPersonalTextoUI(txt) {
  filtroPersonalTexto = String(txt || "").trim().toLowerCase();
  dibujarInterfazPersonal();
  const inp = document.getElementById("inpBuscarPersonal");
  if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
}

function actualizarCamposAsignacionPersonal() {
  const r1 = document.getElementById("perFormRol")?.value || "";
  const r2 = document.getElementById("perFormRol2")?.value || "";
  const rs = [r1, r2].filter(Boolean);
  const tieneTotal = rs.some(r => ["ADMIN", "DIRECTIVO", "SECRETARIA", "JEFE_PR", "EOE"].includes(r));
  const boxPR = document.getElementById("perBoxCursosPR");
  const boxDoc = document.getElementById("perBoxMateriasDoc");
  if (boxPR) boxPR.style.display = (rs.includes("PRECEPTOR") && !tieneTotal) ? "block" : "none";
  if (boxDoc) boxDoc.style.display = rs.includes("DOCENTE") ? "block" : "none";
}

function alCambiarCursoMatPersonal() {
  const selC = document.getElementById("perSelCursoMat");
  const selM = document.getElementById("perSelMateriaDoc");
  if (!selC || !selM) return;
  const hit = catalogoCursosMatsPersonal.find(c => c.curso === selC.value);
  const mats = (hit && hit.materias) || [];
  selM.innerHTML = mats.map(m => `<option value="${escHtml(m)}">${escHtml(m)}</option>`).join("") || `<option value="">Sin materias</option>`;
}

function agregarMateriaPersonalTemp() {
  const c = document.getElementById("perSelCursoMat")?.value || "";
  const m = document.getElementById("perSelMateriaDoc")?.value || "";
  if (!c || !m) return;
  if (!materiasPersonalEditTemp.some(x => x.curso === c && x.materia === m)) {
    materiasPersonalEditTemp.push({ curso: c, materia: m });
    renderChipsMateriasPersonalTemp();
  }
}

function quitarMateriaPersonalTemp(idx) {
  materiasPersonalEditTemp.splice(idx, 1);
  renderChipsMateriasPersonalTemp();
}

function renderChipsMateriasPersonalTemp() {
  const cont = document.getElementById("perChipsMateriasDoc");
  if (!cont) return;
  if (materiasPersonalEditTemp.length === 0) {
    cont.innerHTML = `<span style="font-size:11.5px; color:#92400e;">Sin materias agregadas (si dejás vacío, se detectan automáticamente desde el Parte Diario).</span>`;
    return;
  }
  cont.innerHTML = materiasPersonalEditTemp.map((item, idx) => `
    <span class="doc-mat-chip">
      ${escHtml(item.curso.replace(/_/g, " "))} — ${escHtml(item.materia)}
      <button type="button" onclick="quitarMateriaPersonalTemp(${idx})">✖</button>
    </span>
  `).join("");
}

function limpiarFormPersonalEscuela() {
  personalEnEdicionId = "";
  materiasPersonalEditTemp = [];
  const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setV("perFormApellido", "");
  setV("perFormNombre", "");
  setV("perFormDni", "");
  setV("perFormEmail", "");
  setV("perFormRol", "DOCENTE");
  setV("perFormRol2", "");
  document.querySelectorAll(".chk-per-curso").forEach(cb => { cb.checked = false; });
  const lbl = document.getElementById("lblTituloFormPersonal");
  if (lbl) lbl.textContent = "➕ Cargar o Editar Personal de la Escuela";
  actualizarCamposAsignacionPersonal();
  renderChipsMateriasPersonalTemp();
}

function editarPersonalEnForm(id) {
  const p = nominaPersonalCache.find(x => x.id === id);
  if (!p) return;
  personalEnEdicionId = p.id;
  materiasPersonalEditTemp = Array.isArray(p.materias_asignadas) ? [...p.materias_asignadas] : [];

  const setV = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v || ""; };
  setV("perFormApellido", p.apellido);
  setV("perFormNombre", p.nombre);
  setV("perFormDni", p.dni);
  setV("perFormEmail", p.email_abc);
  setV("perFormRol", p.rol);
  setV("perFormRol2", p.rol_secundario || "");

  const cursosSet = new Set((p.cursos_asignados || []).map(c => c.toLowerCase()));
  document.querySelectorAll(".chk-per-curso").forEach(cb => {
    cb.checked = cursosSet.has(cb.value.toLowerCase());
  });

  const lbl = document.getElementById("lblTituloFormPersonal");
  if (lbl) lbl.textContent = `✏️ Editando a: ${p.apellido}, ${p.nombre}`;
  actualizarCamposAsignacionPersonal();
  renderChipsMateriasPersonalTemp();
  document.getElementById("boxFormPersonalEscuela")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function guardarPersonalNominaUI() {
  const apellido = (document.getElementById("perFormApellido")?.value || "").trim().toUpperCase();
  const nombreFull = (document.getElementById("perFormNombre")?.value || "").trim().toUpperCase();
  const nombre = nombreFull.split(/\s+/)[0] || "";
  const dni = (document.getElementById("perFormDni")?.value || "").replace(/\D+/g, "").trim();
  const email_abc = (document.getElementById("perFormEmail")?.value || "").trim().toLowerCase();
  const rol = document.getElementById("perFormRol")?.value || "DOCENTE";
  let rol_secundario = document.getElementById("perFormRol2")?.value || "";
  if (rol_secundario === rol) rol_secundario = "";

  if (!apellido || !nombre) {
    return mostrarToast("⚠️ Completá Apellido y Primer Nombre.");
  }

  const rs = [rol, rol_secundario].filter(Boolean);
  const tieneTotal = rs.some(r => ["ADMIN", "DIRECTIVO", "SECRETARIA", "JEFE_PR", "EOE"].includes(r));
  const cursos_asignados = tieneTotal
    ? ["TODOS"]
    : Array.from(document.querySelectorAll(".chk-per-curso:checked")).map(cb => cb.value);

  const btn = document.getElementById("btnGuardarPersonalEscuela");
  try {
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Guardando..."; }
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "guardarPersonalNomina",
        datosPersonal: {
          id: personalEnEdicionId || null,
          apellido, nombre, dni, email_abc, rol, rol_secundario,
          cursos_asignados,
          materias_asignadas: rs.includes("DOCENTE") ? materiasPersonalEditTemp : []
        }
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    personalEnEdicionId = "";
    materiasPersonalEditTemp = [];
    mostrarToast(`✅ ${apellido}, ${nombre} guardado y sincronizado`);
    await renderVistaPersonal();
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4500);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "💾 Guardar en Nómina de Personal"; }
  }
}

async function eliminarPersonalNominaUI(id, etiqueta) {
  if (!confirm(`¿Seguro que querés eliminar a "${etiqueta}" de la nómina de personal?`)) return;
  try {
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: "eliminarPersonalNomina", idPersonal: id })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);
    mostrarToast("🗑️ Eliminado de la nómina");
    await renderVistaPersonal();
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}


// ============================================================================
// 3. BUSCADOR GLOBAL DE ESTUDIANTES (TODA LA ESCUELA — PARA TODO EL PERSONAL)
// ============================================================================

let timerBusquedaEstudiantes = null;

function abrirModalBuscadorEstudiantes() {
  if (typeof esRolFamiliaActual === "function" && esRolFamiliaActual()) return;
  const modal = document.getElementById("modalBuscadorEstudiantes");
  if (!modal) return;
  const inp = document.getElementById("inpBuscadorGlobalAlu");
  if (inp) {
    inp.value = "";
    setTimeout(() => inp.focus(), 60);
  }
  modal.classList.add("open");
  ejecutarBusquedaGlobalEstudiantes("");
}

function cerrarModalBuscadorEstudiantes() {
  const modal = document.getElementById("modalBuscadorEstudiantes");
  if (modal) modal.classList.remove("open");
}

function alEscribirBuscadorGlobalAlu(val) {
  clearTimeout(timerBusquedaEstudiantes);
  timerBusquedaEstudiantes = setTimeout(() => {
    ejecutarBusquedaGlobalEstudiantes(val);
  }, 220);
}

async function ejecutarBusquedaGlobalEstudiantes(queryStr) {
  const cont = document.getElementById("contenedorResultadosBuscadorAlu");
  if (!cont) return;
  cont.innerHTML = `<p style="padding:12px; color:#64748b; font-size:12.5px;">⏳ Buscando en todos los cursos...</p>`;

  try {
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "buscarEstudiantesGlobal",
        query: String(queryStr || "").trim()
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    const lista = json.resultados || [];
    if (lista.length === 0) {
      cont.innerHTML = `<p style="padding:14px; color:#64748b; text-align:center;">No se encontraron estudiantes con "${escHtml(queryStr)}".</p>`;
      return;
    }

    let html = `<div class="table-wrap"><table class="app-table"><thead><tr>
      <th>Estudiante</th><th>DNI</th><th>Curso</th><th>Grupo</th><th>Adulto Resp. / Contacto</th><th>Acción</th>
    </tr></thead><tbody>`;

    lista.forEach(e => {
      const tel1Html = e.telefonoFamilia
        ? `<div class="busq-tel-line"><span>${escHtml(e.telefonoFamilia)}</span> ${typeof construirMiniAccionesTelefonoHTML === "function" ? construirMiniAccionesTelefonoHTML(e.telefonoFamilia, "Tutor 1") : ""}</div>`
        : "";
      const tel2Html = e.telefonoFamilia2
        ? `<div class="busq-tel-line"><span>${escHtml(e.telefonoFamilia2)}</span> ${typeof construirMiniAccionesTelefonoHTML === "function" ? construirMiniAccionesTelefonoHTML(e.telefonoFamilia2, "Tutor 2") : ""}</div>`
        : "";
      const contacto = [e.adultoResponsable ? escHtml(e.adultoResponsable) : "", tel1Html, tel2Html, e.emailFamilia ? `📧 ${escHtml(e.emailFamilia)}` : ""].filter(Boolean).join("<br>") || "<span style='color:#94a3b8;'>Sin cargar</span>";
      const cursoEsc = escHtml(e.curso).replace(/'/g, "\\'");
      const nomEsc = escHtml(e.nombre).replace(/'/g, "\\'");
      html += `
        <tr>
          <td class="td-left"><strong>${escHtml(e.nombre)}</strong>${(typeof formatearBadgeMovimientoEstudiante === "function" && formatearBadgeMovimientoEstudiante(e)) ? `<div style="margin-top:3px;">${formatearBadgeMovimientoEstudiante(e)}</div>` : ""}</td>
          <td>${escHtml(e.dni || "-")}</td>
          <td><span class="badge badge-grp">${escHtml(e.curso.replace(/_/g, " "))}</span></td>
          <td>${escHtml(e.grupo || "-")}</td>
          <td class="td-left" style="font-size:11px;">${contacto}</td>
          <td>
            <button type="button" class="btn-main btn-print-blue" style="padding:5px 10px; font-size:11.5px;" onclick="abrirEstudianteDesdeBuscadorGlobal('${cursoEsc}', '${nomEsc}')">
              👤 Ver Legajo
            </button>
          </td>
        </tr>
      `;
    });
    html += `</tbody></table></div>`;
    cont.innerHTML = html;
  } catch (err) {
    cont.innerHTML = `<p style="padding:12px; color:#b91c1c;">⚠️ Error: ${escHtml(err.message)}</p>`;
  }
}

async function abrirEstudianteDesdeBuscadorGlobal(nombreCurso, nombreAlumno) {
  cerrarModalBuscadorEstudiantes();
  mostrarToast(`⏳ Abriendo legajo de ${nombreAlumno}...`);
  if (nombreCurso && nombreCurso !== estado.cursoActual) {
    localStorage.setItem("eest2_ultimo_curso", nombreCurso);
    await cargarDatosDesdeSheet(nombreCurso, false);
  }
  const claveBusc = typeof normalizarClaveNombreAlumno === "function"
    ? normalizarClaveNombreAlumno(nombreAlumno)
    : String(nombreAlumno || "").trim().toUpperCase();

  const estHit = (estado.estudiantes || []).find(e => {
    const c = typeof normalizarClaveNombreAlumno === "function" ? normalizarClaveNombreAlumno(e.nombre) : String(e.nombre || "").trim().toUpperCase();
    return c === claveBusc;
  });

  if (estHit) {
    const selAlu = document.getElementById("alumnoSelect");
    if (selAlu) selAlu.value = estHit.filaHoja;
  }
  mostrarVista("alumno");
  if (typeof renderVistaAlumno === "function") renderVistaAlumno();
}
