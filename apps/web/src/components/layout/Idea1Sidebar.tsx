import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '../../utils/cn';
import { useAuthStore } from '../../stores/authStore';
import { rutaInicio } from '../../utils/rutaInicio';
import { useContadorControles } from '../../services/controlesService';
import { useReservaWebHabilitada } from '../../services/reservaWebService';
import { rutaWeb } from '../../utils/rutaBase';
import { CuentaRegresiva, EscenaPixel, Guirnalda, Gorrito, NavidadSwitch, Nieve, useTituloNavideno } from '../navidad/Navidad';
import { useNavidadVisible } from '../../stores/navidadStore';
import { CoronaCumple, CumpleanosGlobal, GuirnaldaCumpleanos, TarjetaCumpleanos } from '../cumpleanos/Cumpleanos';
import { useEsCumpleanos } from '../../stores/cumpleanosStore';

// Menú plegado (solo iconos): preferencia del equipo que se usa, guardada en el navegador.
const CLAVE_PLEGADO = 'limablue-sidebar-plegado';
const leerPlegado = () => { try { return localStorage.getItem(CLAVE_PLEGADO) === '1'; } catch { return false; } };
const guardarPlegado = (v: boolean) => { try { localStorage.setItem(CLAVE_PLEGADO, v ? '1' : '0'); } catch { /* sin almacenamiento: solo esta sesión */ } };

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  permiso?: string | string[];
  soloRol?: string; // además del permiso: solo este rol lo ve
  soloReservaWeb?: boolean; // solo si la reserva web está encendida en el servidor
}

// Conjuntos de permisos que hacen visible un hub (basta CUALQUIERA).
export const HERRAMIENTAS_PERMS = ['exportar.usar', 'comunicaciones.gestionar', 'promociones.ver', 'promociones.gestionar', 'canales.gestionar', 'membresias.gestionar', 'config.editar', 'receta.favoritas.gestionar'];
export const ADMIN_PERMS = ['profesionales.ver', 'servicios.ver', 'competencias.editar', 'auditoria.ver', 'membresias.gestionar', 'usuarios.ver', 'roles.editar', 'notificaciones.ver'];

export const idea1NavItems: NavItem[] = [
  { to: '/AgendaPrincipal', label: 'Agenda', icon: 'calendar_today', permiso: 'citas.ver' },
  { to: '/pacientes', label: 'Pacientes', icon: 'groups', permiso: 'pacientes.ver' },
  // Vista rápida de quienes ya llegaron hoy (médicos, administración y coordinación).
  { to: '/pacientes-del-dia', label: 'Visor de Pacientes', icon: 'clinical_notes', permiso: ['medico.autoasignar', 'medico.asignar'] },
  { to: '/historia-clinica/bandeja', label: 'Bandeja clínica', icon: 'inbox', permiso: 'hc.ver' },
  // Rebote: citas por volver a llamar. Quienes reprograman (admin, coordinación, contact, especial contact, recepción).
  { to: '/rebote', label: 'Rebote', icon: 'phone_callback', permiso: 'citas.reprogramar' },
  // Reserva web (06-oct-2026): quién empezó a reservar en la página y no terminó. Solo con la reserva web encendida.
  { to: '/reservas-web', label: 'Reservas web', icon: 'language', permiso: 'reservas_web.ver', soloReservaWeb: true },
  { to: '/horarios', label: 'Horarios y Restricciones', icon: 'schedule', permiso: 'horarios.ver' },
  { to: '/herramientas', label: 'Herramientas', icon: 'home_repair_service', permiso: HERRAMIENTAS_PERMS },
  { to: '/movimientos', label: 'Movimientos', icon: 'sync_alt', permiso: 'movimientos.ver' },
  { to: '/admin', label: 'Administración', icon: 'admin_panel_settings', permiso: ADMIN_PERMS },
  { to: '/analytics', label: 'Analytics', icon: 'analytics', permiso: 'analytics.ver' },
];

