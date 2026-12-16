import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { requireAuth, requireRol } from '../middleware/auth';
import { asegurarPlantillasEstandar } from '../services/plantillasRecetaService';

const router = Router();

// Módulo exclusivo del Médico Auditor (Dr. Adrián) y Administración (Daniel / TI)
router.use(requireAuth, requireRol('admin', 'medico_auditor'));

const MOTIVO_LABEL: Record<string, string> = {
  contraindicacion: 'Contraindicación',
  criterio_medico: 'Criterio médico',
  otro: 'Otro motivo clínico',
};

const filtroQuerySchema = z.object({
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sedeId: z.string().uuid().optional(),
  medicoId: z.string().uuid().optional(),
  cie10: z.string().trim().max(16).optional(),
  motivoCategoria: z.enum(['contraindicacion', 'criterio_medico', 'otro']).optional(),
});

function rangoFechasLima(desde?: string, hasta?: string): { gte?: Date; lte?: Date } | undefined {
  if (!desde && !hasta) return undefined;
  const r: { gte?: Date; lte?: Date } = {};
  // Lima es UTC-5: inicio del día local = 05:00Z, fin del día local = +1 día 04:59:59.999Z
  if (desde) r.gte = new Date(`${desde}T05:00:00.000Z`);
  if (hasta) {
    const fin = new Date(`${hasta}T05:00:00.000Z`);
    r.lte = new Date(fin.getTime() + 86_400_000 - 1);
  }
  return r;
}

