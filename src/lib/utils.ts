import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  BidangStruktural,
  TingkatUrgensi,
  StatusSuratKeluar,
  StatusDisposisi,
  StatusRKT,
  StatusKetercapaian,
  JenisSuratKeluar,
  KodeKlasifikasiSurat,
} from "./database.types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getBulanRomawi(monthIndex1to12: number): string {
  const romanMonths = [
    "I", "II", "III", "IV", "V", "VI",
    "VII", "VIII", "IX", "X", "XI", "XII"
  ];
  return romanMonths[monthIndex1to12 - 1] || "I";
}

export function formatIndonesianDate(dateStr: string | Date, withDay = false): string {
  try {
    const d = typeof dateStr === "string" ? new Date(dateStr) : dateStr;
    if (isNaN(d.getTime())) return String(dateStr);
    
    const options: Intl.DateTimeFormatOptions = {
      day: "numeric",
      month: "long",
      year: "numeric",
      ...(withDay ? { weekday: "long" } : {}),
    };
    return new Intl.DateTimeFormat("id-ID", options).format(d);
  } catch {
    return String(dateStr);
  }
}

export function formatIndonesianDateTime(dateStr: string | Date): string {
  try {
    const d = typeof dateStr === "string" ? new Date(dateStr) : dateStr;
    if (isNaN(d.getTime())) return String(dateStr);
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return String(dateStr);
  }
}

export interface KodeKlasifikasiOption {
  kode: KodeKlasifikasiSurat;
  nama: string;
  deskripsi: string;
}

export const KODE_KLASIFIKASI_OPTIONS: KodeKlasifikasiOption[] = [
  {
    kode: "000",
    nama: "Umum & Ketatausahaan",
    deskripsi: "Undangan rapat umum/komite, edaran umum, MoU DUDI, peminjaman sarana",
  },
  {
    kode: "400",
    nama: "Pendidikan & Kesiswaan",
    deskripsi: "Surat keterangan aktif, mutasi siswa, PKL/Prakerin, UKK, SKL, lomba, kurikulum, sarpras",
  },
  {
    kode: "800",
    nama: "Kepegawaian / PTK",
    deskripsi: "Surat Tugas guru/staf, SK pembagian tugas, SK panitia, cuti, SPPD",
  },
  {
    kode: "900",
    nama: "Keuangan",
    deskripsi: "Administrasi dana BOS, pengajuan anggaran, LPJ keuangan",
  },
];

export function getKodeKlasifikasiInfo(kode?: string): KodeKlasifikasiOption | undefined {
  if (!kode) return undefined;
  return KODE_KLASIFIKASI_OPTIONS.find((item) => item.kode === kode.trim());
}

export function extractKodeKlasifikasiFromNomor(nomorSurat?: string): KodeKlasifikasiSurat | undefined {
  if (!nomorSurat) return undefined;
  const match = nomorSurat.trim().match(/^(000|400|800|900)\/\d{1,4}\/SMK-BAYHI/i);
  return match ? (match[1] as KodeKlasifikasiSurat) : undefined;
}

