import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../stores/authStore';

interface ArchivoLog {
  nombre: string;
  fecha: string | null;
  tamanoBytes: number;
  modificadoEn: string;
  tipo: 'agenda' | 'respaldos';
}

interface RespuestaListaLogs {
  directorioExiste: boolean;
  retencionDias: number;
  maxMb: number;
  totalBytes: number;
  archivos: ArchivoLog[];
}

interface RespuestaPreviewLog {
  nombre: string;
  filtro: 'errores' | 'lentos' | 'todos';
  totalLineasArchivo: number;
  totalCoincidencias: number;
  truncado: boolean;
  resumen: {
    errores: number;
    errores5xx: number;
    noManejados: number;
    reinicios: number;
    lentos: number;
  };
  lineas: string[];
}

function formatoTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatoFechaCorta(fecha: string | null): string {
  if (!fecha) return 'Registro de respaldos';
  const [y, m, d] = fecha.split('-');
  if (!y || !m || !d) return fecha;
  return `${d}/${m}/${y}`;
}

function claseLineaLog(linea: string): string {
  if (/Error no manejado|El API se detuvo|FATAL|HTTP\/[\d.]+" 5\d{2} /i.test(linea)) {
    return 'text-rose-300 bg-rose-950/50 border-l-2 border-rose-500 pl-2';
  }
  if (/ERROR|Error:|Exception|PrismaClient/i.test(linea)) {
    return 'text-orange-300 bg-orange-950/30 border-l-2 border-orange-400 pl-2';
  }
  if (/\[LENTO\]/.test(linea)) {
    return 'text-amber-200 bg-amber-950/30 border-l-2 border-amber-400 pl-2';
  }
  return 'text-slate-200 pl-2.5';
}

