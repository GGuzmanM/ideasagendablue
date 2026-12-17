/**
 * Plantillas estándar por diagnóstico (CIE-10) + versionado automático (16-dic-2026).
 *
 * Basado en el documento "Indicaciones estándar por diagnóstico" (15/12/2026) con las
 * anotaciones de revisión médica incorporadas:
 *  - Clorhexidina 2 % solución (Hibiclen) en lugar de espuma.
 *  - Reglas: PREDETERMINADO | ELEGIR_UNO | OPCIONAL_ELEGIR_UNO | CONDICIONAL.
 *  - Etiquetas PEND-1..PEND-9 visibles hasta que administración o el médico auditor las resuelvan.
 *  - Cada modificación hecha por admin o medico_auditor crea una nueva versión en
 *    `plantillas_diagnostico_versiones` con fecha, autor y snapshot completo.
 */
import { Prisma, TipoItemReceta } from '@prisma/client';
import { prisma } from '../db';
import { etiquetaUsuario } from './historiaClinicaService';

export const FORMAS_FARMACEUTICAS = [
  'cápsula',
  'tableta',
  'crema',
  'loción',
  'espuma',
  'solución',
  'ungüento',
  'laca ungueal',
  'spray',
  'gel',
  'inyección',
] as const;

export const REGLAS_PLANTILLA = [
  'PREDETERMINADO',
  'ELEGIR_UNO',
  'OPCIONAL_ELEGIR_UNO',
  'CONDICIONAL',
] as const;
export type ReglaPlantilla = (typeof REGLAS_PLANTILLA)[number];

export const MOTIVOS_CLINICOS = ['contraindicacion', 'criterio_medico', 'otro'] as const;
export type MotivoClinico = (typeof MOTIVOS_CLINICOS)[number];

interface ItemSemilla {
  tratamiento: string;
  tipo: TipoItemReceta;
  regla: ReglaPlantilla;
  grupoSeleccion?: string | null;
  grupoEtiqueta?: string | null;
  formaFarmaceutica?: string | null;
  marca?: string | null;
  presentacion?: string | null;
  dosis?: string | null;
  via?: string | null;
  frecuencia?: string | null;
  duracion?: string | null;
  indicaciones?: string | null;
  pendienteCodigo?: string | null;
  pendienteNota?: string | null;
  requiereMotivoAlElegir?: boolean;
  esVarianteSinTratamiento?: boolean;
  buscarMedicamentoDci?: string;
}

interface PlantillaSemilla {
  codigo: string;
  descripcion: string;
  categoria: string;
  items: ItemSemilla[];
}

const ITEMS_CALLOSIDADES_GARRA: ItemSemilla[] = [
  {
    tratamiento: 'Evaluación de baropodometría',
    tipo: 'SERVICIO',
    regla: 'PREDETERMINADO',
    indicaciones: 'En clínica. Base para las plantillas personalizadas.',
  },
  {
    tratamiento: 'Plantillas ortopédicas personalizadas (Baroflex)',
    tipo: 'SERVICIO',
    regla: 'PREDETERMINADO',
    marca: 'Baroflex',
    indicaciones: 'Según el resultado de la baropodometría.',
  },
  {
    tratamiento: 'Ortésicos completos',
    tipo: 'SERVICIO',
    regla: 'CONDICIONAL',
    indicaciones: 'En pie en garra adquirido.',
  },
  {
    tratamiento: 'Tubo recortable de gel (Fresco)',
    tipo: 'PRODUCTO',
    regla: 'OPCIONAL_ELEGIR_UNO',
    grupoSeleccion: 'G1',
    grupoEtiqueta: 'Protección (opcional elegir uno)',
    marca: 'Fresco',
    indicaciones: 'Recortar y colocar en el dedo como protección.',
  },
  {
    tratamiento: 'Moleskin',
    tipo: 'PRODUCTO',
    regla: 'OPCIONAL_ELEGIR_UNO',
    grupoSeleccion: 'G1',
    grupoEtiqueta: 'Protección (opcional elegir uno)',
    indicaciones: 'Protección de la zona.',
  },
  {
    tratamiento: 'Arandelas / fieltros circulares',
    tipo: 'PRODUCTO',
    regla: 'OPCIONAL_ELEGIR_UNO',
    grupoSeleccion: 'G1',
    grupoEtiqueta: 'Protección (opcional elegir uno)',
    frecuencia: '1 vez al día',
    duracion: '7 a 14 días',
    indicaciones: '1 vez al día durante 7 a 14 días, en la zona de lesión, previo aseo y secado.',
  },
  {
    tratamiento: 'Urea 30 % crema',
    tipo: 'MEDICAMENTO_OTC',
    regla: 'CONDICIONAL',
    formaFarmaceutica: 'crema',
    via: 'tópica',
    frecuencia: '1 a 2 veces al día',
    indicaciones: 'Aplicar 1 a 2 veces al día.',
    buscarMedicamentoDci: 'urea',
  },
  {
    tratamiento: 'Mometasona crema',
    tipo: 'MEDICAMENTO_RX',
    regla: 'CONDICIONAL',
    formaFarmaceutica: 'crema',
    via: 'tópica',
    indicaciones: 'Posología a definir por el médico.',
    buscarMedicamentoDci: 'mometasona',
  },
  {
    tratamiento: 'Extracción de núcleo',
    tipo: 'SERVICIO',
    regla: 'CONDICIONAL',
    indicaciones: 'En clínica (heloma).',
  },
  {
    tratamiento: 'Infiltración de triamcinolona al 1 %',
    tipo: 'SERVICIO',
    regla: 'CONDICIONAL',
    formaFarmaceutica: 'inyección',
    indicaciones: 'Aplicación intradérmica.',
  },
];