function csvCelda(v: unknown): string {
  const s = String(v ?? '').replace(/\r?\n/g, ' ');
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// ─── GET /auditoria-recetas/resumen ───────────────────────────────────────────
// Ranking de médicos por cuartiles estadísticos (Q1–Q4), % cumplimiento por médico,
// por sede y por diagnóstico, y top de ítems predeterminados más quitados.
router.get('/resumen', async (req, res) => {
  await asegurarPlantillasEstandar();
  const q = filtroQuerySchema.parse(req.query);
  const fechaFiltro = rangoFechasLima(q.desde, q.hasta);
  const cie10Norm = q.cie10 ? q.cie10.trim().toUpperCase() : undefined;

  const whereQuitados = {
    ...(fechaFiltro ? { creadoEn: fechaFiltro } : {}),
    ...(q.sedeId ? { sedeId: q.sedeId } : {}),
    ...(q.medicoId ? { medicoProfesionalId: q.medicoId } : {}),
    ...(cie10Norm ? { diagnosticoCie10Codigo: cie10Norm } : {}),
    ...(q.motivoCategoria ? { motivoCategoria: q.motivoCategoria } : {}),
    receta: { estado: 'emitida' as const },
  };

  const whereRecetas = {
    tipoDocumento: 'RECETA_MEDICA' as const,
    estado: 'emitida' as const,
    predeterminadosTotal: { not: null },
    ...(fechaFiltro ? { fechaEmision: fechaFiltro } : {}),
    ...(q.sedeId ? { sedeId: q.sedeId } : {}),
    ...(q.medicoId ? { emisorProfesionalId: q.medicoId } : {}),
    ...(cie10Norm ? { items: { some: { diagnosticoCie10Codigo: cie10Norm } } } : {}),
  };

  const [quitados, recetas, sedes, cie10Lista] = await Promise.all([
    prisma.recetaItemQuitado.findMany({
      where: whereQuitados,
      select: {
        id: true,
        recetaId: true,
        sedeId: true,
        medicoProfesionalId: true,
        medicoNombre: true,
        diagnosticoCie10Codigo: true,
        itemNombre: true,
        tipoEvento: true,
        motivoCategoria: true,
      },
    }),
    prisma.receta.findMany({
      where: whereRecetas,
      select: {
        id: true,
        sedeId: true,
        emisorProfesionalId: true,
        emisorNombre: true,
        predeterminadosTotal: true,
        predeterminadosQuitados: true,
        items: { select: { diagnosticoCie10Codigo: true } },
      },
    }),
    prisma.sede.findMany({ select: { id: true, nombre: true, color: true } }),
    prisma.cie10.findMany({ where: { activo: true }, select: { codigo: true, descripcion: true } }),
  ]);

  const sedeMap = new Map(sedes.map((s) => [s.id, s]));
  const cie10Map = new Map(cie10Lista.map((c) => [c.codigo, c.descripcion]));

  // 1) Acumulación por médico
  interface AccMedico {
    medicoId: string;
    medicoNombre: string;
    recetasEmitidas: number;
    predeterminadosTotal: number;
    itemsQuitados: number;
    sinTratamientoOral: number;
    porCategoria: { contraindicacion: number; criterio_medico: number; otro: number };
    sedes: Set<string>;
  }
  const medMap = new Map<string, AccMedico>();
  const getMed = (id: string, nombre: string): AccMedico => {
    let acc = medMap.get(id);
    if (!acc) {
      acc = {
        medicoId: id,
        medicoNombre: nombre,
        recetasEmitidas: 0,
        predeterminadosTotal: 0,
        itemsQuitados: 0,
        sinTratamientoOral: 0,
        porCategoria: { contraindicacion: 0, criterio_medico: 0, otro: 0 },
        sedes: new Set<string>(),
      };
      medMap.set(id, acc);
    }
    return acc;
  };

  for (const r of recetas) {
    const m = getMed(r.emisorProfesionalId, r.emisorNombre);
    m.recetasEmitidas += 1;
    m.predeterminadosTotal += r.predeterminadosTotal ?? 0;
    const s = sedeMap.get(r.sedeId);
    if (s) m.sedes.add(s.nombre);
  }

  for (const it of quitados) {
    const m = getMed(it.medicoProfesionalId, it.medicoNombre);
    if (it.tipoEvento === 'SIN_TRATAMIENTO_ORAL') {
      m.sinTratamientoOral += 1;
    } else {
      m.itemsQuitados += 1;
    }
    if (it.motivoCategoria === 'contraindicacion') m.porCategoria.contraindicacion += 1;
    else if (it.motivoCategoria === 'criterio_medico') m.porCategoria.criterio_medico += 1;
    else m.porCategoria.otro += 1;
    const s = sedeMap.get(it.sedeId);
    if (s) m.sedes.add(s.nombre);
  }

  // Ordenar de más quites (y mayor tasa de quites) a menos quites
  const medOrdenados = [...medMap.values()]
    .map((m) => {
      const totalEventos = m.itemsQuitados + m.sinTratamientoOral;
      const base = Math.max(m.predeterminadosTotal, m.itemsQuitados);
      const tasaQuitesPct = base > 0 ? Math.round((m.itemsQuitados / base) * 1000) / 10 : 0;
      const cumplimientoPct = base > 0 ? Math.max(0, Math.round(((base - m.itemsQuitados) / base) * 1000) / 10) : 100;
      return {
        medicoId: m.medicoId,
        medicoNombre: m.medicoNombre,
        sedes: [...m.sedes],
        recetasEmitidas: m.recetasEmitidas,
        predeterminadosTotal: m.predeterminadosTotal,
        itemsQuitados: m.itemsQuitados,
        sinTratamientoOral: m.sinTratamientoOral,
        totalEventos,
        tasaQuitesPct,
        cumplimientoPct,
        porCategoria: m.porCategoria,
      };
    })
    .sort((a, b) =>
      b.totalEventos - a.totalEventos
      || b.tasaQuitesPct - a.tasaQuitesPct
      || a.medicoNombre.localeCompare(b.medicoNombre),
    );

  // Asignar Cuartiles estadísticos (Q1 = 25% que más quita ... Q4 = 25% que menos quita / 0 quites)
  const conQuites = medOrdenados.filter((m) => m.totalEventos > 0);
  const cuartilPorMedico = new Map<string, 'Q1' | 'Q2' | 'Q3' | 'Q4'>();
  const nConQuites = conQuites.length;
  conQuites.forEach((m, idx) => {
    const b = Math.min(3, Math.floor((idx * 4) / Math.max(1, nConQuites)));
    cuartilPorMedico.set(m.medicoId, (['Q1', 'Q2', 'Q3', 'Q4'] as const)[b]);
  });

  const rankingMedicos = medOrdenados.map((m, idx) => ({
    ...m,
    posicion: idx + 1,
    cuartil: m.totalEventos === 0 ? ('Q4' as const) : (cuartilPorMedico.get(m.medicoId) ?? ('Q4' as const)),
  }));

  const resumenCuartiles = (['Q1', 'Q2', 'Q3', 'Q4'] as const).map((cuartil) => {
    const grupo = rankingMedicos.filter((m) => m.cuartil === cuartil);
    const totalQuites = grupo.reduce((s, m) => s + m.totalEventos, 0);
    const promCumplimiento = grupo.length > 0
      ? Math.round((grupo.reduce((s, m) => s + m.cumplimientoPct, 0) / grupo.length) * 10) / 10
      : 100;
    return {
      cuartil,
      medicos: grupo.length,
      totalQuites,
      cumplimientoPromedioPct: promCumplimiento,
    };
  });

  // 2) Cumplimiento por Sede
  const sedeAcc = new Map<string, { sedeId: string; sedeNombre: string; color: string; recetas: number; predeterminadosTotal: number; itemsQuitados: number }>();
  const getSedeAcc = (sedeId: string) => {
    let a = sedeAcc.get(sedeId);
    if (!a) {
      const s = sedeMap.get(sedeId);
      a = { sedeId, sedeNombre: s?.nombre ?? 'Sin sede', color: s?.color ?? '#2563eb', recetas: 0, predeterminadosTotal: 0, itemsQuitados: 0 };
      sedeAcc.set(sedeId, a);
    }
    return a;
  };
  for (const r of recetas) {
    const a = getSedeAcc(r.sedeId);
    a.recetas += 1;
    a.predeterminadosTotal += r.predeterminadosTotal ?? 0;
  }
  for (const it of quitados) {
    if (it.tipoEvento === 'SIN_TRATAMIENTO_ORAL') continue;
    getSedeAcc(it.sedeId).itemsQuitados += 1;
  }
  const porSede = [...sedeAcc.values()]
    .map((a) => {
      const base = Math.max(a.predeterminadosTotal, a.itemsQuitados);
      const cumplimientoPct = base > 0 ? Math.max(0, Math.round(((base - a.itemsQuitados) / base) * 1000) / 10) : 100;
      return { ...a, cumplimientoPct };
    })
    .sort((a, b) => b.itemsQuitados - a.itemsQuitados || a.cumplimientoPct - b.cumplimientoPct);

  // 3) Cumplimiento por Diagnóstico (CIE-10)
  const dxAcc = new Map<string, { cie10Codigo: string; descripcion: string; recetas: Set<string>; itemsQuitados: number; itemsConteo: Map<string, number> }>();
  const getDxAcc = (codigo: string) => {
    let a = dxAcc.get(codigo);
    if (!a) {
      a = { cie10Codigo: codigo, descripcion: cie10Map.get(codigo) ?? codigo, recetas: new Set(), itemsQuitados: 0, itemsConteo: new Map() };
      dxAcc.set(codigo, a);
    }
    return a;
  };
  for (const r of recetas) {
    const cods = new Set(r.items.map((i) => i.diagnosticoCie10Codigo).filter((c): c is string => !!c));
    for (const c of cods) getDxAcc(c).recetas.add(r.id);
  }
  for (const it of quitados) {
    const a = getDxAcc(it.diagnosticoCie10Codigo);
    a.recetas.add(it.recetaId);
    a.itemsQuitados += 1;
    a.itemsConteo.set(it.itemNombre, (a.itemsConteo.get(it.itemNombre) ?? 0) + 1);
  }
  const porDiagnostico = [...dxAcc.values()]
    .map((a) => {
      let topItem: string | null = null;
      let topN = 0;
      for (const [nombre, n] of a.itemsConteo) {
        if (n > topN) { topN = n; topItem = nombre; }
      }
      return {
        cie10Codigo: a.cie10Codigo,
        descripcion: a.descripcion,
        recetas: a.recetas.size,
        itemsQuitados: a.itemsQuitados,
        topItemQuitado: topItem,
        topItemVeces: topN,
      };
    })
    .sort((a, b) => b.itemsQuitados - a.itemsQuitados || b.recetas - a.recetas);

  // 4) Top ítems más quitados
  const itemConteo = new Map<string, { itemNombre: string; cie10Codigo: string; veces: number; contraindicacion: number; criterio_medico: number; otro: number }>();
  for (const it of quitados) {
    const k = `${it.diagnosticoCie10Codigo}::${it.itemNombre}`;
    let a = itemConteo.get(k);
    if (!a) {
      a = { itemNombre: it.itemNombre, cie10Codigo: it.diagnosticoCie10Codigo, veces: 0, contraindicacion: 0, criterio_medico: 0, otro: 0 };
      itemConteo.set(k, a);
    }
    a.veces += 1;
    if (it.motivoCategoria === 'contraindicacion') a.contraindicacion += 1;
    else if (it.motivoCategoria === 'criterio_medico') a.criterio_medico += 1;
    else a.otro += 1;
  }
  const topItemsQuitados = [...itemConteo.values()].sort((a, b) => b.veces - a.veces).slice(0, 15);

  // KPIs globales
  const totalPredeterminados = recetas.reduce((s, r) => s + (r.predeterminadosTotal ?? 0), 0);
  const totalQuitadosReal = quitados.filter((i) => i.tipoEvento !== 'SIN_TRATAMIENTO_ORAL').length;
  const totalSinOral = quitados.filter((i) => i.tipoEvento === 'SIN_TRATAMIENTO_ORAL').length;
  const baseGlobal = Math.max(totalPredeterminados, totalQuitadosReal);
  const cumplimientoGlobalPct = baseGlobal > 0
    ? Math.max(0, Math.round(((baseGlobal - totalQuitadosReal) / baseGlobal) * 1000) / 10)
    : 100;

  res.json({
    kpis: {
      recetasAuditadas: recetas.length,
      predeterminadosEvaluados: totalPredeterminados,
      itemsQuitados: totalQuitadosReal,
      sinTratamientoOral: totalSinOral,
      totalEventos: quitados.length,
      cumplimientoGlobalPct,
      medicosEvaluados: rankingMedicos.length,
    },
    cuartiles: resumenCuartiles,
    rankingMedicos,
    porSede,
    porDiagnostico,
    topItemsQuitados,
  });
});

// ─── GET /auditoria-recetas/quitados ──────────────────────────────────────────
// Listado detallado y paginado de cada ítem predeterminado quitado con motivo clínico.
router.get('/quitados', async (req, res) => {
  const q = filtroQuerySchema.extend({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(10).max(100).default(30),
  }).parse(req.query);
  const fechaFiltro = rangoFechasLima(q.desde, q.hasta);
  const cie10Norm = q.cie10 ? q.cie10.trim().toUpperCase() : undefined;

  const where = {
    ...(fechaFiltro ? { creadoEn: fechaFiltro } : {}),
    ...(q.sedeId ? { sedeId: q.sedeId } : {}),
    ...(q.medicoId ? { medicoProfesionalId: q.medicoId } : {}),
    ...(cie10Norm ? { diagnosticoCie10Codigo: cie10Norm } : {}),
    ...(q.motivoCategoria ? { motivoCategoria: q.motivoCategoria } : {}),
    receta: { estado: 'emitida' as const },
  };

  const [total, filas, sedes, cie10Lista] = await Promise.all([
    prisma.recetaItemQuitado.count({ where }),
    prisma.recetaItemQuitado.findMany({
      where,
      orderBy: { creadoEn: 'desc' },
      skip: (q.page - 1) * q.limit,
      take: q.limit,
      include: {
        receta: {
          select: {
            id: true,
            numero: true,
            fechaEmision: true,
            paciente: { select: { nombres: true, apellidoPaterno: true, apellidoMaterno: true } },
          },
        },
      },
    }),
    prisma.sede.findMany({ select: { id: true, nombre: true } }),
    prisma.cie10.findMany({ select: { codigo: true, descripcion: true } }),
  ]);

  const sedeMap = new Map(sedes.map((s) => [s.id, s.nombre]));
  const cie10Map = new Map(cie10Lista.map((c) => [c.codigo, c.descripcion]));

  res.json({
    total,
    page: q.page,
    limit: q.limit,
    items: filas.map((f) => ({
      id: f.id,
      creadoEn: f.creadoEn,
      recetaId: f.recetaId,
      recetaNumero: f.receta.numero,
      pacienteId: f.pacienteId,
      pacienteNombre: `${f.receta.paciente.apellidoPaterno} ${f.receta.paciente.apellidoMaterno}, ${f.receta.paciente.nombres}`.trim(),
      historiaClinicaNumero: f.historiaClinicaNumero,
      sedeId: f.sedeId,
      sedeNombre: sedeMap.get(f.sedeId) ?? '—',
      medicoId: f.medicoProfesionalId,
      medicoNombre: f.medicoNombre,
      diagnosticoCie10Codigo: f.diagnosticoCie10Codigo,
      diagnosticoDescripcion: cie10Map.get(f.diagnosticoCie10Codigo) ?? f.diagnosticoCie10Codigo,
      itemNombre: f.itemNombre,
      plantillaVersion: f.plantillaVersion,
      tipoEvento: f.tipoEvento,
      motivoCategoria: f.motivoCategoria,
      motivoCategoriaLabel: MOTIVO_LABEL[f.motivoCategoria] ?? f.motivoCategoria,
      motivoTexto: f.motivoTexto,
    })),
  });
});

// ─── GET /auditoria-recetas/exportar-csv ──────────────────────────────────────
router.get('/exportar-csv', async (req, res) => {
  const q = filtroQuerySchema.parse(req.query);
  const fechaFiltro = rangoFechasLima(q.desde, q.hasta);
  const cie10Norm = q.cie10 ? q.cie10.trim().toUpperCase() : undefined;

  const [filas, sedes, cie10Lista] = await Promise.all([
    prisma.recetaItemQuitado.findMany({
      where: {
        ...(fechaFiltro ? { creadoEn: fechaFiltro } : {}),
        ...(q.sedeId ? { sedeId: q.sedeId } : {}),
        ...(q.medicoId ? { medicoProfesionalId: q.medicoId } : {}),
        ...(cie10Norm ? { diagnosticoCie10Codigo: cie10Norm } : {}),
        ...(q.motivoCategoria ? { motivoCategoria: q.motivoCategoria } : {}),
        receta: { estado: 'emitida' },
      },
      orderBy: { creadoEn: 'desc' },
      take: 5000,
      include: {
        receta: {
          select: {
            numero: true,
            paciente: { select: { nombres: true, apellidoPaterno: true, apellidoMaterno: true } },
          },
        },
      },
    }),
    prisma.sede.findMany({ select: { id: true, nombre: true } }),
    prisma.cie10.findMany({ select: { codigo: true, descripcion: true } }),
  ]);

  const sedeMap = new Map(sedes.map((s) => [s.id, s.nombre]));
  const cie10Map = new Map(cie10Lista.map((c) => [c.codigo, c.descripcion]));

  const encabezados = [
    'Fecha y hora (Lima)',
    'Receta N°',
    'Médico',
    'Sede',
    'HC N°',
    'Paciente',
    'Código CIE-10',
    'Diagnóstico',
    'Ítem',
    'Tipo evento',
    'Subcategoría clínica',
    'Motivo clínico',
    'Versión plantilla',
  ];

  const lineas = [encabezados.map(csvCelda).join(',')];
  for (const f of filas) {
    const fechaLima = new Date(f.creadoEn.getTime() - 5 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');
    const pac = `${f.receta.paciente.apellidoPaterno} ${f.receta.paciente.apellidoMaterno}, ${f.receta.paciente.nombres}`.trim();
    lineas.push([
      fechaLima,
      String(f.receta.numero).padStart(6, '0'),
      f.medicoNombre,
      sedeMap.get(f.sedeId) ?? '',
      f.historiaClinicaNumero,
      pac,
      f.diagnosticoCie10Codigo,
      cie10Map.get(f.diagnosticoCie10Codigo) ?? f.diagnosticoCie10Codigo,
      f.itemNombre,
      f.tipoEvento === 'SIN_TRATAMIENTO_ORAL' ? 'Sin tratamiento oral' : 'Ítem predeterminado quitado',
      MOTIVO_LABEL[f.motivoCategoria] ?? f.motivoCategoria,
      f.motivoTexto,
      f.plantillaVersion ? `v${f.plantillaVersion}` : '',
    ].map(csvCelda).join(','));
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="auditoria-recetas-quitados.csv"');
  res.send(`\uFEFF${lineas.join('\r\n')}`);
});

// ─── GET /auditoria-recetas/plantillas ────────────────────────────────────────
// Lista todas las plantillas estándar por diagnóstico con versión vigente, conteo por regla y PEND-n abiertos.
router.get('/plantillas', async (_req, res) => {
  await asegurarPlantillasEstandar();
  const [cie10s, versiones] = await Promise.all([
    prisma.cie10.findMany({
      where: {
        activo: true,
        OR: [{ frecuente: true }, { tratamientos: { some: { activo: true } } }],
      },
      orderBy: [{ codigo: 'asc' }],
      select: {
        codigo: true,
        descripcion: true,
        categoria: true,
        tratamientos: {
          where: { activo: true },
          select: {
            id: true,
            regla: true,
            grupoSeleccion: true,
            pendienteCodigo: true,
            pendienteNota: true,
          },
        },
      },
    }),
    prisma.plantillaDiagnosticoVersion.findMany({
      orderBy: [{ cie10Codigo: 'asc' }, { version: 'desc' }],
      select: { cie10Codigo: true, version: true, resumenCambio: true, creadoEtiqueta: true, creadoEn: true },
    }),
  ]);

  const ultVersion = new Map<string, (typeof versiones)[number]>();
  for (const v of versiones) {
    if (!ultVersion.has(v.cie10Codigo)) ultVersion.set(v.cie10Codigo, v);
  }

  res.json(
    cie10s.map((c) => {
      const v = ultVersion.get(c.codigo);
      const pendientes = [...new Set(c.tratamientos.map((t) => t.pendienteCodigo).filter((p): p is string => !!p))];
      const grupos = new Set(c.tratamientos.filter((t) => t.regla === 'ELEGIR_UNO' && t.grupoSeleccion).map((t) => t.grupoSeleccion!));
      return {
        codigo: c.codigo,
        descripcion: c.descripcion,
        categoria: c.categoria,
        totalItems: c.tratamientos.length,
        predeterminados: c.tratamientos.filter((t) => t.regla === 'PREDETERMINADO').length,
        elegirUnoGrupos: grupos.size,
        condicionales: c.tratamientos.filter((t) => t.regla === 'CONDICIONAL' || t.regla === 'OPCIONAL_ELEGIR_UNO').length,
        pendientes,
        versionActual: v?.version ?? 0,
        ultimaActualizacion: v?.creadoEn ?? null,
        ultimoAutor: v?.creadoEtiqueta ?? null,
        ultimoResumen: v?.resumenCambio ?? null,
      };
    }),
  );
});

// ─── GET /auditoria-recetas/plantillas/:codigo/versiones ──────────────────────
router.get('/plantillas/:codigo/versiones', async (req, res) => {
  const codigo = String(req.params.codigo).trim().toUpperCase();
  const versiones = await prisma.plantillaDiagnosticoVersion.findMany({
    where: { cie10Codigo: codigo },
    orderBy: { version: 'desc' },
    take: 50,
  });
  res.json(versiones);
});

export default router;
