import {
  EkspedisiSuratKeluar,
  MetodeEkspedisiSurat,
  StatusEkspedisiSurat,
} from "./database.types";
import { supabase, isSupabaseConfigured } from "./supabaseClient";

export const EKSPEDISI_SK_CLOUD_ROW_ID = "ekspedisi-surat-keluar-cloud-data";
export const EKSPEDISI_SK_CLOUD_KODE = "EKSPEDISI_SK_SYNC";
const LOCAL_EKSPEDISI_KEY = "sigap_smk_ekspedisi_sk";

export function generateEkspedisiToken(): string {
  return Math.random().toString(36).substring(2, 10) + Date.now().toString(36).slice(-4);
}

export function generateEkspedisiPublicUrl(
  suratId: string,
  token?: string,
  baseOrigin?: string
): string {
  const host =
    baseOrigin ||
    (typeof window !== "undefined" ? window.location.origin : "https://sigap-smk.vercel.app");
  return `${host}/ekspedisi/${suratId}${token ? `?t=${encodeURIComponent(token)}` : ""}`;
}

export function getStatusEkspedisiBadge(status?: StatusEkspedisiSurat) {
  switch (status) {
    case "diterima":
      return {
        label: "Diterima & Terkonfirmasi",
        shortLabel: "Diterima",
        color: "bg-emerald-100 text-emerald-800 border-emerald-300",
      };
    case "dibaca":
      return {
        label: "Sudah Dibuka / Dibaca",
        shortLabel: "Dibaca",
        color: "bg-sky-100 text-sky-800 border-sky-300",
      };
    case "dikirim":
      return {
        label: "Dikirim (Menunggu Baca)",
        shortLabel: "Dikirim",
        color: "bg-amber-100 text-amber-800 border-amber-300",
      };
    case "belum_dikirim":
    default:
      return {
        label: "Belum Dikirim",
        shortLabel: "Belum Dikirim",
        color: "bg-slate-100 text-slate-600 border-slate-200",
      };
  }
}

export function getMetodeEkspedisiLabel(metode?: MetodeEkspedisiSurat | string): string {
  switch (metode) {
    case "whatsapp_link":
      return "WhatsApp & Tautan Ekspedisi";
    case "antar_fisik":
      return "Antar Langsung / Kurir Fisik";
    case "email":
      return "Email / Surat Elektronik";
    case "pos_kurir":
      return "Pos / Ekspedisi Luar";
    default:
      return "-";
  }
}

function readLocalEkspedisiMap(): Record<string, EkspedisiSuratKeluar> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_EKSPEDISI_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalEkspedisiMap(map: Record<string, EkspedisiSuratKeluar>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_EKSPEDISI_KEY, JSON.stringify(map));
  } catch {
    // Strip heavy base64 images from localStorage cache if quota tight; Supabase holds full data
    try {
      const slim: Record<string, EkspedisiSuratKeluar> = {};
      Object.entries(map).forEach(([k, v]) => {
        slim[k] = {
          ...v,
          foto_bukti_url: v.foto_bukti_url && v.foto_bukti_url.startsWith("data:") ? "" : v.foto_bukti_url,
          paraf_penerima_url:
            v.paraf_penerima_url && v.paraf_penerima_url.length > 50000 ? "" : v.paraf_penerima_url,
        };
      });
      localStorage.setItem(LOCAL_EKSPEDISI_KEY, JSON.stringify(slim));
    } catch {
      // ignore
    }
  }
}

export async function getEkspedisiMap(): Promise<Record<string, EkspedisiSuratKeluar>> {
  const localMap = readLocalEkspedisiMap();

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from("master_perspektif")
        .select("deskripsi")
        .eq("id", EKSPEDISI_SK_CLOUD_ROW_ID)
        .maybeSingle();

      if (!error && data?.deskripsi) {
        const parsed = JSON.parse(data.deskripsi);
        if (parsed && parsed.records && typeof parsed.records === "object") {
          const merged: Record<string, EkspedisiSuratKeluar> = {
            ...localMap,
            ...parsed.records,
          };
          writeLocalEkspedisiMap(merged);
          return merged;
        }
      }
    } catch (err) {
      console.warn("Gagal mengambil data ekspedisi surat keluar dari cloud:", err);
    }
  }

  return localMap;
}