export function extractNoUrutFromNomor(nomorSurat?: string): number | null {
  if (!nomorSurat) return null;
  const trimmed = nomorSurat.trim();
  const newFormatMatch = trimmed.match(/^(?:000|400|800|900)\/(\d{1,4})\//);
  if (newFormatMatch) {
    const parsed = parseInt(newFormatMatch[1], 10);
    return isNaN(parsed) ? null : parsed;
  }
  const oldFormatMatch = trimmed.match(/^(\d{1,4})\//);
  if (oldFormatMatch) {
    const parsed = parseInt(oldFormatMatch[1], 10);
    return isNaN(parsed) ? null : parsed;
  }
  return null;
}

export function suggestKodeKlasifikasi(templateId?: string, jenisSurat?: string): KodeKlasifikasiSurat {
  if (templateId) {
    if (
      templateId === "surat-tugas-guru" ||
      templateId === "surat-tugas-sppd-resmi" ||
      templateId === "sk-tim-supervisi" ||
      templateId === "surat-peringatan-presensi-guru"
    ) {
      return "800";
    }
    if (templateId === "permohonan-biaya-catering-pkl" || templateId === "surat-kuasa-bank-jatim") {
      return "900";
    }
    if (
      templateId === "undangan-pembekalan-pkl" ||
      templateId === "permohonan-outing-class" ||
      templateId === "rekomendasi-siswa-kolektif" ||
      templateId === "keterangan-siswa-eligible" ||
      templateId === "keterangan-beasiswa-spp" ||
      templateId === "surat-pengantar-cabdin" ||
      templateId === "keterangan-mutasi-keluar-cabdin"
    ) {
      return "400";
    }
    if (templateId === "permohonan-ruang-laptop-blk" || templateId === "surat-kosong") {
      return "000";
    }
  }

  switch (jenisSurat) {
    case "surat_tugas":
    case "surat_keputusan":
    case "surat_peringatan":
      return "800";
    case "surat_keterangan":
    case "surat_rekomendasi":
    case "surat_pengantar":
      return "400";
    default:
      return "000";
  }
}

export function generateNomorSurat(
  noUrut: number,
  date: Date = new Date(),
  kodeKlasifikasi: KodeKlasifikasiSurat | string = "000"
): string {
  const pad = String(noUrut).padStart(3, "0");
  const romawi = getBulanRomawi(date.getMonth() + 1);
  const tahun = date.getFullYear();
  const kode = (kodeKlasifikasi || "000").trim();
  return `${kode}/${pad}/SMK-BAYHI/${romawi}/${tahun}`;
}

export function getBidangLabel(bidang?: BidangStruktural | string): string {
  switch (bidang) {
    case "wakasek":
    case "wakil_kepala_sekolah":
      return "Wakil Kepala Sekolah";
    case "kurikulum":
      return "Kurikulum & Akademik";
    case "kesiswaan":
      return "Kesiswaan & Karakter";
    case "sarpras":
      return "Sarana, Prasarana & TI";
    case "humas_bkk":
      return "Humas & Hubungan Industri (BKK)";
    default:
      return bidang ? String(bidang) : "Umum";
  }
}

export function getBidangBadgeColor(bidang?: BidangStruktural | string): string {
  switch (bidang) {
    case "wakasek":
    case "wakil_kepala_sekolah":
      return "bg-indigo-100 text-indigo-800 border-indigo-200";
    case "kurikulum":
      return "bg-blue-100 text-blue-800 border-blue-200";
    case "kesiswaan":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "sarpras":
      return "bg-purple-100 text-purple-800 border-purple-200";
    case "humas_bkk":
      return "bg-amber-100 text-amber-800 border-amber-200";
    default:
      return "bg-slate-100 text-slate-800 border-slate-200";
  }
}

export function getUrgensiBadge(urgensi: TingkatUrgensi) {
  switch (urgensi) {
    case "rahasia":
      return { label: "Rahasia", color: "bg-red-100 text-red-800 border-red-200" };
    case "segera":
      return { label: "Segera", color: "bg-amber-100 text-amber-800 border-amber-200" };
    case "penting":
      return { label: "Penting", color: "bg-blue-100 text-blue-800 border-blue-200" };
    case "biasa":
    default:
      return { label: "Biasa", color: "bg-slate-100 text-slate-700 border-slate-200" };
  }
}

export function getJenisSuratKeluarLabel(jenis: JenisSuratKeluar | string): string {
  switch (jenis) {
    case "surat_tugas": return "Surat Tugas";
    case "surat_undangan": return "Surat Undangan";
    case "surat_keterangan": return "Surat Keterangan";
    case "surat_edaran": return "Surat Edaran";
    case "surat_rekomendasi": return "Surat Rekomendasi";
    case "surat_pengantar": return "Surat Pengantar";
    case "surat_permohonan": return "Surat Permohonan";
    case "surat_kuasa": return "Surat Kuasa";
    case "surat_peringatan": return "Surat Peringatan";
    case "surat_keputusan": return "Surat Keputusan (SK)";
    default: return "Surat Keluar";
  }
}

export function getStatusSuratKeluarBadge(status: StatusSuratKeluar) {
  switch (status) {
    case "disetujui":
      return { label: "Disetujui & Bertanda Tangan", color: "bg-emerald-100 text-emerald-800 border-emerald-300" };
    case "menunggu_persetujuan":
      return { label: "Menunggu Persetujuan", color: "bg-amber-100 text-amber-800 border-amber-300" };
    case "ditolak":
      return { label: "Ditolak / Revisi", color: "bg-rose-100 text-rose-800 border-rose-300" };
    case "draft":
    default:
      return { label: "Draf", color: "bg-slate-100 text-slate-700 border-slate-300" };
  }
}

export function getStatusDisposisiBadge(status: StatusDisposisi) {
  switch (status) {
    case "selesai":
      return { label: "Selesai Ditindaklanjuti", color: "bg-emerald-100 text-emerald-800 border-emerald-300" };
    case "proses":
      return { label: "Sedang Diproses", color: "bg-sky-100 text-sky-800 border-sky-300" };
    case "menunggu":
    default:
      return { label: "Menunggu Tindak Lanjut", color: "bg-amber-100 text-amber-800 border-amber-300" };
  }
}

export function getStatusRKTBadge(status: StatusRKT) {
  switch (status) {
    case "disetujui":
      return { label: "Disetujui", color: "bg-emerald-100 text-emerald-800 border-emerald-300" };
    case "ditolak":
      return { label: "Ditolak (Perlu Revisi)", color: "bg-rose-100 text-rose-800 border-rose-300" };
    case "menunggu_persetujuan":
    default:
      return { label: "Menunggu Review", color: "bg-amber-100 text-amber-800 border-amber-300" };
  }
}

export function getStatusKetercapaianBadge(status: StatusKetercapaian) {
  switch (status) {
    case "selesai":
      return { label: "Selesai 100%", color: "bg-emerald-100 text-emerald-800 border-emerald-300" };
    case "dalam_proses":
      return { label: "Dalam Proses", color: "bg-blue-100 text-blue-800 border-blue-300" };
    case "tertunda":
    default:
      return { label: "Tertunda", color: "bg-rose-100 text-rose-800 border-rose-300" };
  }
}

export function createWhatsAppDispositionLink({
  phone,
  penerimaNama,
  nomorSurat,
  pengirim,
  perihal,
  instruksi,
  catatan,
  deadline,
  disposisiId,
  baseUrl,
}: {
  phone?: string;
  penerimaNama?: string;
  nomorSurat?: string;
  pengirim?: string;
  perihal?: string;
  instruksi?: string;
  catatan?: string;
  deadline?: string;
  disposisiId?: string;
  baseUrl?: string;
}): string {
  // Normalize Indonesian phone: 0812... -> 62812...
  let rawPhone = phone || "";
  let cleanPhone = rawPhone.replace(/\D/g, "");
  if (cleanPhone.startsWith("0")) {
    cleanPhone = "62" + cleanPhone.slice(1);
  }
  if (!cleanPhone) {
    cleanPhone = "6285646682246";
  }

  const host = baseUrl || (typeof window !== "undefined" ? window.location.origin : "http://localhost:3000");
  const magicLink = `${host}/disposisi/${disposisiId || ""}`;

  const message = `*🔔 NOTIFIKASI DISPOSISI SURAT - SIGAP SMK BAYT AL-HIKMAH*
----------------------------------------
Kepada Yth. *${penerimaNama || "Bapak/Ibu Guru"}*,

Anda telah menerima disposisi surat dinas dengan rincian berikut:

📄 *No. Surat:* ${nomorSurat || "-"}
🏢 *Pengirim:* ${pengirim || "-"}
📌 *Perihal:* ${perihal || "-"}
🎯 *Instruksi Kepala Sekolah:* ${instruksi || "-"}
${catatan ? `📝 *Catatan Khusus:* ${catatan}\n` : ""}⏳ *Batas Waktu (Deadline):* ${deadline ? formatIndonesianDate(deadline) : "-"}

Silakan klik tautan di bawah ini untuk membuka detail surat dan memperbarui status tindak lanjut:
🔗 *Tautan Surat / Disposisi:*
${magicLink}

_Pesan otomatis dikirim melalui Sistem Informasi Gerak Cepat & Administrasi Terpadu (SIGAP-SMK)_`;

  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function openPdfInNewTab(url: string) {
  if (!url) return;
  if (typeof window === "undefined") return;

  if (url.startsWith("data:")) {
    try {
      const arr = url.split(",");
      const mimeMatch = arr[0].match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : "application/pdf";
      const bstr = atob(arr[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
      }
      const blob = new Blob([u8arr], { type: mime });
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, "_blank");
      return;
    } catch (e) {
      console.error("Gagal membuka PDF data URL:", e);
    }
  }

  // Standard http/https or /uploads/... path
  window.open(url, "_blank");
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => resolve(URL.createObjectURL(file));
    reader.readAsDataURL(file);
  });
}

