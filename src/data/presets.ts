import type { FarmCycle } from '../types/agri';

export interface CommodityPreset {
  id: string;
  label: string;
  subtitle: string;
  cycle: Omit<FarmCycle, 'id' | 'created_at' | 'user_id'>;
}

export const COMMODITY_PRESETS: CommodityPreset[] = [
  {
    id: 'cabai-merah-rantai',
    label: 'Cabai Merah Keriting (1 Rantai / 400 m²)',
    subtitle: '90 Hari Tanam · Bedengan & Mulsa',
    cycle: {
      commodity_name: 'Cabai Merah Keriting',
      land_area: 1,
      land_unit: 'rantai',
      planting_days: 90,
      target_yield_kg: 480,
      target_price_per_kg: 28000,
      fixed_costs: [
        { id: 'fc-cabai-1', item_name: 'Sewa Lahan Sawah / Kebun (1 Musim)', amount: 850000 },
        { id: 'fc-cabai-2', item_name: 'Mulsa Plastik Hitam Perak & Ajir Bambu', amount: 1150000 },
        { id: 'fc-cabai-3', item_name: 'Penyusutan Sprayer & Peralatan Olah Tanah', amount: 350000 },
      ],
      variable_costs: [
        {
          id: 'vc-cabai-1',
          category: 'Benih/Bibit',
          item_name: 'Bibit Cabai Keriting Hibrida (Siap Tanam)',
          quantity: 1200,
          unit: 'unit',
          unit_price: 750,
        },
        {
          id: 'vc-cabai-2',
          category: 'Pupuk',
          item_name: 'Pupuk Kandang Matang + Dolomit Dasar',
          quantity: 12,
          unit: 'sak',
          unit_price: 45000,
        },
        {
          id: 'vc-cabai-3',
          category: 'Pupuk',
          item_name: 'NPK 16-16-16 & KNO3 Susulan',
          quantity: 60,
          unit: 'kg',
          unit_price: 18500,
        },
        {
          id: 'vc-cabai-4',
          category: 'Pestisida/Herbisida',
          item_name: 'Fungisida, Insektisida & Perekat Daun',
          quantity: 1,
          unit: 'paket',
          unit_price: 920000,
        },
        {
          id: 'vc-cabai-5',
          category: 'Tenaga Kerja',
          item_name: 'Olah Bedengan, Pemasangan Mulsa & Tanam',
          quantity: 14,
          unit: 'HOK',
          unit_price: 110000,
        },
        {
          id: 'vc-cabai-6',
          category: 'Tenaga Kerja',
          item_name: 'Pemeliharaan, Semprot & Panen Bertahap',
          quantity: 18,
          unit: 'HOK',
          unit_price: 100000,
        },
        {
          id: 'vc-cabai-7',
          category: 'Operasional/Angkut',
          item_name: 'Karung Jaring & Angkut Hasil ke Pengepul',
          quantity: 1,
          unit: 'paket',
          unit_price: 420000,
        },
      ],
    },
  },
  {
    id: 'padi-sawah-ha',
    label: 'Padi Sawah (1 Hektare / 10.000 m²)',
    subtitle: '115 Hari Tanam · Gabah Kering Panen',
    cycle: {
      commodity_name: 'Padi Sawah Varietas Unggul (Inpari 32)',
      land_area: 1,
      land_unit: 'ha',
      planting_days: 115,
      target_yield_kg: 6200,
      target_price_per_kg: 5800,
      fixed_costs: [
        { id: 'fc-padi-1', item_name: 'Sewa Lahan Sawah Irigasi Teknis (1 Musim)', amount: 5500000 },
        { id: 'fc-padi-2', item_name: 'Iuran P3A / Pengairan & Penyusutan Alat', amount: 650000 },
      ],
      variable_costs: [
        {
          id: 'vc-padi-1',
          category: 'Benih/Bibit',
          item_name: 'Benih Padi Label Biru (Inpari 32)',
          quantity: 35,
          unit: 'kg',
          unit_price: 16000,
        },
        {
          id: 'vc-padi-2',
          category: 'Pupuk',
          item_name: 'Pupuk Urea & NPK Phonska (Subsidi + Non-Subsidi)',
          quantity: 11,
          unit: 'sak',
          unit_price: 245000,
        },
        {
          id: 'vc-padi-3',
          category: 'Pestisida/Herbisida',
          item_name: 'Herbisida Pra-Tumbuh & Pengendali Wereng/Sundep',
          quantity: 1,
          unit: 'paket',
          unit_price: 1650000,
        },
        {
          id: 'vc-padi-4',
          category: 'Tenaga Kerja',
          item_name: 'Bajak Traktor & Garu Lahan',
          quantity: 1,
          unit: 'paket',
          unit_price: 2400000,
        },
        {
          id: 'vc-padi-5',
          category: 'Tenaga Kerja',
          item_name: 'Persemaian, Tanam Pindah & Penyiangan',
          quantity: 36,
          unit: 'HOK',
          unit_price: 110000,
        },
        {
          id: 'vc-padi-6',
          category: 'Tenaga Kerja',
          item_name: 'Panen Combine Harvester / Derep',
          quantity: 1,
          unit: 'paket',
          unit_price: 3200000,
        },
        {
          id: 'vc-padi-7',
          category: 'Operasional/Angkut',
          item_name: 'Karung Gabah & Langsir Hasil Panen',
          quantity: 1,
          unit: 'paket',
          unit_price: 950000,
        },
      ],
    },
  },
  {
    id: 'jagung-hibrida-setengah-ha',
    label: 'Jagung Hibrida (0,5 Hektare / 5.000 m²)',
    subtitle: '100 Hari Tanam · Pipil Kering',
    cycle: {
      commodity_name: 'Jagung Hibrida Pakan',
      land_area: 0.5,
      land_unit: 'ha',
      planting_days: 100,
      target_yield_kg: 4100,
      target_price_per_kg: 4900,
      fixed_costs: [
        { id: 'fc-jagung-1', item_name: 'Sewa Lahan Tegalan / Tadah Hujan (1 Musim)', amount: 2200000 },
        { id: 'fc-jagung-2', item_name: 'Penyusutan Tugal & Sprayer', amount: 300000 },
      ],
      variable_costs: [
        {
          id: 'vc-jagung-1',
          category: 'Benih/Bibit',
          item_name: 'Benih Jagung Hibrida Unggul',
          quantity: 10,
          unit: 'kg',
          unit_price: 125000,
        },
        {
          id: 'vc-jagung-2',
          category: 'Pupuk',
          item_name: 'NPK Phonska & Urea (Pemupukan I & II)',
          quantity: 6,
          unit: 'sak',
          unit_price: 260000,
        },
        {
          id: 'vc-jagung-3',
          category: 'Pestisida/Herbisida',
          item_name: 'Herbisida Selektif & Insektisida Ulat Grayak',
          quantity: 4,
          unit: 'liter',
          unit_price: 185000,
        },
        {
          id: 'vc-jagung-4',
          category: 'Tenaga Kerja',
          item_name: 'Olah Tanah, Tanam Tugal & Pemupukan',
          quantity: 22,
          unit: 'HOK',
          unit_price: 105000,
        },
        {
          id: 'vc-jagung-5',
          category: 'Tenaga Kerja',
          item_name: 'Panen & Jasa Pemipilan Jagung',
          quantity: 1,
          unit: 'paket',
          unit_price: 1650000,
        },
        {
          id: 'vc-jagung-6',
          category: 'Operasional/Angkut',
          item_name: 'Karung, Jemur & Angkut ke Gudang',
          quantity: 1,
          unit: 'paket',
          unit_price: 680000,
        },
      ],
    },
  },
];