export async function saveEkspedisiRecord(
  suratId: string,
  record: EkspedisiSuratKeluar
): Promise<Record<string, EkspedisiSuratKeluar>> {
  const localMap = readLocalEkspedisiMap();
  let cloudRecords: Record<string, EkspedisiSuratKeluar> = {};

  if (isSupabaseConfigured && supabase) {
    try {
      const { data } = await supabase
        .from("master_perspektif")
        .select("deskripsi")
        .eq("id", EKSPEDISI_SK_CLOUD_ROW_ID)
        .maybeSingle();

      if (data?.deskripsi) {
        const parsed = JSON.parse(data.deskripsi);
        if (parsed && parsed.records && typeof parsed.records === "object") {
          cloudRecords = parsed.records;
        }
      }
    } catch {
      // ignore
    }
  }

  const mergedMap: Record<string, EkspedisiSuratKeluar> = {
    ...localMap,
    ...cloudRecords,
    [suratId]: record,
  };

  writeLocalEkspedisiMap(mergedMap);

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from("master_perspektif").upsert({
        id: EKSPEDISI_SK_CLOUD_ROW_ID,
        kode: EKSPEDISI_SK_CLOUD_KODE,
        nama: "Cloud Sync Buku Ekspedisi Surat Keluar",
        deskripsi: JSON.stringify({
          records: mergedMap,
          updatedAt: new Date().toISOString(),
        }),
        is_active: false,
      });
    } catch (err) {
      console.warn("Gagal menyimpan data ekspedisi ke Supabase:", err);
    }
  }

  return mergedMap;
}

export async function markEkspedisiSent(
  suratId: string,
  opts: { metode: MetodeEkspedisiSurat; dikirimOleh?: string; existing?: EkspedisiSuratKeluar }
): Promise<EkspedisiSuratKeluar> {
  const map = await getEkspedisiMap();
  const prev = map[suratId] || opts.existing || { status: "belum_dikirim" };
  const token = prev.token || generateEkspedisiToken();

  // Do not downgrade status if recipient already read or confirmed receipt
  const nextStatus: StatusEkspedisiSurat =
    prev.status === "diterima" || prev.status === "dibaca" ? prev.status : "dikirim";

  const updated: EkspedisiSuratKeluar = {
    ...prev,
    token,
    status: nextStatus,
    metode: opts.metode,
    dikirim_at: prev.dikirim_at || new Date().toISOString(),
    dikirim_oleh: opts.dikirimOleh || prev.dikirim_oleh,
  };

  await saveEkspedisiRecord(suratId, updated);
  return updated;
}

export async function recordPublicEkspedisiOpened(
  suratId: string
): Promise<EkspedisiSuratKeluar> {
  const map = await getEkspedisiMap();
  const prev = map[suratId] || { status: "dikirim" };

  const nextStatus: StatusEkspedisiSurat =
    prev.status === "diterima" ? "diterima" : "dibaca";

  const updated: EkspedisiSuratKeluar = {
    ...prev,
    status: nextStatus,
    metode: prev.metode || "whatsapp_link",
    dibuka_at: prev.dibuka_at || new Date().toISOString(),
    jumlah_dibuka: (prev.jumlah_dibuka || 0) + 1,
  };

  await saveEkspedisiRecord(suratId, updated);
  return updated;
}

export async function confirmPublicEkspedisiReceived(
  suratId: string,
  payload: {
    nama_penerima: string;
    jabatan_penerima?: string;
    paraf_penerima_url?: string;
    catatan?: string;
  }
): Promise<EkspedisiSuratKeluar> {
  const map = await getEkspedisiMap();
  const prev = map[suratId] || { status: "dibaca" };
  const nowIso = new Date().toISOString();

  const updated: EkspedisiSuratKeluar = {
    ...prev,
    status: "diterima",
    metode: prev.metode || "whatsapp_link",
    dibuka_at: prev.dibuka_at || nowIso,
    diterima_at: nowIso,
    nama_penerima: payload.nama_penerima.trim(),
    jabatan_penerima: payload.jabatan_penerima?.trim() || undefined,
    paraf_penerima_url: payload.paraf_penerima_url || prev.paraf_penerima_url,
    catatan: payload.catatan?.trim() || prev.catatan,
  };

  await saveEkspedisiRecord(suratId, updated);
  return updated;
}
