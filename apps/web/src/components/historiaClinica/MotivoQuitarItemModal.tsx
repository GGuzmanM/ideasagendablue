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
      className="fixed inset-0 z-[150] bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      data-testid="modal-motivo-quitar-item"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Cabecera limpia estilo Limablue */}
        <div className="px-5 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
              <span className="material-symbols-outlined text-[20px]">clinical_notes</span>
            </div>
            <div>
              <h4 className="text-[15px] font-bold text-slate-900 leading-snug">{data.titulo}</h4>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{data.subtitulo}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancelar}
            aria-label="Cancelar"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Pill compacto del ítem afectado */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 truncate">{data.itemNombre}</span>
            <span className="shrink-0 font-mono text-[11px] font-bold text-[#0044ab] bg-[#0044ab]/10 px-2 py-0.5 rounded-md">
              {data.diagnosticoCie10Codigo}
            </span>
          </div>

          {/* Segmented control para subcategoría clínica */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
              Motivo clínico
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100/90">
              {(['contraindicacion', 'criterio_medico', 'otro'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoria(cat)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all text-center ${
                    categoria === cat
                      ? 'bg-white text-[#0044ab] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {MOTIVO_CLINICO_LABEL[cat]}
                </button>
              ))}
            </div>
          </div>

          {/* Detalle con barra de progreso sutil */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-[11px] font-semibold text-slate-600">
                Sustento clínico (mín. {MIN_CHARS} caracteres)
              </label>
              <span className={`text-[11px] font-semibold tabular-nums ${valido ? 'text-emerald-600' : 'text-slate-400'}`}>
                {limpio.length}/{MIN_CHARS}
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
                  ? 'Ej. Antecedente hepático o interacción medicamentosa que contraindica tratamiento oral…'
                  : 'Ej. Contraindicación clínica específica o paciente ya cuenta con este tratamiento…'
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0044ab] focus:ring-2 focus:ring-[#0044ab]/15 transition-all resize-none"
            />
            {!valido && (
              <p className="text-[11px] text-slate-500 mt-1">
                Faltan <b className="text-slate-700">{faltan}</b> carácter{faltan === 1 ? '' : 'es'} para poder confirmar.
              </p>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancelar}
            className="px-3.5 py-2 rounded-xl text-slate-600 hover:bg-slate-200/60 text-xs font-semibold transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!valido}
            onClick={() => onConfirmar(categoria, limpio)}
            data-testid="confirmar-motivo-quitar"
            className="px-4 py-2 rounded-xl bg-[#0044ab] hover:bg-[#00368a] text-white text-xs font-semibold disabled:opacity-40 disabled:pointer-events-none shadow-sm transition-colors"
          >
            {data.tipoEvento === 'SIN_TRATAMIENTO_ORAL' ? 'Confirmar variante' : 'Confirmar y quitar'}
          </button>
        </div>
      </div>
    </div>
  );
}