const ITEMS_DOLOR_PLANTAR: ItemSemilla[] = [
  {
    tratamiento: 'Evaluación de baropodometría',
    tipo: 'SERVICIO',
    regla: 'PREDETERMINADO',
    indicaciones: 'En clínica.',
  },
  {
    tratamiento: 'Plantilla ortopédica personalizada (Baroflex)',
    tipo: 'SERVICIO',
    regla: 'PREDETERMINADO',
    marca: 'Baroflex',
    indicaciones: 'Plantilla personalizada según baropodometría.',
  },
  {
    tratamiento: 'Fisioterapia',
    tipo: 'SERVICIO',
    regla: 'PREDETERMINADO',
    indicaciones: 'Sesiones en clínica (tecarterapia, magnetoterapia, láser y ondas de choque).',
  },
  {
    tratamiento: 'Etoricoxib 90 mg tableta',
    tipo: 'MEDICAMENTO_RX',
    regla: 'ELEGIR_UNO',
    grupoSeleccion: 'G1',
    grupoEtiqueta: 'Antiinflamatorio',
    formaFarmaceutica: 'tableta',
    marca: 'Arcoxia',
    presentacion: '#10 tabletas',
    dosis: '1 tableta',
    via: 'oral',
    frecuencia: 'cada 24 horas',
    duracion: '10 días',
    indicaciones: '1 tableta por vía oral cada 24 horas durante 10 días (#10).',
    buscarMedicamentoDci: 'etoricoxib',
  },
  {
    tratamiento: 'Diclofenaco',
    tipo: 'MEDICAMENTO_RX',
    regla: 'ELEGIR_UNO',
    grupoSeleccion: 'G1',
    grupoEtiqueta: 'Antiinflamatorio',
    formaFarmaceutica: 'tableta',
    via: 'oral',
    indicaciones: 'Alternativa antiinflamatoria. Posología a definir por el médico.',
    buscarMedicamentoDci: 'diclofenaco',
  },
  {
    tratamiento: 'Almohadillas metatarsales TIMA',
    tipo: 'PRODUCTO',
    regla: 'CONDICIONAL',
    marca: 'TIMA',
    indicaciones: 'En metatarsalgia.',
  },
  {
    tratamiento: 'Medias para fascitis',
    tipo: 'PRODUCTO',
    regla: 'CONDICIONAL',
    indicaciones: 'En fascitis plantar.',
  },
  {
    tratamiento: 'Talonera para espolón (Fresco)',
    tipo: 'PRODUCTO',
    regla: 'CONDICIONAL',
    marca: 'Fresco',
    indicaciones: 'En espolón calcáneo.',
  },
  {
    tratamiento: 'Indometacina spray',
    tipo: 'MEDICAMENTO_RX',
    regla: 'CONDICIONAL',
    formaFarmaceutica: 'spray',
    via: 'tópica',
    indicaciones: 'Uso tópico. Posología a definir por el médico.',
    buscarMedicamentoDci: 'indometacina',
  },
];