export function Idea1Sidebar() {
  const location = useLocation();
  const { usuario, logout } = useAuthStore();

  const perms = usuario?.permisos ?? [];
  const reservaWebOn = useReservaWebHabilitada(perms.includes('reservas_web.ver'));

  // Si hay permisos en el usuario, filtramos por ellos; si no hay objeto usuario cargado aún, mostramos los items
  const items = (perms.length > 0
    ? idea1NavItems.filter(n => {
        if (!n.permiso) return true;
        return Array.isArray(n.permiso)
          ? n.permiso.some(p => perms.includes(p))
          : perms.includes(n.permiso);
      })
    : idea1NavItems
  ).filter(n => !n.soloRol || usuario?.rol === n.soloRol)
    .filter(n => !n.soloReservaWeb || reservaWebOn);
  // Alerta de controles (4.2): vencidos + los que vencen en 7 días, sobre «Bandeja clínica».
  const controles = useContadorControles();
  const [plegado, setPlegado] = useState(leerPlegado);
  const navidad = useNavidadVisible();
  const esCumple = useEsCumpleanos();
  useTituloNavideno(navidad && !esCumple);
  const alternar = () => { setPlegado((v) => { guardarPlegado(!v); return !v; }); };

  return (
    <aside
      data-testid="sidebar"
      data-plegado={plegado ? '1' : '0'}
      className={cn(
        'h-full sticky top-0 left-0 bg-[#0e4f9f] border-r border-outline-variant/20 flex flex-col py-6 z-30 shrink-0 select-none transition-[width] duration-200',
        plegado ? 'w-sidebar-collapsed px-2' : 'w-sidebar-expanded px-4',
        (navidad || esCumple) && 'navidad-menu',
      )}
    >
      <CumpleanosGlobal />
      {esCumple ? <GuirnaldaCumpleanos /> : navidad && <><Guirnalda /><Nieve /></>}
      {/* Header / Logo + botón para plegar/desplegar */}
      <div className={cn('mb-6 flex items-center', plegado ? 'flex-col gap-2 px-0' : 'gap-2 px-3')}>
        <Link to={rutaInicio(usuario)} className={cn('flex items-center gap-3 group min-w-0', plegado ? 'justify-center' : 'flex-1')} title="Limablue Agenda">
          <div className="relative w-12 h-12 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
            <img src={rutaWeb('/logo-login.png')} alt="Limablue" className="w-full h-full object-contain" />
            {esCumple
              ? <CoronaCumple className="-top-3.5 -left-2 w-7 -rotate-[16deg]" />
              : navidad && <Gorrito className="-top-3.5 -left-2.5 w-7 -rotate-[18deg]" />}
          </div>
          {!plegado && (
            <div className="min-w-0">
              <h1 className="font-headline-md text-headline-md font-bold text-white leading-none tracking-tight">
                Agenda
              </h1>
              <p className="font-label-caps text-label-caps text-secondary-fixed-dim mt-1 text-[11px] font-medium tracking-wide">
                Gestión Médica
              </p>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={alternar}
          data-testid="sidebar-toggle"
          title={plegado ? 'Mostrar menú' : 'Ocultar menú'}
          aria-label={plegado ? 'Mostrar menú' : 'Ocultar menú'}
          aria-expanded={!plegado}
          className="w-8 h-8 rounded-lg grid place-items-center text-blue-100/80 hover:text-white hover:bg-white/15 transition-colors shrink-0"
        >
          <span className="material-symbols-outlined text-xl">{plegado ? 'chevron_right' : 'chevron_left'}</span>
        </button>
      </div>

      {esCumple && <TarjetaCumpleanos compacto={plegado} />}
      {navidad && <CuentaRegresiva compacto={plegado} />}

      {/* Navigation items */}
      <nav className="idea1-sidebar-nav flex-1 space-y-1 overflow-y-auto custom-scrollbar pr-1">
        {items.map((item) => {
          const isExactOrSub = location.pathname === item.to || (item.to !== '/' && item.to !== '/AgendaPrincipal' && location.pathname.startsWith(item.to + '/'));
          const hasMoreSpecificMatch = items.some(other => other.to !== item.to && other.to.length > item.to.length && (location.pathname === other.to || location.pathname.startsWith(other.to + '/')));
          const isActive = isExactOrSub && !hasMoreSpecificMatch;

          return (
            <Link
              key={item.to}
              to={item.to}
              title={plegado ? item.label : undefined}
              className={cn(
                "relative flex items-center rounded-xl transition-all duration-200 group text-sm font-medium",
                plegado ? "justify-center py-2.5 px-0" : "gap-3.5 py-2.5 px-3.5",
                isActive
                  ? cn("bg-white/15 text-white font-bold shadow-sm", !plegado && cn("border-l-4 pl-3", navidad ? "border-amber-300" : "border-white"))
                  : "text-blue-100/75 hover:bg-white/10 hover:text-white"
              )}
            >
              <span
                className={cn(
                  "material-symbols-outlined text-xl transition-transform duration-200 group-hover:scale-110",
                  isActive ? "text-white" : "text-blue-200/80 group-hover:text-white"
                )}
                style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
              >
                {item.icon}
              </span>
              {!plegado && <span className="truncate">{item.label}</span>}
              {item.to === '/historia-clinica/bandeja' && controles.total > 0 && (
                <span data-testid="badge-controles"
                  title={`${controles.vencidos} control(es) vencido(s) · ${controles.proximos} en los próximos 7 días`}
                  className={cn('min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center text-white shrink-0', controles.vencidos ? 'bg-red-500' : 'bg-amber-500', plegado ? 'absolute -top-1 -right-1 scale-90' : 'ml-auto')}>
                  {controles.total > 99 ? '99+' : controles.total}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer / User profile */}
      <div className="mt-auto pt-4 border-t border-white/10 shrink-0">
        {navidad && <div className="mb-2 w-full flex justify-center"><EscenaPixel compacto={plegado} /></div>}
        <div className="mb-2"><NavidadSwitch compacto={plegado} /></div>

        <div className={cn('bg-white/10 rounded-2xl flex items-center border shadow-sm', esCumple ? 'border-amber-300/45 bg-gradient-to-r from-amber-400/15 to-white/10' : 'border-white/15', plegado ? 'flex-col gap-1.5 p-1.5' : 'justify-between gap-2 p-3')} title={plegado ? `${usuario?.nombre ?? ''} · ${usuario?.rol ?? ''}` : undefined}>
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className={cn('relative w-9 h-9 rounded-xl border flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-inner', esCumple ? 'border-amber-300/70 bg-amber-400/25' : 'border-white/20 bg-white/15')}>
              {esCumple && <CoronaCumple className="-top-2.5 -left-1 w-5 -rotate-12" />}
              {usuario?.nombre ? usuario.nombre.split(' ').map(n => n[0]).slice(0, 2).join('') : 'AD'}
            </div>
            {!plegado && (
              <div className="overflow-hidden min-w-0">
                <p className="text-white font-semibold text-xs truncate leading-snug">
                  {usuario?.nombre ?? 'Administrador'}
                </p>
                <p className="text-blue-200/70 text-[10px] truncate capitalize leading-tight mt-0.5">
                  {usuario?.rol ?? 'admin'}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={logout}
            title="Cerrar sesión"
            className="p-1.5 rounded-lg text-blue-100/70 hover:text-red-300 hover:bg-red-500/20 transition-all shrink-0"
          >
            <span className="material-symbols-outlined text-lg">logout</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
