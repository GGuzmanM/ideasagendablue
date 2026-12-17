import { CATEGORIA_FOTO_LABEL, PIE_LABEL, type FotoClinica } from '../../api/historiaClinica';
import { fmtFechaLima } from '../../utils/fechas';

/** «16/10/2026 · Uña 1 · Derecho» */
export const etiquetaFoto = (x: Pick<FotoClinica, 'tomadaEn' | 'zona' | 'categoria' | 'pie'>) =>
  `${fmtFechaLima(x.tomadaEn)} · ${x.zona || CATEGORIA_FOTO_LABEL[x.categoria]}${x.pie ? ` · ${PIE_LABEL[x.pie]}` : ''}`;

/** La foto como la muestra el visor (pantalla completa). */
export const fotoParaVisor = (x: FotoClinica) => ({ id: x.id, titulo: etiquetaFoto(x) + (x.descripcion ? ` · ${x.descripcion}` : '') });