export const PLANTILLAS_ESTANDAR_SEMILLA: PlantillaSemilla[] = [
  {
    codigo: '000.1',
    descripcion: 'Tratamiento preventivo',
    categoria: 'Preventivos',
    items: [
      {
        tratamiento: 'Profilaxis',
        tipo: 'SERVICIO',
        regla: 'PREDETERMINADO',
        frecuencia: '1 vez al mes',
        indicaciones: 'En clínica, 1 vez al mes.',
      },
      {
        tratamiento: 'Clorhexidina 2 % solución (Hibiclen)',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        formaFarmaceutica: 'solución',
        marca: 'Hibiclen',
        indicaciones: 'Lavado antiséptico de pies: aplicar sobre la piel, frotar suavemente y dejar actuar 1 minuto; luego enjuagar con agua tibia y secar con papel toalla.',
      },
      {
        tratamiento: 'Kit Dr. Blue: desinfectante de calzado + limpiador de plantillas',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        marca: 'Dr. Blue',
        frecuencia: '1 vez por semana',
        indicaciones: 'Aplicar 1 vez por semana ambos: desinfectante en el calzado y limpiador en las plantillas.',
      },
      {
        tratamiento: 'Fortalecedor de uñas (Isdin Si Nails)',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        marca: 'Isdin Si Nails',
        frecuencia: '1 vez al día',
        indicaciones: 'Tipo lapicero, 1 vez al día de preferencia por la mañana (alternativa Excinail).',
      },
      {
        tratamiento: 'Isdin Ureadin 10',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        formaFarmaceutica: 'loción',
        marca: 'Isdin Ureadin 10',
        frecuencia: '1 vez al día',
        indicaciones: 'Aplicar en la piel para hidratación, 1 vez al día.',
      },
    ],
  },
  {
    codigo: 'B35.1',
    descripcion: 'Onicomicosis (tiña de las uñas)',
    categoria: 'Micosis superficiales',
    items: [
      {
        tratamiento: 'Profilaxis',
        tipo: 'SERVICIO',
        regla: 'PREDETERMINADO',
        frecuencia: '1 vez al mes',
        indicaciones: 'En clínica, 1 vez al mes.',
      },
      {
        tratamiento: 'Itraconazol 100 mg cápsula',
        tipo: 'MEDICAMENTO_RX',
        regla: 'ELEGIR_UNO',
        grupoSeleccion: 'G1',
        grupoEtiqueta: 'Tratamiento oral',
        formaFarmaceutica: 'cápsula',
        marca: 'Itramicol',
        dosis: '2 cápsulas',
        via: 'oral',
        frecuencia: 'cada 12 horas',
        duracion: '7 días (3 pulsos)',
        indicaciones: '2 cápsulas por vía oral cada 12 horas durante 7 días; descansar 21 días; repetir la dosis por 3 meses (3 pulsos).',
        buscarMedicamentoDci: 'itraconazol',
      },
      {
        tratamiento: 'Terbinafina 250 mg tableta',
        tipo: 'MEDICAMENTO_RX',
        regla: 'ELEGIR_UNO',
        grupoSeleccion: 'G1',
        grupoEtiqueta: 'Tratamiento oral',
        formaFarmaceutica: 'tableta',
        marca: 'Terbilab',
        dosis: '1 tableta',
        via: 'oral',
        frecuencia: 'cada 24 horas',
        duracion: '3 meses',
        indicaciones: '1 tableta por vía oral cada 24 horas durante 3 meses, después del almuerzo.',
        buscarMedicamentoDci: 'terbinafina',
      },
      {
        tratamiento: 'Amorolfina 5 % laca ungueal',
        tipo: 'MEDICAMENTO_RX',
        regla: 'PREDETERMINADO',
        formaFarmaceutica: 'laca ungueal',
        marca: 'Loceryl',
        via: 'tópica',
        frecuencia: '2 veces por semana',
        duracion: '3 meses',
        indicaciones: 'Vía tópica, 2 veces por semana durante 3 meses. Aplicar en las noches, previa limpieza con quitaesmalte sin acetona.',
        buscarMedicamentoDci: 'amorolfina',
      },
      {
        tratamiento: 'Quitaesmalte sin acetona',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        formaFarmaceutica: 'solución',
        indicaciones: 'Para remover la laca con algodón antes de cada aplicación.',
      },
      {
        tratamiento: 'Láser de alta (laserterapia)',
        tipo: 'SERVICIO',
        regla: 'PREDETERMINADO',
        frecuencia: '1 vez por semana',
        duracion: '12 semanas',
        indicaciones: 'En clínica, 1 vez por semana durante 12 semanas (3 meses).',
      },
      {
        tratamiento: 'Ácido nítrico',
        tipo: 'SERVICIO',
        regla: 'CONDICIONAL',
        frecuencia: 'cada 2 semanas',
        indicaciones: 'Aplicar en uñas micóticas engrosadas, cada 2 semanas.',
      },
      {
        tratamiento: 'Clorhexidina 2 % solución (Hibiclen)',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        formaFarmaceutica: 'solución',
        marca: 'Hibiclen',
        indicaciones: 'Aseo de la piel: aplicar sobre la piel, frotar suavemente y dejar actuar 1 minuto; luego enjuagar con agua tibia y secar con papel toalla.',
      },
      {
        tratamiento: 'Kit Dr. Blue',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        marca: 'Dr. Blue',
        frecuencia: '1 vez por semana',
        indicaciones: '1 vez por semana en calzado y plantillas.',
      },
    ],
  },
  {
    codigo: 'B35.3',
    descripcion: 'Tiña del pie (pie de atleta)',
    categoria: 'Micosis superficiales',
    items: [
      {
        tratamiento: 'Profilaxis',
        tipo: 'SERVICIO',
        regla: 'PREDETERMINADO',
        frecuencia: '1 vez al mes',
        indicaciones: 'En clínica, 1 vez al mes.',
      },
      {
        tratamiento: 'Terbinafina 1 % crema',
        tipo: 'MEDICAMENTO_OTC',
        regla: 'PREDETERMINADO',
        formaFarmaceutica: 'crema',
        marca: 'Terbifun',
        via: 'tópica',
        frecuencia: '1 vez al día por las noches',
        duracion: '4 semanas',
        indicaciones: '1 vez al día por las noches, en planta y/o entre dedos, previo aseo y secado.',
        buscarMedicamentoDci: 'terbinafina',
      },
      {
        tratamiento: 'Terbinafina spray',
        tipo: 'MEDICAMENTO_OTC',
        regla: 'CONDICIONAL',
        formaFarmaceutica: 'spray',
        via: 'tópica',
        indicaciones: 'Alternativa tópica en spray. Posología a definir por el médico.',
        buscarMedicamentoDci: 'terbinafina',
      },
      {
        tratamiento: 'Tinactin',
        tipo: 'MEDICAMENTO_OTC',
        regla: 'CONDICIONAL',
        formaFarmaceutica: 'spray',
        marca: 'Tinactin',
        via: 'tópica',
        indicaciones: 'Alternativa tópica antifúngica. Posología a definir por el médico.',
      },
      {
        tratamiento: 'Terbinafina 250 mg tableta',
        tipo: 'MEDICAMENTO_RX',
        regla: 'CONDICIONAL',
        formaFarmaceutica: 'tableta',
        marca: 'Terbilab',
        dosis: '1 tableta',
        via: 'oral',
        frecuencia: 'cada 24 horas',
        duracion: '30 días',
        indicaciones: '1 tableta por vía oral cada 24 horas durante 30 días.',
        buscarMedicamentoDci: 'terbinafina',
      },
      {
        tratamiento: 'Clorhexidina 2 % solución (Hibiclen)',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        formaFarmaceutica: 'solución',
        marca: 'Hibiclen',
        frecuencia: 'diaria',
        indicaciones: 'Aseo diario: aplicar, frotar, dejar actuar 1 minuto, enjuagar con agua tibia y secar con papel toalla.',
      },
      {
        tratamiento: 'Kit Dr. Blue',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        marca: 'Dr. Blue',
        frecuencia: '1 vez por semana',
        indicaciones: '1 vez por semana en calzado y plantillas.',
      },
      {
        tratamiento: 'Medidas preventivas',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        indicaciones: 'Pies limpios y bien secos, sobre todo entre dedos; cambiar calcetines a diario o si están húmedos (mejor algodón); calzado ventilado y sin zapatos húmedos; alternar zapatos; sandalias o chanclas en duchas, vestuarios, piscinas y baños públicos; no compartir toallas, calcetines ni zapatos; evitar caminar descalzo en lugares públicos húmedos.',
      },
    ],
  },
  {
    codigo: 'L60.0',
    descripcion: 'Uña encarnada (onicocriptosis)',
    categoria: 'Trastornos de las uñas',
    items: [
      {
        tratamiento: 'Extracción parcial de lámina ungueal',
        tipo: 'SERVICIO',
        regla: 'ELEGIR_UNO',
        grupoSeleccion: 'G1',
        grupoEtiqueta: 'Procedimiento',
        indicaciones: 'Procedimiento en clínica.',
      },
      {
        tratamiento: 'Matricectomía',
        tipo: 'SERVICIO',
        regla: 'ELEGIR_UNO',
        grupoSeleccion: 'G1',
        grupoEtiqueta: 'Procedimiento',
        indicaciones: 'Procedimiento en clínica. Garantía de por vida.',
      },
      {
        tratamiento: 'Ortonixia (Onyfix, hilos PTF, botones)',
        tipo: 'SERVICIO',
        regla: 'ELEGIR_UNO',
        grupoSeleccion: 'G1',
        grupoEtiqueta: 'Procedimiento',
        indicaciones: 'Alternativa al procedimiento quirúrgico, a criterio del médico.',
      },
      {
        tratamiento: 'Cefalexina 500 mg cápsula',
        tipo: 'MEDICAMENTO_RX',
        regla: 'ELEGIR_UNO',
        grupoSeleccion: 'G2',
        grupoEtiqueta: 'Antibiótico',
        formaFarmaceutica: 'cápsula',
        presentacion: '#15 cápsulas',
        dosis: '1 cápsula',
        via: 'oral',
        frecuencia: 'cada 8 horas',
        duracion: '5 días',
        indicaciones: '1 cápsula por vía oral cada 8 horas durante 5 días (#15).',
        buscarMedicamentoDci: 'cefalexina',
      },
      {
        tratamiento: 'Dicloxacilina, clindamicina o ciprofloxacino',
        tipo: 'MEDICAMENTO_RX',
        regla: 'ELEGIR_UNO',
        grupoSeleccion: 'G2',
        grupoEtiqueta: 'Antibiótico',
        formaFarmaceutica: 'cápsula',
        via: 'oral',
        indicaciones: 'Alternativas antibióticas. Posología a definir por el médico.',
      },
      {
        tratamiento: 'Ketorolaco 10 mg tableta',
        tipo: 'MEDICAMENTO_RX',
        regla: 'ELEGIR_UNO',
        grupoSeleccion: 'G3',
        grupoEtiqueta: 'Analgésico',
        formaFarmaceutica: 'tableta',
        presentacion: '#6 tabletas',
        dosis: '1 tableta',
        via: 'oral',
        frecuencia: 'cada 12 horas',
        duracion: '3 días',
        indicaciones: '1 tableta por vía oral cada 12 horas durante 3 días (#6).',
        buscarMedicamentoDci: 'ketorolaco',
      },
      {
        tratamiento: 'Paracetamol, ketoprofeno, naproxeno o ibuprofeno',
        tipo: 'MEDICAMENTO_OTC',
        regla: 'ELEGIR_UNO',
        grupoSeleccion: 'G3',
        grupoEtiqueta: 'Analgésico',
        formaFarmaceutica: 'tableta',
        via: 'oral',
        indicaciones: 'Alternativas de analgésico antiinflamatorio. Posología a definir por el médico.',
      },
      {
        tratamiento: 'Suero fisiológico 0,9 % (1000 cc)',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        formaFarmaceutica: 'solución',
        presentacion: '1000 cc',
        frecuencia: '1 vez al día',
        duracion: '7 días',
        indicaciones: '1 vez al día durante 7 días, para el aseo.',
      },
      {
        tratamiento: 'Clorhexidina 2 % solución (Hibiclen)',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        formaFarmaceutica: 'solución',
        marca: 'Hibiclen',
        indicaciones: 'Lavar la herida con la solución, introducirla en la herida, sobar y enjuagar con suero fisiológico.',
      },
      {
        tratamiento: 'Mupirocina 2 % ungüento',
        tipo: 'MEDICAMENTO_RX',
        regla: 'PREDETERMINADO',
        formaFarmaceutica: 'ungüento',
        via: 'tópica',
        frecuencia: '1 vez al día',
        duracion: '7 días',
        indicaciones: '1 vez al día durante 7 días, previo aseo.',
        buscarMedicamentoDci: 'mupirocina',
      },
      {
        tratamiento: 'Polysporin ungüento',
        tipo: 'MEDICAMENTO_OTC',
        regla: 'CONDICIONAL',
        formaFarmaceutica: 'ungüento',
        marca: 'Polysporin',
        via: 'tópica',
        indicaciones: 'Alternativa antibacteriana tópica. Posología a definir por el médico.',
      },
      {
        tratamiento: 'Gasas estériles #10 (4 paquetes) e Hypafix (1 rollo)',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        presentacion: '4 paquetes + 1 rollo',
        indicaciones: 'Cubrir y ocluir la herida.',
      },
      {
        tratamiento: 'Curaciones diarias',
        tipo: 'SERVICIO',
        regla: 'PREDETERMINADO',
        duracion: '7 días',
        indicaciones: '7 días en clínica, o 5 a 7 días en casa con kit de curaciones. Paso a paso: lavar con suero, desinfectar con clorhexidina con gasa, lavar de nuevo con suero y secar, aplicar mupirocina, cubrir con gasa estéril e Hypafix.',
      },
      {
        tratamiento: 'Curaciones interdiarias en el centro',
        tipo: 'SERVICIO',
        regla: 'CONDICIONAL',
        indicaciones: 'Después de una matricectomía.',
      },
    ],
  },
  {
    codigo: 'M21.5',
    descripcion: 'Pie en garra adquirido',
    categoria: 'Biomecánica y callosidades',
    items: ITEMS_CALLOSIDADES_GARRA,
  },
  {
    codigo: 'L84.0',
    descripcion: 'Callosidades y callos (heloma)',
    categoria: 'Biomecánica y callosidades',
    items: ITEMS_CALLOSIDADES_GARRA,
  },
  {
    codigo: 'M77.4',
    descripcion: 'Metatarsalgia (dolor plantar)',
    categoria: 'Dolor plantar',
    items: ITEMS_DOLOR_PLANTAR,
  },
  {
    codigo: 'M72.2',
    descripcion: 'Fascitis plantar',
    categoria: 'Dolor plantar',
    items: ITEMS_DOLOR_PLANTAR,
  },
  {
    codigo: 'M77.3',
    descripcion: 'Espolón calcáneo',
    categoria: 'Dolor plantar',
    items: ITEMS_DOLOR_PLANTAR,
  },
  {
    codigo: 'R61.0',
    descripcion: 'Hiperhidrosis',
    categoria: 'Trastornos de sudoración',
    items: [
      {
        tratamiento: 'Cloruro de aluminio hexahidratado 20 % solución',
        tipo: 'MEDICAMENTO_RX',
        regla: 'ELEGIR_UNO',
        grupoSeleccion: 'G1',
        grupoEtiqueta: 'Antitranspirante',
        formaFarmaceutica: 'solución',
        marca: 'Drysol',
        via: 'tópica',
        indicaciones: 'Aplicación nocturna, previo aseo y piel seca: 1.ª semana diario, 2.ª semana interdiario, desde la 3.ª semana 1 vez por semana.',
      },
      {
        tratamiento: 'Cloruro de aluminio hexahidratado 6,25 % + alcohol',
        tipo: 'MEDICAMENTO_RX',
        regla: 'ELEGIR_UNO',
        grupoSeleccion: 'G1',
        grupoEtiqueta: 'Antitranspirante',
        formaFarmaceutica: 'solución',
        marca: 'Xerac AC',
        via: 'tópica',
        indicaciones: 'Mismo esquema que Drysol: 1.ª semana diario, 2.ª interdiario, desde la 3.ª 1 vez por semana.',
      },
      {
        tratamiento: 'Clorhexidina 2 % solución (Hibiclen)',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        formaFarmaceutica: 'solución',
        marca: 'Hibiclen',
        frecuencia: 'diaria',
        indicaciones: 'Aseo diario: aplicar, frotar, dejar actuar 1 minuto, enjuagar con agua tibia y secar con papel toalla.',
      },
      {
        tratamiento: 'Kit Dr. Blue',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        marca: 'Dr. Blue',
        frecuencia: '1 vez por semana',
        indicaciones: 'Desinfección del calzado y plantillas.',
      },
    ],
  },
  {
    codigo: 'LB901',
    descripcion: 'Pie diabético',
    categoria: 'Pacientes de riesgo',
    items: [
      {
        tratamiento: 'Profilaxis mensual',
        tipo: 'SERVICIO',
        regla: 'PREDETERMINADO',
        frecuencia: '1 vez al mes',
        indicaciones: 'En clínica, 1 vez al mes (profilaxis preventiva en pie diabético).',
      },
      {
        tratamiento: 'Manejo multidisciplinario',
        tipo: 'SERVICIO',
        regla: 'PREDETERMINADO',
        indicaciones: 'Médicos y podólogos trabajando en equipo.',
      },
      {
        tratamiento: 'Curaciones diarias o interdiarias',
        tipo: 'SERVICIO',
        regla: 'PREDETERMINADO',
        indicaciones: 'Según el estado de la lesión.',
      },
      {
        tratamiento: 'Evaluación de baropodometría',
        tipo: 'SERVICIO',
        regla: 'PREDETERMINADO',
        indicaciones: 'Presión plantar para planificar la descarga.',
      },
      {
        tratamiento: 'Descarga con fieltro',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        indicaciones: 'Compensación para evitar presión sobre la herida.',
      },
      {
        tratamiento: 'Antibioticoterapia',
        tipo: 'MEDICAMENTO_RX',
        regla: 'CONDICIONAL',
        indicaciones: 'A criterio del médico, según infección.',
      },
      {
        tratamiento: 'Parches de regeneración de tejido',
        tipo: 'PRODUCTO',
        regla: 'CONDICIONAL',
        indicaciones: 'Si hay herida.',
      },
      {
        tratamiento: 'Ecografía Doppler / ozono',
        tipo: 'SERVICIO',
        regla: 'CONDICIONAL',
        indicaciones: 'A criterio del médico.',
      },
    ],
  },
  {
    codigo: 'LB902',
    descripcion: 'Profilaxis infantil',
    categoria: 'Preventivos',
    items: [
      {
        tratamiento: 'Corte adecuado de uñas',
        tipo: 'SERVICIO',
        regla: 'PREDETERMINADO',
        indicaciones: 'Realizado por la podóloga.',
      },
      {
        tratamiento: 'Consejería a padres',
        tipo: 'SERVICIO',
        regla: 'PREDETERMINADO',
        indicaciones: 'Indicaciones de cuidado en casa.',
      },
      {
        tratamiento: 'Prevención infantil',
        tipo: 'PRODUCTO',
        regla: 'PREDETERMINADO',
        indicaciones: 'Indicaciones preventivas para el niño.',
      },
      {
        tratamiento: 'Evaluación de baropodometría',
        tipo: 'SERVICIO',
        regla: 'CONDICIONAL',
        indicaciones: 'Desde los 3 años (misma regla que el resto de la baropodometría).',
      },
    ],
  },
];

