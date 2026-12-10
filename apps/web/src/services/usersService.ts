import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { usersApi, rolesApi, type Usuario, type Rol, type CrearUsuarioPayload, type EditarUsuarioPayload } from '../api';
import { useAuthStore } from '../stores/authStore';

export interface FormUsuarioState {
  nombre: string;
  email: string;
  password: string;
  rol: string;
  activo: boolean;
  sedeIds: string[]; // sedes de login
  recepcionistaId: string | null; // vínculo con ficha del roster (Movimientos)
  profesionalId: string | null; // vínculo con ficha de Profesional (médico con login → historia clínica / receta)
  /** Crear (o vincular por nombre) su ficha —recepción, médico o podóloga— con la sede donde empieza. */
  crearFicha?: { sedeId: string; colegiatura?: string };
  /** CMP del médico ya vinculado (solo al editar): se guarda en su ficha. */
  colegiatura?: string | null;
}

// Lo que cambia cuando se crea o vincula una ficha: Movimientos, Composición de sede, columnas de la agenda.
const FICHA_KEYS = ['recepcionistas-todas', 'recepcionistas', 'composicion-sede', 'movimientos', 'profesionales-activos', 'profesionales-sede', 'profesionales'];
/** Aviso tras guardar: dice si la ficha se CREÓ o si se VINCULÓ una que ya existía con ese nombre. */
function mensajeFicha(u: { ficha?: { accion: 'creada' | 'vinculada'; nombreFicha: string } | null } | undefined, base: string): string {
  if (!u?.ficha) return base;
  return u.ficha.accion === 'vinculada'
    ? `${base}. Se vinculó a la ficha que ya existía: ${u.ficha.nombreFicha}`
    : `${base}. Se creó su ficha: ${u.ficha.nombreFicha} (ya aparece en Movimientos)`;
}

export const USER_ROLE_PALETTE = [
  { bg: 'bg-blue-50 text-blue-700 border-blue-200', avatarBg: '#2563eb' },
  { bg: 'bg-purple-50 text-purple-700 border-purple-200', avatarBg: '#7c3aed' },
  { bg: 'bg-emerald-50 text-emerald-700 border-emerald-200', avatarBg: '#059669' },
  { bg: 'bg-amber-50 text-amber-700 border-amber-200', avatarBg: '#d97706' },
  { bg: 'bg-rose-50 text-rose-700 border-rose-200', avatarBg: '#e11d48' },
  { bg: 'bg-indigo-50 text-indigo-700 border-indigo-200', avatarBg: '#4f46e5' },
  { bg: 'bg-teal-50 text-teal-700 border-teal-200', avatarBg: '#0d9488' },
];

export function getRolBadgeStyle(rolNombre: string, roles: Rol[]): string {
  const idx = roles.findIndex(r => r.nombre === rolNombre);
  if (idx === -1) return USER_ROLE_PALETTE[0].bg;
  return USER_ROLE_PALETTE[idx % USER_ROLE_PALETTE.length].bg;
}

export function getRolAvatarBg(rolNombre: string, roles: Rol[]): string {
  const idx = roles.findIndex(r => r.nombre === rolNombre);
  if (idx === -1) return USER_ROLE_PALETTE[0].avatarBg;
  return USER_ROLE_PALETTE[idx % USER_ROLE_PALETTE.length].avatarBg;
}