export function LogsServidorPage() {
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.token);
  const esAdmin = useAuthStore((s) => s.usuario?.rol === 'admin');

  const [cargandoLista, setCargandoLista] = useState(true);
  const [lista, setLista] = useState<RespuestaListaLogs | null>(null);
  const [seleccionado, setSeleccionado] = useState<string | null>(null);

  const [filtro, setFiltro] = useState<'errores' | 'lentos' | 'todos'>('errores');
  const [busqueda, setBusqueda] = useState('');
  const [busquedaAplicada, setBusquedaAplicada] = useState('');
  const [cargandoPreview, setCargandoPreview] = useState(false);
  const [preview, setPreview] = useState<RespuestaPreviewLog | null>(null);

  const [descargando, setDescargando] = useState<string | null>(null);
  const [limpiando, setLimpiando] = useState(false);

  const cargarLista = async (mantenerSeleccion = true) => {
    setCargandoLista(true);
    try {
      const res = await fetch('/api/v1/herramientas/logs-servidor', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || 'No se pudo listar los logs del servidor');
      }
      const data: RespuestaListaLogs = await res.json();
      setLista(data);
      if (data.archivos.length === 0) {
        setSeleccionado(null);
        setPreview(null);
      } else if (!mantenerSeleccion || !seleccionado || !data.archivos.some((a) => a.nombre === seleccionado)) {
        setSeleccionado(data.archivos[0].nombre);
      }
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Error al cargar la lista de logs');
    } finally {
      setCargandoLista(false);
    }
  };

  const cargarPreview = async (nombre: string, f: 'errores' | 'lentos' | 'todos', q: string) => {
    setCargandoPreview(true);
    try {
      const params = new URLSearchParams({ filtro: f, lineas: '400' });
      if (q) params.set('q', q);
      const res = await fetch(`/api/v1/herramientas/logs-servidor/${encodeURIComponent(nombre)}/preview?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || 'No se pudo leer el archivo de log');
      }
      const data: RespuestaPreviewLog = await res.json();
      setPreview(data);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Error al previsualizar el log');
      setPreview(null);
    } finally {
      setCargandoPreview(false);
    }
  };

  useEffect(() => {
    if (!esAdmin) return;
    void cargarLista(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esAdmin]);

  useEffect(() => {
    if (!esAdmin || !seleccionado) return;
    void cargarPreview(seleccionado, filtro, busquedaAplicada);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esAdmin, seleccionado, filtro, busquedaAplicada]);

  const descargarArchivo = async (nombre: string, soloFallos: boolean) => {
    const clave = `${nombre}-${soloFallos ? 'fallos' : 'full'}`;
    setDescargando(clave);
    try {
      const qs = soloFallos ? '?soloFallos=1' : '';
      const res = await fetch(`/api/v1/herramientas/logs-servidor/${encodeURIComponent(nombre)}/descargar${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || 'No se pudo descargar el log');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = soloFallos ? `fallos-${nombre}` : nombre;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(soloFallos ? `Fallos de ${nombre} descargados` : `${nombre} descargado`);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Error al descargar');
    } finally {
      setDescargando(null);
    }
  };

  const limpiarAntiguos = async () => {
    setLimpiando(true);
    try {
      const res = await fetch('/api/v1/herramientas/logs-servidor/limpiar', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || 'No se pudo ejecutar la limpieza');
      }
      const data: { borrados: number; bytesLiberados: number; retencionDias: number } = await res.json();
      if (data.borrados > 0) {
        toast.success(`Se eliminaron ${data.borrados} archivo(s) antiguos (${formatoTamano(data.bytesLiberados)} liberados)`);
        await cargarLista(true);
      } else {
        toast.success(`Todo limpio: no hay logs con más de ${data.retencionDias} días`);
      }
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Error al limpiar logs');
    } finally {
      setLimpiando(false);
    }
  };

  const copiarVista = async () => {
    if (!preview || preview.lineas.length === 0) return;
    try {
      await navigator.clipboard.writeText(preview.lineas.join('\n'));
      toast.success(`${preview.lineas.length} líneas copiadas al portapapeles`);
    } catch {
      toast.error('No se pudo copiar al portapapeles');
    }
  };

  if (!esAdmin) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50 p-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md text-center shadow-sm">
          <div className="text-4xl mb-3">🔒</div>
          <h2 className="text-base font-bold text-slate-900 mb-1">Acceso restringido</h2>
          <p className="text-xs text-slate-500 mb-4">
            Solo los usuarios con rol <strong>Administrador</strong> pueden ver y descargar los logs técnicos del servidor.
          </p>
          <button
            onClick={() => navigate('/herramientas')}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
          >
            Volver a Herramientas
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 flex flex-col">
      {/* Encabezado */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/herramientas')}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-all"
            title="Volver a Herramientas"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="w-9 h-9 rounded-xl bg-slate-800 text-white flex items-center justify-center shadow-sm text-lg">
            🛠️
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">Logs del Servidor</h1>
            <p className="text-xs text-slate-500">
              Revisa fallos y descarga archivos diarios sin entrar al servidor · Retención automática:{' '}
              <strong>{lista?.retencionDias ?? 20} días</strong>
              {lista ? ` · Total actual: ${formatoTamano(lista.totalBytes)}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => void cargarLista(true)}
            disabled={cargandoLista}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors disabled:opacity-50"
          >
            {cargandoLista ? 'Actualizando…' : '🔄 Actualizar'}
          </button>
          <button
            onClick={() => void limpiarAntiguos()}
            disabled={limpiando}
            className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 text-xs font-semibold transition-colors disabled:opacity-50"
            title="Elimina archivos diarios con más de 20 días de antigüedad"
          >
            {limpiando ? 'Limpiando…' : `🧹 Limpiar > ${lista?.retencionDias ?? 20} días`}
          </button>
        </div>
      </div>

      {/* Cuerpo principal */}
      <div className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-0">
        {/* Columna izquierda: Lista de archivos */}
        <div className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col overflow-hidden max-h-[calc(100vh-170px)]">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Archivos disponibles ({lista?.archivos.length ?? 0})
            </h2>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {cargandoLista && !lista && (
              <div className="p-6 text-center text-xs text-slate-400">Cargando archivos…</div>
            )}

            {!cargandoLista && lista && lista.archivos.length === 0 && (
              <div className="p-6 text-center space-y-2">
                <div className="text-2xl">📂</div>
                <p className="text-xs font-semibold text-slate-700">No hay archivos de log todavía</p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {lista.directorioExiste
                    ? 'Aún no se han generado archivos agenda-AAAA-MM-DD.log en el servidor.'
                    : 'La carpeta de logs del servidor se crea automáticamente al correr con el instalable.'}
                </p>
              </div>
            )}

            {lista?.archivos.map((arch) => {
              const activo = arch.nombre === seleccionado;
              const descargandoEste = descargando === `${arch.nombre}-full`;
              return (
                <div
                  key={arch.nombre}
                  onClick={() => setSeleccionado(arch.nombre)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSeleccionado(arch.nombre);
                    }
                  }}
                  className={`px-3.5 py-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    activo ? 'bg-indigo-50/90 border-l-4 border-indigo-600' : 'hover:bg-slate-50 border-l-4 border-transparent'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm">{arch.tipo === 'respaldos' ? '💾' : '📄'}</span>
                      <span className={`text-xs font-bold truncate ${activo ? 'text-indigo-900' : 'text-slate-800'}`}>
                        {formatoFechaCorta(arch.fecha)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                      {arch.nombre} · {formatoTamano(arch.tamanoBytes)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void descargarArchivo(arch.nombre, false);
                    }}
                    disabled={descargandoEste}
                    title={`Descargar ${arch.nombre}`}
                    className="flex-shrink-0 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-600 hover:text-white text-slate-700 text-[11px] font-semibold transition-colors disabled:opacity-50"
                  >
                    {descargandoEste ? '…' : '⬇'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Columna derecha: Visor y acciones de descarga */}
        <div className="lg:col-span-8 xl:col-span-9 bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col overflow-hidden max-h-[calc(100vh-170px)]">
          {!seleccionado ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-400">
              <div className="text-4xl mb-2">📋</div>
              <p className="text-sm font-semibold text-slate-600">Selecciona un archivo de log</p>
              <p className="text-xs mt-1">Podrás filtrar solo los fallos reales o descargar el archivo completo.</p>
            </div>
          ) : (
            <>
              {/* Barra superior de acciones y resumen */}
              <div className="p-4 border-b border-slate-200 space-y-3 bg-slate-50/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 font-mono">{seleccionado}</h3>
                    {preview && (
                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          preview.resumen.errores > 0 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {preview.resumen.errores} error(es)
                        </span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          preview.resumen.reinicios > 0 ? 'bg-orange-100 text-orange-800' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {preview.resumen.reinicios} reinicio(s) API
                        </span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          preview.resumen.lentos > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {preview.resumen.lentos} lento(s)
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {preview.totalLineasArchivo.toLocaleString('es-PE')} líneas totales
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void descargarArchivo(seleccionado, true)}
                      disabled={descargando === `${seleccionado}-fallos`}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
                      title="Descarga un archivo liviano solo con errores y rutas lentas"
                    >
                      {descargando === `${seleccionado}-fallos` ? 'Generando…' : '⬇ Descargar solo fallos'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void descargarArchivo(seleccionado, false)}
                      disabled={descargando === `${seleccionado}-full`}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
                    >
                      {descargando === `${seleccionado}-full` ? 'Descargando…' : '⬇ Descargar completo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copiarVista()}
                      disabled={!preview || preview.lineas.length === 0}
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-40"
                    >
                      📋 Copiar vista
                    </button>
                  </div>
                </div>

                {/* Filtros y buscador */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl bg-slate-200/70 p-0.5">
                    {([
                      ['errores', 'Solo fallos'],
                      ['lentos', 'Lentos [LENTO]'],
                      ['todos', 'Todo (últimas 400)'],
                    ] as const).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setFiltro(val)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          filtro === val ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <form
                    className="flex items-center gap-1.5 flex-1 min-w-[200px]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      setBusquedaAplicada(busqueda.trim());
                    }}
                  >
                    <input
                      type="text"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                      placeholder="Buscar texto (ej. /citas, 500, timeout)…"
                      className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700"
                    >
                      Buscar
                    </button>
                    {busquedaAplicada && (
                      <button
                        type="button"
                        onClick={() => {
                          setBusqueda('');
                          setBusquedaAplicada('');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-300"
                      >
                        ✕
                      </button>
                    )}
                  </form>
                </div>
              </div>

              {/* Visor de líneas tipo consola */}
              <div className="flex-1 overflow-auto bg-slate-950 p-4 font-mono text-[11px] leading-relaxed">
                {cargandoPreview ? (
                  <div className="text-slate-400 py-8 text-center">Leyendo archivo…</div>
                ) : !preview || preview.lineas.length === 0 ? (
                  <div className="text-slate-400 py-10 text-center space-y-1">
                    <div className="text-2xl">{filtro === 'errores' ? '✅' : '🔎'}</div>
                    <p className="text-xs font-semibold text-slate-200">
                      {filtro === 'errores' && !busquedaAplicada
                        ? 'Sin errores registrados en este archivo'
                        : 'No hay líneas que coincidan con el filtro'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Puedes cambiar el filtro a «Todo» o descargar el archivo completo.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {preview.truncado && (
                      <div className="mb-2 px-3 py-1.5 rounded-lg bg-indigo-950/70 border border-indigo-800/60 text-indigo-200 text-[11px]">
                        Mostrando las últimas {preview.lineas.length} de {preview.totalCoincidencias.toLocaleString('es-PE')} coincidencias. Usa «Descargar» para ver el detalle completo.
                      </div>
                    )}
                    {preview.lineas.map((linea, idx) => (
                      <div key={idx} className={`whitespace-pre-wrap break-all py-0.5 rounded ${claseLineaLog(linea)}`}>
                        {linea}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