/**
 * Registra una nueva versión de plantilla para un CIE-10 dentro de una transacción.
 * Guarda snapshot inmutable de todos los ítems activos vigentes en ese momento.
 */
export async function registrarVersionPlantilla(
  tx: Prisma.TransactionClient,
  p: { cie10Codigo: string; resumenCambio: string; usuarioId?: string | null; creadoEtiqueta?: string },
) {
  const [ult, activos] = await Promise.all([
    tx.plantillaDiagnosticoVersion.findFirst({
      where: { cie10Codigo: p.cie10Codigo },
      orderBy: { version: 'desc' },
      select: { version: true },
    }),
    tx.tratamientoDiagnostico.findMany({
      where: { cie10Codigo: p.cie10Codigo, activo: true },
      orderBy: [{ orden: 'asc' }, { tratamiento: 'asc' }],
      select: {
        id: true,
        orden: true,
        tratamiento: true,
        tipo: true,
        regla: true,
        grupoSeleccion: true,
        grupoEtiqueta: true,
        formaFarmaceutica: true,
        marca: true,
        presentacion: true,
        dosis: true,
        via: true,
        frecuencia: true,
        duracion: true,
        indicaciones: true,
        pendienteCodigo: true,
        pendienteNota: true,
        requiereMotivoAlElegir: true,
        esVarianteSinTratamiento: true,
      },
    }),
  ]);

  const etiqueta = p.creadoEtiqueta ?? (await etiquetaUsuario(tx, p.usuarioId ?? undefined));
  const version = (ult?.version ?? 0) + 1;

  return tx.plantillaDiagnosticoVersion.create({
    data: {
      cie10Codigo: p.cie10Codigo,
      version,
      resumenCambio: p.resumenCambio.slice(0, 300),
      snapshotItems: activos as unknown as Prisma.InputJsonValue,
      creadoPorUsuarioId: p.usuarioId ?? null,
      creadoEtiqueta: etiqueta,
    },
  });
}