export function useUsersData() {
  const qc = useQueryClient();

  // Search & Filter state
  const [q, setQ] = useState('');
  const [rolFiltro, setRolFiltro] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState<'todos' | 'activos' | 'inactivos'>('todos');

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState<Usuario | null>(null);

  // Queries
  const { data: usuarios = [], isLoading: cargandoUsuarios, refetch: recargarUsuarios } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.listar(),
  });

  const { data: roles = [], isLoading: cargandoRoles } = useQuery({
    queryKey: ['roles'],
    queryFn: () => rolesApi.listar(),
  });

  // Mutations
  const crearMut = useMutation({
    mutationFn: (data: CrearUsuarioPayload) => usersApi.crear(data),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['users'] });
      // La ficha nueva debe verse ya en Movimientos › recepción y en Composición de sede.
      for (const k of FICHA_KEYS) qc.invalidateQueries({ queryKey: [k] });
      toast.success(mensajeFicha(data, 'Usuario creado exitosamente'), { duration: 5000 });
      cerrarModal();
    },
    onError: (e: Error) => {
      toast.error(e.message || 'Error al crear el usuario');
    },
  });

  const editarMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: EditarUsuarioPayload }) =>
      usersApi.actualizar(id, data),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['users'] });
      for (const k of FICHA_KEYS) qc.invalidateQueries({ queryKey: [k] });
      qc.invalidateQueries({ queryKey: ['profesionales-todos'] });
      toast.success(mensajeFicha(data, 'Usuario actualizado exitosamente'), { duration: 5000 });
      cerrarModal();
    },
    onError: (e: Error) => {
      toast.error(e.message || 'Error al actualizar el usuario');
    },
  });

  const toggleActivoMut = useMutation({
    mutationFn: ({ id, activo }: { id: string; activo: boolean }) =>
      usersApi.actualizar(id, { activo }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['users'] });
      toast.success(vars.activo ? 'Usuario activado' : 'Usuario desactivado');
    },
    onError: (e: Error) => {
      toast.error(e.message || 'Error al cambiar estado del usuario');
    },
  });

  const toggleCumpleanosMut = useMutation({
    mutationFn: ({ id, esCumpleanos }: { id: string; esCumpleanos: boolean; nombre: string }) =>
      usersApi.actualizar(id, { esCumpleanos }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['users'] });
      // Si el admin marcó/desmarcó su propia cuenta, refrescamos la sesión al instante para previsualizar.
      if (vars.id === useAuthStore.getState().usuario?.id) {
        void useAuthStore.getState().checkAuth();
      }
      toast.success(
        vars.esCumpleanos
          ? `🎂 Modo cumpleañero activado hoy para ${vars.nombre}`
          : `Modo cumpleañero desactivado para ${vars.nombre}`,
      );
    },
    onError: (e: Error) => {
      toast.error(e.message || 'No se pudo actualizar el modo cumpleañero');
    },
  });

  const eliminarMut = useMutation({
    mutationFn: (id: string) => usersApi.eliminar(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] });
      toast.success('Usuario eliminado');
    },
    onError: (e: Error) => {
      toast.error(e.message || 'Error al eliminar usuario');
    },
  });

  // Filtered List
  const usuariosFiltrados = useMemo(() => {
    return usuarios.filter(u => {
      // Búsqueda por texto (nombre / email)
      const termino = q.trim().toLowerCase();
      const coincideTexto = !termino ||
        u.nombre.toLowerCase().includes(termino) ||
        u.email.toLowerCase().includes(termino);

      // Filtro por rol
      const coincideRol = !rolFiltro || u.rol === rolFiltro;

      // Filtro por estado
      const coincideEstado =
        estadoFiltro === 'todos' ||
        (estadoFiltro === 'activos' && u.activo) ||
        (estadoFiltro === 'inactivos' && !u.activo);

      return coincideTexto && coincideRol && coincideEstado;
    });
  }, [usuarios, q, rolFiltro, estadoFiltro]);

  // Statistics
  const stats = useMemo(() => {
    const total = usuarios.length;
    const activos = usuarios.filter(u => u.activo).length;
    const inactivos = total - activos;
    const rolesUnicos = new Set(usuarios.map(u => u.rol)).size;
    const cumpleanerosHoy = usuarios.filter(u => u.esCumpleanos).length;

    return { total, activos, inactivos, rolesUnicos, cumpleanerosHoy };
  }, [usuarios]);

  // Handlers for modal
  const abrirModalCrear = () => {
    setUsuarioEditando(null);
    setModalOpen(true);
  };

  const abrirModalEditar = (u: Usuario) => {
    setUsuarioEditando(u);
    setModalOpen(true);
  };

  const cerrarModal = () => {
    setUsuarioEditando(null);
    setModalOpen(false);
  };

  const resetFiltros = () => {
    setQ('');
    setRolFiltro('');
    setEstadoFiltro('todos');
  };

  const hayFiltrosActivos = q !== '' || rolFiltro !== '' || estadoFiltro !== 'todos';

  const obtenerLabelRol = (rolNombre: string) => {
    return roles.find(r => r.nombre === rolNombre)?.label ?? rolNombre;
  };

  return {
    usuarios: usuariosFiltrados,
    todosLosUsuarios: usuarios,
    roles,
    isLoading: cargandoUsuarios || cargandoRoles,
    stats,
    // Filters & Search
    q, setQ,
    rolFiltro, setRolFiltro,
    estadoFiltro, setEstadoFiltro,
    resetFiltros,
    hayFiltrosActivos,
    // Modal
    modalOpen,
    usuarioEditando,
    abrirModalCrear,
    abrirModalEditar,
    cerrarModal,
    // Mutations
    crearMut,
    editarMut,
    toggleActivoMut,
    toggleCumpleanosMut,
    eliminarMut,
    recargarUsuarios,
    // Utilities
    obtenerLabelRol,
  };
}