export function createCycleFromPreset(presetId: string): FarmCycle {
  const preset = COMMODITY_PRESETS.find((p) => p.id === presetId) ?? COMMODITY_PRESETS[0];
  const now = new Date().toISOString();
  return {
    id: `cycle-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...preset.cycle,
    fixed_costs: preset.cycle.fixed_costs.map((item, idx) => ({
      ...item,
      id: `fc-${Date.now()}-${idx}`,
    })),
    variable_costs: preset.cycle.variable_costs.map((item, idx) => ({
      ...item,
      id: `vc-${Date.now()}-${idx}`,
    })),
    created_at: now,
    updated_at: now,
  };
}

export function createEmptyCycle(): FarmCycle {
  const now = new Date().toISOString();
  return {
    id: `cycle-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    commodity_name: '',
    land_area: null,
    land_unit: 'ha',
    planting_days: null,
    target_yield_kg: null,
    target_price_per_kg: null,
    fixed_costs: [
      {
        id: `fc-${Date.now()}-0`,
        item_name: '',
        amount: null,
      },
    ],
    variable_costs: [
      {
        id: `vc-${Date.now()}-0`,
        category: 'Benih/Bibit',
        item_name: '',
        quantity: null,
        unit: 'kg',
        unit_price: null,
      },
    ],
    created_at: now,
    updated_at: now,
  };
}