/**
 * 17-dic-2026 (pedido de los médicos): estas opciones venían juntas en un solo ítem («Dicloxacilina, clindamicina o
 * ciprofloxacino») y así salían impresas. Se separan en una por producto, enlazadas al vademécum (de ahí sale la
 * posología sugerida, que el médico revisa). `medicamentoId`: si no existe en ese vademécum, queda sin enlace.
 */
export interface SeparacionPlantilla {
  codigoErp: string;
  nombreOriginal: string;
  opciones: { tratamiento: string; medicamentoId?: string; formaFarmaceutica?: string; indicaciones?: string }[];
}
export const SEPARACIONES_PLANTILLA: SeparacionPlantilla[] = [
  {
    codigoErp: 'STD:L60.0#3',
    nombreOriginal: 'Ortonixia (Onyfix, hilos PTF, botones)',
    opciones: [
      { tratamiento: 'Ortonixia con Onyfix', indicaciones: 'Procedimiento en clínica.' },
      { tratamiento: 'Ortonixia con hilos PTF', indicaciones: 'Procedimiento en clínica.' },
    ],
  },
  {
    codigoErp: 'STD:L60.0#5',
    nombreOriginal: 'Dicloxacilina, clindamicina o ciprofloxacino',
    opciones: [
      { tratamiento: 'Dicloxacilina 500 mg cápsula', medicamentoId: 'dicloxacilina-500-mg-capsula', formaFarmaceutica: 'cápsula' },
      { tratamiento: 'Clindamicina 300 mg cápsula', medicamentoId: 'clindamicina-300-mg-capsula', formaFarmaceutica: 'cápsula' },
      { tratamiento: 'Ciprofloxacino 500 mg tableta', medicamentoId: 'ciprofloxacino-500-mg-tableta', formaFarmaceutica: 'tableta' },
    ],
  },
  {
    codigoErp: 'STD:L60.0#7',
    nombreOriginal: 'Paracetamol, ketoprofeno, naproxeno o ibuprofeno',
    opciones: [
      { tratamiento: 'Paracetamol 500 mg tableta', medicamentoId: 'paracetamol-500-mg-tableta', formaFarmaceutica: 'tableta' },
      { tratamiento: 'Ketoprofeno' },
      { tratamiento: 'Naproxeno 550 mg tableta', medicamentoId: 'naproxeno-550-mg-tableta', formaFarmaceutica: 'tableta' },
      { tratamiento: 'Ibuprofeno 400 mg tableta', medicamentoId: 'ibuprofeno-400-mg-tableta', formaFarmaceutica: 'tableta' },
    ],
  },
];

