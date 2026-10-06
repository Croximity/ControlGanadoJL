export const PROPOSITOS = {
  horro: { label: 'Horro', color: '#8a6d3b', bg: '#f3e9d2' },
  engorde: { label: 'Engorde', color: '#a0442b', bg: '#f7dfd6' },
  leche: { label: 'Leche', color: '#2b6ca0', bg: '#dceaf7' },
  cria: { label: 'Cría', color: '#5a7d2b', bg: '#e5f0d6' },
  semental: { label: 'Semental', color: '#6b3fa0', bg: '#ebe0f7' },
  otro: { label: 'Otro', color: '#555', bg: '#e8e8e8' },
};

export const ESTATUS = {
  activo: { label: 'Activo', color: '#2f7d3a', bg: '#dff0e1' },
  vendido: { label: 'Vendido', color: '#7a5b00', bg: '#fbefc8' },
  muerto: { label: 'Muerto', color: '#7d2f2f', bg: '#f3d9d9' },
};

export const SEXOS = {
  hembra: { label: 'Hembra', icon: '♀' },
  macho: { label: 'Macho', icon: '♂' },
};

export const PROVENIENCIAS = {
  criollo: 'Criollo (nacido en el rancho)',
  comprado: 'Comprado',
};

export const TIPOS_TRATAMIENTO = {
  desparasitacion: { label: 'Desparasitación', icon: '🪱', color: '#8a5a2b', bg: '#f3e5d6' },
  vitaminacion: { label: 'Vitaminación', icon: '💊', color: '#2b7d6b', bg: '#d6f0ea' },
  vacuna: { label: 'Vacuna', icon: '💉', color: '#2b4f8a', bg: '#d9e3f5' },
  otro: { label: 'Otro', icon: '🩺', color: '#555', bg: '#e8e8e8' },
};

export const VIAS = ['Subcutánea', 'Intramuscular', 'Oral', 'Pour-on (dorsal)', 'Intravenosa', 'Otra'];

export const RAZAS_SUGERIDAS = [
  'Angus', 'Beefmaster', 'Brahman', 'Brangus', 'Charolais', 'Cebú', 'Gyr', 'Guzerat',
  'Holstein', 'Jersey', 'Limousin', 'Nelore', 'Pardo Suizo', 'Simmental', 'Simbrah',
  'Suizo Americano', 'Hereford', 'Indobrasil', 'Sardo Negro', 'Criollo', 'Cruza',
  'Gyr Lechero', 'Senepol', 'Wagyu', 'Belga Azul', 'Girolando',
];

// Ubicaciones / Potreros comunes predeterminados para ganadería en Honduras
export const UBICACIONES_SUGERIDAS = [
  'Potrero Principal',
  'Potrero La Vega',
  'Potrero El Cerro',
  'Potrero La Ceiba',
  'Potrero San José',
  'Corral de Manejo',
  'Maternidad / Paridero',
  'Área de Engorde',
  'Corral de Ordeño',
  'Cuarentena',
];

// Productos veterinarios comunes por tipo
export const PRODUCTOS_SUGERIDOS_POR_TIPO = {
  desparasitacion: [
    'Ivermectina 1%',
    'Ivermectina 3.15%',
    'Albendazol 10%',
    'Fenbendazol',
    'Levamisol 12%',
    'Closantel 5%',
    'Doramectina (Dectomax)',
    'Eprinomectina',
  ],
  vitaminacion: [
    'Complejo ADE + B12',
    'Vitamina ADE Fuerte',
    'Catosal con B12',
    'Modivitasan',
    'Calcio con Fósforo y Magnesio',
    'Aminoácidos Vitamínicos',
    'Hematofos B12',
  ],
  vacuna: [
    'Vacuna Clostridial 8 Vías (Mancha/Gangrena)',
    'Vacuna Clostridial 10 Vías',
    'Vacuna Triple Bovina (Derriengue/Rabia)',
    'Vacuna Ántrax (Carbunco)',
    'Vacuna Brucelosis (Cepa 19 / RB51)',
    'Vacuna Neumoenteritis',
    'Vacuna Leptospirosis',
  ],
  otro: [
    'Oxitetraciclina L.A.',
    'Penicilina Estreptomicina',
    'Flunixin Meglumine',
    'Dexametasona',
    'Curabichera / Cicatrizante en Spray',
  ],
};

// Días de anticipación para avisar de próximas aplicaciones
export const DIAS_AVISO = 15;
