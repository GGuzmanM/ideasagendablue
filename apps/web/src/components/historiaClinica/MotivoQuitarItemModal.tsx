import { useState } from 'react';
import { MOTIVO_CLINICO_LABEL, type MotivoClinico } from '../../api/recetas';

const MIN_CHARS = 20;

export interface MotivoPendienteData {
  tipoEvento: 'QUITADO' | 'SIN_TRATAMIENTO_ORAL';
  titulo: string;
  subtitulo: string;
  diagnosticoCie10Codigo: string;
  itemNombre: string;
}

/**
 * Ventana emergente obligatoria al quitar un ítem PREDETERMINADO de una Receta Médica
 * (o al elegir la variante clínica «Sin tratamiento oral»).
 * Exige subcategoría clínica + explicación de mínimo 20 caracteres; sin motivo no procede.
 */
export function MotivoQuitarItemModal({
  data,
  onConfirmar,
  onCancelar,
}: {
  data: MotivoPendienteData;
  onConfirmar: (motivoCategoria: MotivoClinico, motivoTexto: string) => void;
  onCancelar: () => void;
}) {
  const [categoria, setCategoria] = useState<MotivoClinico>('contraindicacion');
  const [texto, setTexto] = useState('');
  const limpio = texto.trim();
  const faltan = Math.max(0, MIN_CHARS - limpio.length);
  const valido = limpio.length >= MIN_CHARS;

  return (
    <div
      className="fixed inset-0 z-[150] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      data-testid="modal-motivo-quitar-item"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
        <div className="bg-amber-600 text-white px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
              Justificación clínica obligatoria
            </p>
            <h4 className="text-base font-bold mt-0.5">{data.titulo}</h4>
            <p className="text-xs text-amber-50/90 mt-0.5">{data.subtitulo}</p>
          </div>
          <button
            type="button"
            onClick={onCancelar}
            aria-label="Cancelar"
            className="material-symbols-outlined text-white/80 hover:text-white text-xl"
          >
            close
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Ítem:</span> {data.itemNombre}{' '}
            <span className="text-slate-400">·</span>{' '}
            <span className="font-mono font-bold text-indigo-700">{data.diagnosticoCie10Codigo}</span>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-2">
              Motivo clínico *
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['contraindicacion', 'criterio_medico', 'otro'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoria(cat)}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all text-center ${
                    categoria === cat
                      ? 'bg-amber-50 border-amber-500 text-amber-900 ring-1 ring-amber-400'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {MOTIVO_CLINICO_LABEL[cat]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                Detalle del motivo clínico (mín. {MIN_CHARS} caracteres) *
              </label>
              <span className={`text-[11px] font-semibold ${valido ? 'text-emerald-600' : 'text-amber-700'}`}>
                {limpio.length} / {MIN_CHARS}
              </span>
            </div>
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={3}
              maxLength={1000}
              autoFocus
              placeholder={
                data.tipoEvento === 'SIN_TRATAMIENTO_ORAL'
                  ? 'Ej. Paciente con antecedentes hepáticos / interacción medicamentosa que contraindica tratamiento oral.'
                  : 'Ej. Paciente ya cuenta con el producto o presenta contraindicación clínica específica para este ítem.'
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
            />
            {!valido && (
              <p className="text-[11px] text-amber-700 mt-1">
                Escribe al menos {faltan} carácter{faltan === 1 ? '' : 'es'} más para continuar. Sin motivo, no se puede{' '}
                {data.tipoEvento === 'SIN_TRATAMIENTO_ORAL' ? 'seleccionar esta variante' : 'quitar el ítem'}.
              </p>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancelar}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!valido}
            onClick={() => onConfirmar(categoria, limpio)}
            data-testid="confirmar-motivo-quitar"
            className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 disabled:opacity-45 disabled:pointer-events-none shadow-sm"
          >
            {data.tipoEvento === 'SIN_TRATAMIENTO_ORAL' ? 'Confirmar sin tratamiento oral' : 'Confirmar y quitar ítem'}
          </button>
        </div>
      </div>
    </div>
  );
}