/** Idempotente: solo actúa si el ítem junto sigue activo y con su nombre original (no pisa lo editado en «Gestionar»). */
async function separarOpcionesJuntas(): Promise<void> {
  const originales = await prisma.tratamientoDiagnostico.findMany({
    where: { activo: true, OR: SEPARACIONES_PLANTILLA.map((s) => ({ codigoErp: s.codigoErp, tratamiento: s.nombreOriginal })) },
  });
  if (!originales.length) return;
  const ids = SEPARACIONES_PLANTILLA.flatMap((s) => s.opciones.map((o) => o.medicamentoId)).filter((x): x is string => !!x);
  const existentes = new Set((await prisma.medicamento.findMany({ where: { id: { in: ids }, activo: true }, select: { id: true } })).map((m) => m.id));
  await prisma.$transaction(async (tx) => {
    const tocados = new Set<string>();
    for (const o of originales) {
      const sep = SEPARACIONES_PLANTILLA.find((s) => s.codigoErp === o.codigoErp)!;
      const nuevos = sep.opciones.map((op, i) => ({ op, codigoErp: `${sep.codigoErp}.${i + 1}` }));
      // Ya se separó antes (alguien reactivó el original a mano): se respeta.
      if (await tx.tratamientoDiagnostico.count({ where: { codigoErp: { in: nuevos.map((n) => n.codigoErp) } } })) continue;
      const u = await tx.tratamientoDiagnostico.updateMany({ where: { id: o.id, activo: true }, data: { activo: false } });
      if (u.count === 0) continue;
      for (const { op, codigoErp } of nuevos) {
        await tx.tratamientoDiagnostico.create({
          data: {
            cie10Codigo: o.cie10Codigo, codigoErp, orden: o.orden, tratamiento: op.tratamiento, tipo: o.tipo,
            regla: o.regla, grupoSeleccion: o.grupoSeleccion, grupoEtiqueta: o.grupoEtiqueta,
            formaFarmaceutica: op.formaFarmaceutica ?? null, via: o.via, indicaciones: op.indicaciones ?? null,
            medicamentoId: op.medicamentoId && existentes.has(op.medicamentoId) ? op.medicamentoId : null, activo: true,
          },
        });
      }
      tocados.add(o.cie10Codigo);
    }
    for (const cie10Codigo of tocados) {
      await registrarVersionPlantilla(tx, {
        cie10Codigo,
        resumenCambio: 'Opciones separadas por producto: ortonixia, antibióticos y analgésicos (pedido de los médicos, 17-dic-2026)',
        creadoEtiqueta: 'Ajuste del sistema',
      });
    }
  });
}

let inicializacionEnCurso: Promise<void> | null = null;

/**
 * Precarga idempotente de las plantillas estándar del documento (15/12/2026).
 * Solo inicializa un CIE-10 si aún NO tiene versión 1 en `plantillas_diagnostico_versiones`,
 * de modo que NUNCA sobrescribe cambios posteriores de Daniel o el Dr. Adrián.
 */
export function asegurarPlantillasEstandar(): Promise<void> {
  if (inicializacionEnCurso) return inicializacionEnCurso;
  inicializacionEnCurso = (async () => {
    try {
      const codigos = PLANTILLAS_ESTANDAR_SEMILLA.map((p) => p.codigo);
      const yaVersionados = new Set(
        (
          await prisma.plantillaDiagnosticoVersion.findMany({
            where: { cie10Codigo: { in: codigos } },
            distinct: ['cie10Codigo'],
            select: { cie10Codigo: true },
          })
        ).map((v) => v.cie10Codigo),
      );

      // 16-dic-2026: «Sin tratamiento oral» y etiquetas PEND-n fueron solo notas del borrador, no se muestran en el sistema.
      await prisma.tratamientoDiagnostico.updateMany({
        where: { esVarianteSinTratamiento: true, activo: true, codigoErp: { startsWith: 'STD:' } },
        data: { activo: false },
      });
      await prisma.tratamientoDiagnostico.updateMany({
        where: { pendienteCodigo: { not: null } },
        data: { pendienteCodigo: null, pendienteNota: null },
      });
      await prisma.cie10.updateMany({
        where: { codigo: 'LB901', descripcion: 'Pie diabético (código CIE-10 por confirmar)' },
        data: { descripcion: 'Pie diabético' },
      });

      const faltantes = PLANTILLAS_ESTANDAR_SEMILLA.filter((p) => !yaVersionados.has(p.codigo));
      if (!faltantes.length) { await separarOpcionesJuntas(); return; }

      // Precarga ligera de medicamentos activos para enlazar vademécum cuando coincida DCI + forma
      const meds = await prisma.medicamento.findMany({
        where: { activo: true },
        select: { id: true, dci: true, formaFarmaceutica: true, requiereReceta: true, esProducto: true },
      });
      const buscarMed = (dci?: string, forma?: string | null): string | null => {
        if (!dci) return null;
        const d = dci.toLowerCase();
        const f = (forma ?? '').toLowerCase();
        const exacto = meds.find(
          (m) => m.dci.toLowerCase().includes(d) && (!f || (m.formaFarmaceutica ?? '').toLowerCase().includes(f)),
        );
        return exacto?.id ?? meds.find((m) => m.dci.toLowerCase().includes(d))?.id ?? null;
      };

      for (const pl of faltantes) {
        await prisma.$transaction(async (tx) => {
          await tx.cie10.upsert({
            where: { codigo: pl.codigo },
            update: { activo: true, frecuente: true },
            create: {
              codigo: pl.codigo,
              descripcion: pl.descripcion,
              categoria: pl.categoria,
              activo: true,
              frecuente: true,
            },
          });

          // Desactivar filas heredadas del ERP solo al cargar v1 oficial (quedan en historial, nunca se borran)
          await tx.tratamientoDiagnostico.updateMany({
            where: {
              cie10Codigo: pl.codigo,
              activo: true,
              NOT: { codigoErp: { startsWith: 'STD:' } },
            },
            data: { activo: false },
          });

          let orden = 1;
          for (const it of pl.items) {
            const codigoErp = `STD:${pl.codigo}#${orden}`;
            const medicamentoId = buscarMed(it.buscarMedicamentoDci, it.formaFarmaceutica);
            await tx.tratamientoDiagnostico.upsert({
              where: { codigoErp },
              update: {
                orden,
                tratamiento: it.tratamiento,
                tipo: it.tipo,
                regla: it.regla,
                grupoSeleccion: it.grupoSeleccion ?? null,
                grupoEtiqueta: it.grupoEtiqueta ?? null,
                formaFarmaceutica: it.formaFarmaceutica ?? null,
                marca: it.marca ?? null,
                presentacion: it.presentacion ?? null,
                dosis: it.dosis ?? null,
                via: it.via ?? null,
                frecuencia: it.frecuencia ?? null,
                duracion: it.duracion ?? null,
                indicaciones: it.indicaciones ?? null,
                pendienteCodigo: it.pendienteCodigo ?? null,
                pendienteNota: it.pendienteNota ?? null,
                requiereMotivoAlElegir: !!it.requiereMotivoAlElegir,
                esVarianteSinTratamiento: !!it.esVarianteSinTratamiento,
                medicamentoId,
                activo: true,
              },
              create: {
                cie10Codigo: pl.codigo,
                codigoErp,
                orden,
                tratamiento: it.tratamiento,
                tipo: it.tipo,
                regla: it.regla,
                grupoSeleccion: it.grupoSeleccion ?? null,
                grupoEtiqueta: it.grupoEtiqueta ?? null,
                formaFarmaceutica: it.formaFarmaceutica ?? null,
                marca: it.marca ?? null,
                presentacion: it.presentacion ?? null,
                dosis: it.dosis ?? null,
                via: it.via ?? null,
                frecuencia: it.frecuencia ?? null,
                duracion: it.duracion ?? null,
                indicaciones: it.indicaciones ?? null,
                pendienteCodigo: it.pendienteCodigo ?? null,
                pendienteNota: it.pendienteNota ?? null,
                requiereMotivoAlElegir: !!it.requiereMotivoAlElegir,
                esVarianteSinTratamiento: !!it.esVarianteSinTratamiento,
                medicamentoId,
                activo: true,
              },
            });
            orden += 1;
          }

          await registrarVersionPlantilla(tx, {
            cie10Codigo: pl.codigo,
            resumenCambio: 'Carga inicial de plantilla estándar (Documento 15/12/2026)',
            creadoEtiqueta: 'Plantilla estándar inicial',
          });
        });
      }
      console.log(`[plantillas-receta] ${faltantes.length} plantilla(s) estándar inicializadas (v1).`);
      await separarOpcionesJuntas();
    } catch (err) {
      console.error('[plantillas-receta] Error inicializando plantillas estándar:', err);
      inicializacionEnCurso = null; // permitir reintento
    }
  })();
  return inicializacionEnCurso;
}
