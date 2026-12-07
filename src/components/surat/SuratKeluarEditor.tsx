"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/context/AppDataContext";
import { parseLetterContent } from "@/lib/letterContentParser";
import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";
import { mapDbToSuratKeluar } from "@/lib/supabaseSync";
import { SuratKeluar } from "@/lib/database.types";

import { JenisSuratKeluar, StatusSuratKeluar, KodeKlasifikasiSurat } from "@/lib/database.types";
import {
  generateNomorSurat,
  formatIndonesianDate,
  KODE_KLASIFIKASI_OPTIONS,
  getKodeKlasifikasiInfo,
  extractKodeKlasifikasiFromNomor,
  extractNoUrutFromNomor,
  suggestKodeKlasifikasi,
} from "@/lib/utils";
import { OfficialKopSurat } from "@/components/kop-surat/OfficialKopSurat";
import { OfficialFooterSurat } from "@/components/kop-surat/OfficialFooterSurat";
import { SuratSignatureBlock } from "@/components/surat/SuratSignatureBlock";
import { STEMPEL_SEKOLAH_DATA_URL, TTD_KEPSEK_DATA_URL } from "@/lib/seedData";
import {
  REAL_2026_LETTER_TEMPLATES,
  LetterTemplateItem,
  LayoutFormatSurat,
  TemplateKopSurat,
  ModelTandaTangan,
  TipeTabelSurat,
  SALAM_PEMBUKA_FIXED,
  getClosingHtml,
  encodeLetterMeta,
} from "@/lib/letterTemplates";
import {
  alignParagraphsWithKeyValueTables,
  generateJadwalPelaksanaanHtml,
  generateSppdHtml,
  generateDaftarSiswaHtml,
  generatePengantarBerkasHtml,
  generateOutingClassHtml,
  generateRincianCateringHtml,
  generateSkHtml,
  SkGeneratorData,
  SkMemberRow,
  SkTugasRow,
  SkDiktumRow,
} from "@/lib/tableGenerators";
import {
  ArrowLeft,
  FileCheck,
  Save,
  Eye,
  Sparkles,
  Calendar,
  CheckSquare,
  Square,
  HelpCircle,
  Plus,
  Trash2,
  Table as TableIcon,
  PenTool,
  Bookmark,
  Layers,
  FileText,
  Search,
  CheckCircle2,
} from "lucide-react";

interface CatalogCardItem {
  id: string;
  badge: string;
  title: string;
  description: string;
  fields: string;
  category: "undangan" | "tugas_sppd" | "permohonan" | "kesiswaan" | "pengantar_kuasa" | "peringatan" | "all";
}

const CATALOG_TEMPLATES: CatalogCardItem[] = [
  {
    id: "undangan-pembekalan-pkl",
    badge: "UNDANGAN",
    title: "Surat Undangan Rapat / Pembekalan",
    description: "Template surat undangan rapat resmi pembekalan santri PKL dengan tabel jadwal pelaksanaan.",
    fields: "9 field",
    category: "undangan",
  },
  {
    id: "surat-tugas-guru",
    badge: "SURAT TUGAS",
    title: "Surat Tugas Pegawai & Guru",
    description: "Template surat penugasan dinas resmi guru mengikuti workshop atau pelatihan dinas luar sekolah.",
    fields: "9 field",
    category: "tugas_sppd",
  },
  {
    id: "surat-tugas-sppd-resmi",
    badge: "SPPD RESMI",
    title: "SURAT PERINTAH PERJALANAN DINAS (SPPD)",
    description: "Format resmi Formulir SPPD 10 butir disertai lembar visum keberangkatan dan kedatangan tempat tujuan.",
    fields: "10 field + Visum",
    category: "tugas_sppd",
  },
  {
    id: "sk-tim-supervisi",
    badge: "SK RESMI",
    title: "Surat Keputusan (SK) Tim Supervisi & PKG",
    description: "Format baku SK Kepala Sekolah multi-halaman F4: Konsiderans, Diktum Memutuskan, Lampiran I Susunan Tim, & Lampiran II Uraian Tugas.",
    fields: "4 Lembar F4 Baku",
    category: "tugas_sppd",
  },
  {
    id: "permohonan-ruang-laptop-blk",
    badge: "PERMOHONAN",
    title: "Permohonan Izin Ruang & Laptop BLK",
    description: "Template surat permohonan izin pemakaian ruangan praktik dan fasilitas laptop ke BLK Komunitas.",
    fields: "8 field",
    category: "permohonan",
  },
  {
    id: "permohonan-outing-class",
    badge: "PERMOHONAN",
    title: "Permohonan Izin Outing Class Siswa",
    description: "Template surat permohonan izin kegiatan outing class santri ke jajaran pimpinan pesantren.",
    fields: "7 field",
    category: "permohonan",
  },
  {
    id: "permohonan-biaya-catering-pkl",
    badge: "ANGGARAN",
    title: "Permohonan Biaya Catering Santri PKL",
    description: "Template pengajuan pengambilan biaya catering santri PKL yang ditujukan ke Bendahara Yayasan.",
    fields: "8 field",
    category: "permohonan",
  },
  {
    id: "rekomendasi-siswa-kolektif",
    badge: "KESISWAAN",
    title: "Surat Rekomendasi Siswa Kolektif",
    description: "Template rekomendasi delegasi siswa berprestasi untuk seleksi PTN / Golden Ticket ITS Surabaya.",
    fields: "8 field",
    category: "kesiswaan",
  },
  {
    id: "keterangan-siswa-eligible",
    badge: "KESISWAAN",
    title: "Surat Keterangan Siswa Eligible SNBP",
    description: "Surat keterangan resmi status santri eligible pada kuota pendaftaran SNBP di perguruan tinggi.",
    fields: "6 field",
    category: "kesiswaan",
  },
  {
    id: "keterangan-beasiswa-spp",
    badge: "BEASISWA",
    title: "Surat Keterangan Siswa Penerima Beasiswa",
    description: "Surat keterangan penetapan santri terbaik kompetensi keahlian penerima beasiswa bebas SPP yayasan.",
    fields: "6 field",
    category: "kesiswaan",
  },
  {
    id: "surat-pengantar-cabdin",
    badge: "PENGANTAR",
    title: "Surat Pengantar Berkas ke Cabdin",
    description: "Surat pengantar pengiriman berkas nominasi peserta ujian ke Cabang Dinas Pendidikan Wilayah Pasuruan.",
    fields: "7 field",
    category: "pengantar_kuasa",
  },
  {
    id: "surat-kuasa-bank-jatim",
    badge: "SURAT KUASA",
    title: "Surat Kuasa Rekening BOS Bank Jatim",
    description: "Surat kuasa pemindahbukuan rekening giro dana BOS Bank Jatim Cabang Pasuruan (3 Penandatangan).",
    fields: "7 field",
    category: "pengantar_kuasa",
  },
  {
    id: "keterangan-mutasi-keluar-cabdin",
    badge: "MUTASI",
    title: "Surat Keterangan Mutasi Keluar Siswa",
    description: "Surat keterangan pindah sekolah santri dengan tanda tangan ganda mengetahui Cabdin Pasuruan.",
    fields: "7 field",
    category: "kesiswaan",
  },
  {
    id: "surat-peringatan-presensi-guru",
    badge: "PERINGATAN",
    title: "Surat Peringatan (SP) Kedisiplinan",
    description: "Surat evaluasi kedisiplinan dan teguran resmi atas presensi fingerprint serta kepatuhan jam kerja.",
    fields: "6 field",
    category: "peringatan",
  },
  {
    id: "surat-kosong",
    badge: "KUSTOM",
    title: "Mulai dari Surat Kosong (Bebas)",
    description: "Buat draf surat keluar mandiri dari awal dengan format bebas sesuai keperluan spesifik Anda.",
    fields: "Bebas",
    category: "all",
  },
];


export interface SuratKeluarEditorProps {
  mode?: "create" | "edit";
  initialSuratId?: string;
}

export function SuratKeluarEditor({ mode = "create", initialSuratId }: SuratKeluarEditorProps) {

  const router = useRouter();
  const { currentUser } = useAuth();
  const { suratKeluar, addSuratKeluar, updateSuratKeluar, schoolSettings } = useAppData();
  const isEditMode = mode === "edit";
  const [isLoadingInitial, setIsLoadingInitial] = useState(isEditMode);
  const [customNomorSurat, setCustomNomorSurat] = useState("");
  const [initialSuratLoaded, setInitialSuratLoaded] = useState(false);


  // Step state: "catalog" (Layar Katalog Kartu seperti di gambar) vs "editor" (Form & Preview A4)
  const [currentStep, setCurrentStep] = useState<"catalog" | "editor">(isEditMode ? "editor" : "catalog");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogCategory, setCatalogCategory] = useState("all");

  // Form core states
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("undangan-pembekalan-pkl");
  const [jenisSurat, setJenisSurat] = useState<JenisSuratKeluar>("surat_undangan");
  const [kodeKlasifikasi, setKodeKlasifikasi] = useState<KodeKlasifikasiSurat>("400");
  const [tanggalSurat, setTanggalSurat] = useState(new Date().toISOString().split("T")[0]);

  // Auto Number: [Kode_Klasifikasi]/[Nomor_Urut]/SMK-BAYHI/[Bulan_Romawi]/[Tahun]
  // Nomor urut berjalan dari satu counter/agenda induk per tahun (TIDAK reset per kode klasifikasi, hanya reset 001 saat pergantian tahun)
  const parsedTanggal = tanggalSurat ? new Date(tanggalSurat + "T00:00:00") : new Date();
  const refDate = !isNaN(parsedTanggal.getTime()) ? parsedTanggal : new Date();
  const currentYear = refDate.getFullYear();
  const highestNoUrut = suratKeluar
    .filter((s) => s.tahun === currentYear)
    .reduce((max, s) => {
      const seq = s.no_urut || extractNoUrutFromNomor(s.nomor_surat) || 0;
      return Math.max(max, seq);
    }, 0);
  const nextNoUrut = highestNoUrut + 1;
  const previewNomorSurat = generateNomorSurat(nextNoUrut, refDate, kodeKlasifikasi);

  const effectiveNomorSurat = customNomorSurat.trim() || previewNomorSurat;

  const [kopVariant, setKopVariant] = useState<TemplateKopSurat>("tradisional");
  const [layoutFormat, setLayoutFormat] = useState<LayoutFormatSurat>("korespondensi");
  const [judulSurat, setJudulSurat] = useState("");
  const [perihal, setPerihal] = useState("Undangan Pembekalan PKL");
  const [tujuan, setTujuan] = useState("Direktur Pendidikan Bayt Al-Hikmah");
  const [lampiran, setLampiran] = useState("-");

  // Core content
  const [intiSurat, setIntiSurat] = useState(
    "Sehubungan dengan dilaksanakannya Praktik Kerja Lapangan (PKL) Kelas XI DKV Tahun Pelajaran 2025/2026, maka kami mengharapkan kehadirannya untuk memberikan arahan dan pembekalan pada:"
  );

  // Table Configuration
  const [tipeTabel, setTipeTabel] = useState<TipeTabelSurat>("jadwal_pelaksanaan");

  // Table Data States
  const [jadwalData, setJadwalData] = useState({
    hari: "Sabtu",
    tanggal: "3 Januari 2026",
    waktu: "09.00 WIB s.d selesai",
    tempat: "Ruang Rapat Pimpinan SMK",
    agenda: "Pembekalan Peserta Praktik Kerja Lapangan (PKL)",
  });

  const [sppdData, setSppdData] = useState({
    pejabat: "Kepala SMK Bayt Al-Hikmah",
    pegawai: "Moh. Nasih Aminulloh, S.Mat, M.Si",
    niyPegawai: "23060333",
    pangkat: "-",
    jabatanPegawai: "Guru Produktif SMK Bayt Al-Hikmah",
    tingkatBiaya: "Sesuai Standar Yayasan / BOSP",
    maksud: "Pendampingan Siswa PKL dan Workshop Peningkatan Kompetensi Guru Kejuruan",
    transportasi: "Kendaraan Pribadi / Operasional",
    tempatBerangkat: "SMK Bayt Al-Hikmah, Kota Pasuruan",
    tempatTujuan: "Cabang Dinas Pendidikan Wilayah Pasuruan",
    durasi: "1 (satu) hari",
    tglBerangkat: "14 Januari 2026",
    tglKembali: "14 Januari 2026",
    pengikut: "-",
    instansiBeban: "SMK Bayt Al-Hikmah",
    mataAnggaran: "Dana BOSP / Anggaran Operasional Rutin",
    keterangan: "Surat Tugas Nomor: 014/ST/SMK-BAYHI/I/2026",
    catatanLain: "-",
    // backward compat
    hari: "Rabu",
    tanggal: "14 Januari 2026",
    waktu: "08.00 s.d 14.00 WIB",
    tempat: "Aula Pertemuan SMKN 1 Bangil",
    acara: "Workshop Pembelajaran Berbasis Standar dan Uji Sertifikasi Siswa SMK",
    perjalanan: "Dari: SMK Bayt Al-Hikmah ke SMKN 1 Bangil",
    beban: "SMK Bayt Al-Hikmah",
  });

  const [siswaData, setSiswaData] = useState([
    { no: 1, nama: "VINA ZAMRUDAH FARADIS", nisn: "0078337633", kelas: "XII DKV", keahlian: "Desain Komunikasi Visual" },
    { no: 2, nama: "MUHAMMAD ALIF RAMADHANI", nisn: "0076543210", kelas: "XII DKV", keahlian: "Desain Komunikasi Visual" },
  ]);

  const [pengantarData, setPengantarData] = useState([
    {
      no: 1,
      jenisSurat: "Daftar Nominatif Siswa Kelas XII SMK Bayt Al-Hikmah Tahun Pelajaran 2025/2026",
      banyak: "1 (satu) Bendel",
      keterangan: "Dikirim dengan hormat untuk mendapatkan periksa.",
    },
    {
      no: 2,
      jenisSurat: "Surat Pernyataan Tanggung Jawab Mutlak (SPTJM) Data Nominasi Siswa Sesuai Dapodik",
      banyak: "1 (satu) Lembar",
      keterangan: "Terlampir sebagai kelengkapan administrasi.",
    },
  ]);

  const [outingData, setOutingData] = useState([
    {
      waktu: "Selasa, 07.00 s.d 17.30 WIB",
      pendamping: "1. Ustadz Afandi\n2. Ustadzah Iis Hannani\n3. Kedisiplinan Putra",
      tempat: "1. Putra: Telaga Madirejo Pujon\n2. Putri: Dusun Kuliner Batu\n3. Titik Kumpul: Museum Angkut Batu",
      rundown: "Terlampir",
    },
  ]);

  const [cateringData, setCateringData] = useState([
    {
      santriJk: "Putra",
      tglPkl: "5 - 10 Januari 2026",
      jmlSantri: "4 Santri",
      jmlHari: "6 Hari",
      volume: "3 kali @ Rp 4.800",
      nominal: "Rp 345.600",
      tglCatering: "11 Januari 2026",
    },
    {
      santriJk: "Putri",
      tglPkl: "5 - 17 Januari 2026",
      jmlSantri: "10 Santri",
      jmlHari: "13 Hari",
      volume: "3 kali @ Rp 4.800",
      nominal: "Rp 1.872.000",
      tglCatering: "18 Januari 2026",
    },
  ]);

  // Surat Keputusan (SK) Multi-Lembar F4 State
  const [skData, setSkData] = useState<SkGeneratorData>({
    tentang: "PEMBENTUKAN TIM PELAKSANA SUPERVISI DAN PENILAIAN KINERJA PENDIDIK DAN TENAGA KEPENDIDIKAN",
    tahunAjaran: "2026/2027",
    tempatPenetapan: "Pasuruan",
    menimbang: [
      "Bahwa Kepala Sekolah karena kedudukan, fungsi, wewenang dan tugasnya bertanggung jawab penuh terhadap keberhasilan seluruh komponen pendidikan dan pelatihan dalam mencapai visi-misi SMK Bayt Al-Hikmah",
      "Bahwa dalam rangka menciptakan manajemen dan mengembangkan mutu Sumber Daya Manusia (SDM) yang dapat meningkatkan dan mengembangkan mutu SDM yang sejalan dengan tuntutan kebutuhan IPTEK, profesi, perlu disusun suatu panduan secara terencana, terorganisir, terlaksana dengan baik serta dapat dievaluasi tingkat keberhasilan",
    ],
    mengingat: [
      "Undang-Undang RI Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;",
      "Peraturan Menteri Pendidikan dan Kebudayaan Republik Indonesia Nomor 34 Tahun 2018 tentang Standar Nasional Pendidikan Sekolah Menengah Kejuruan/Madrasah Aliyah Kejuruan;",
      "Undang-Undang Nomor 14 Tahun 2005 tentang Guru dan Dosen;",
      "Peraturan Pemerintah Nomor 19 Tahun 2017 tentang Perubahan atas Peraturan Pemerintah Nomor 74 Tahun 2008 tentang Guru;",
      "Permendikdasmen Nomor 1 Tahun 2026 tentang Standar Proses pada Pendidikan Anak Usia Dini, Jenjang Pendidikan Dasar, dan Jenjang Pendidikan Menengah;",
      "Permendikbud Nomor 15 Tahun 2018 tentang Pemenuhan Beban Kerja Guru, Kepala Sekolah, dan Pengawas Sekolah",
    ],
    memperhatikan: [
      "Keputusan Kepala Dinas Pendidikan Provinsi Jawa Timur Nomor 400.3/2876/101.1/2026 Tentang Kalender Pendidikan Provinsi Jawa Timur",
      "Keputusan Pendidikan SMK Bayt Al-Hikmah Tahun Ajaran 2026/2027",
      "Hasil rapat struktural SMK Bayt Al-Hikmah Tahun Ajaran 2026/2027",
    ],
    diktum: [
      {
        poin: "Pertama",
        teks: "Membentuk Tim Pelaksana Supervisi dan Penilai Kinerja Pendidik dan Tenaga Kependidikan Tingkat Satuan Pendidikan SMK Bayt Al-Hikmah Tahun Pelajaran 2026/2027 seperti dalam lampiran 1 surat keputusan ini;",
      },
      {
        poin: "Kedua",
        teks: "Bahwa Tim Pelaksana Supervisi dan Penilai Kinerja Pendidik dan Tenaga Kependidikan serta tugas dan tanggungjawab pada Tingkat Satuan Pendidikan yang terbentuk di lingkungan SMK Bayt Al-Hikmah sebagai penilai kinerja dalam setiap aktivitas Pendidik dan Tenaga Kependidikan Tahun Pelajaran 2026/2027 seperti dalam lampiran 2 surat keputusan ini;",
      },
      {
        poin: "Ketiga",
        teks: "Segala biaya yang timbul akibat keputusan ini dibebankan pada anggaran yang sesuai;",
      },
      {
        poin: "Keempat",
        teks: "Apabila terdapat kekeliruan pada surat keputusan ini di kemudian hari, maka akan ditinjau Kembali.",
      },
    ],
    lampiran1Title: "SUSUNAN TIM PELAKSANAAN SUPERVISI",
    lampiran1Perihal: "Susunan, Tugas dan Tanggungjawab Tim Pelaksana Supervisi",
    lampiran1Rows: [
      { no: 1, nama: "Ratna Anggraini, M.Pd", jabatanDinas: "Pengawas SMK", jabatanTim: "Pembina" },
      { no: 2, nama: "Mokhamat Ekhsan, S.Kom", jabatanDinas: "Kepala Sekolah", jabatanTim: "Penanggung jawab" },
      { no: 3, nama: "Luluk Mamlu’atus Sholihah, S.S", jabatanDinas: "Wakil Kepala Sekolah", jabatanTim: "Koordinator dan Supervisor" },
      { no: 4, nama: "Moh. Nasih Aminulloh, S.Mat, M.Si", jabatanDinas: "Waka Kurikulum", jabatanTim: "Supervisor/ Observer" },
      { no: 5, nama: "Achmad Jabbar, S.Sn", jabatanDinas: "Kasubag Kesiswaan", jabatanTim: "Supervisor/ Observer" },
    ],
    lampiran2Title: "URAIAN TUGAS PANITIA PELAKSANA TIM SUPERVISI",
    lampiran2Perihal: "Uraian Tugas Panitia Pelaksana Supervisi",
    lampiran2Rows: [
      {
        no: 1,
        jabatan: "Pembina",
        uraianTugas: "Memberikan layanan pembinaan, bantuan dalam perencanaan, pengorganisasian, pelaksanaan dan evaluasi kegiatan supervisi akademik di sekolah binaan di lingkungan Cabang Dinas Pendidikan Pasuruan",
      },
      {
        no: 2,
        jabatan: "Penanggung Jawab",
        uraianTugas: "1. Bertanggung jawab penuh atas seluruh perencanaan, pelaksanaan, evaluasi, dan tindak lanjut kegiatan supervisi serta Penilaian Kinerja Pendidik dan Tenaga Kependidikan.\n2. Menetapkan dan mengesahkan panduan, instrumen, jadwal pelaksanaan, serta susunan Tim Supervisi dan Penilaian Kinerja.\n3. Memberikan pengarahan dan kebijakan strategis terkait pelaksanaan supervisi akademik, supervisi manajerial, dan penilaian kinerja.\n4. Mengesahkan laporan akhir hasil supervisi dan Penilaian Kinerja Pendidik dan Tenaga Kependidikan.\n5. Memberikan pembinaan, umpan balik resmi, serta tindak lanjut (pengembangan keprofesian berkelanjutan/PKB atau penghargaan dan sanksi) berdasarkan hasil evaluasi kinerja.",
      },
      {
        no: 3,
        jabatan: "Koordinator",
        uraianTugas: "1. Menyusun perencanaan, pemetaan sasaran, jadwal pelaksanaan, dan pembagian tugas tim supervisi/penilai.\n2. Mengkoordinasikan persiapan dan distribusi instrumen supervisi serta penilaian kinerja sesuai dengan standar dan kriteria yang berlaku.\n3. Mengawasi dan memantau kelancaran serta ketepatan waktu pelaksanaan proses supervisi dan penilaian oleh para assessor/supervisor.\n4. Memimpin rapat koordinasi berkala tim pelaksanaan supervisi dan penilaian kinerja.\n5. Mengompilasi dan menganalisis hasil penilaian dari anggota tim untuk disusun menjadi draft Laporan Akhir Pelaksanaan Supervisi dan Penilaian Kinerja kepada Penanggung Jawab.",
      },
      {
        no: 4,
        jabatan: "Supervisor",
        uraianTugas: "1. Melaksanakan pra-observasi, observasi dan pasca observasi (mengevaluasi) menggunakan teknik coaching\n2. Menyerahkan seluruh instrumen yang telah diisi beserta dokumen pendukung kepada Koordinator tepat waktu sesuai jadwal yang ditetapkan.",
      },
    ],
  });

  // Signature & Closing choice
  const [modelTtd, setModelTtd] = useState<ModelTandaTangan>("1_kepsek");
  const [jenisPenutup, setJenisPenutup] = useState<string>("undangan");
  const [tembusanList, setTembusanList] = useState<string[]>(["1. Arsip Sekolah"]);
  const [newTembusanInput, setNewTembusanInput] = useState("");

  const [statusTujuan, setStatusTujuan] = useState<StatusSuratKeluar>("menunggu_persetujuan");

  // In edit mode: load existing letter from context or database
  React.useEffect(() => {
    if (!isEditMode || !initialSuratId || initialSuratLoaded) return;

    const applySuratData = (surat: SuratKeluar) => {
      setCustomNomorSurat(surat.nomor_surat || "");
      setJenisSurat(surat.jenis_surat || "surat_undangan");
      setPerihal(surat.perihal || "");
      setTujuan(surat.tujuan || "");
      setTanggalSurat(surat.tanggal_surat || new Date().toISOString().split("T")[0]);
      setLampiran(surat.lampiran || "-");
      setStatusTujuan(surat.status || "menunggu_persetujuan");

      // Parse metadata and body
      const parsed = parseLetterContent(surat.isi_surat || "");
      const detectedKode =
        (surat.kode_klasifikasi as KodeKlasifikasiSurat) ||
        (parsed.meta?.kodeKlasifikasi as KodeKlasifikasiSurat) ||
        extractKodeKlasifikasiFromNomor(surat.nomor_surat) ||
        suggestKodeKlasifikasi(undefined, surat.jenis_surat);
      setKodeKlasifikasi(detectedKode);

      if (parsed.meta) {
        if (parsed.meta.layout) setLayoutFormat(parsed.meta.layout);
        if (parsed.meta.judul) setJudulSurat(parsed.meta.judul);
        if (parsed.meta.kopVariant) setKopVariant(parsed.meta.kopVariant);
        if (parsed.meta.modelTtd) setModelTtd(parsed.meta.modelTtd);
        if (parsed.meta.tipeTabel) setTipeTabel(parsed.meta.tipeTabel);
        if (parsed.meta.tembusan && Array.isArray(parsed.meta.tembusan) && parsed.meta.tembusan.length > 0) {
          setTembusanList(parsed.meta.tembusan);
        }
      }

      if (parsed.intiSurat) {
        setIntiSurat(parsed.intiSurat);
      }

      if (parsed.jadwalData) setJadwalData(parsed.jadwalData);
      if (parsed.siswaData) setSiswaData(parsed.siswaData);
      if (parsed.pengantarData) setPengantarData(parsed.pengantarData);
      if (parsed.outingData) setOutingData(parsed.outingData);
      if (parsed.cateringData) setCateringData(parsed.cateringData);
      if (parsed.sppdData) setSppdData(parsed.sppdData);
      if (parsed.skData) setSkData(parsed.skData);

      setInitialSuratLoaded(true);
      setIsLoadingInitial(false);
    };

    const foundInContext = suratKeluar.find((s) => s.id === initialSuratId);
    if (foundInContext) {
      applySuratData(foundInContext);
      return;
    }

    // Direct fetch fallback
    async function fetchDirect() {
      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase
            .from("surat_keluar")
            .select("*")
            .eq("id", initialSuratId)
            .maybeSingle();

          if (data && !error) {
            applySuratData(mapDbToSuratKeluar(data));
            return;
          }
        } catch (err) {
          console.warn("Direct fetch from Supabase failed:", err);
        }
      }

      if (typeof window !== "undefined") {
        try {
          const raw = localStorage.getItem("sigap_smk_surat_keluar");
          if (raw) {
            const list: SuratKeluar[] = JSON.parse(raw);
            const foundInStorage = list.find((s) => s.id === initialSuratId);
            if (foundInStorage) {
              applySuratData(foundInStorage);
              return;
            }
          }
        } catch (e) {
          console.error("Storage fetch failed", e);
        }
      }

      setIsLoadingInitial(false);
    }

    fetchDirect();
  }, [isEditMode, initialSuratId, initialSuratLoaded, suratKeluar]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Apply template
  const handleApplyTemplate = (tmpl: LetterTemplateItem) => {
    setSelectedTemplateId(tmpl.id);
    setJenisSurat(tmpl.jenis);
    setKodeKlasifikasi(suggestKodeKlasifikasi(tmpl.id, tmpl.jenis));
    setLayoutFormat(tmpl.layout);
    setJudulSurat(tmpl.judulSurat);
    setPerihal(tmpl.perihal);
    setTujuan(tmpl.tujuan);
    setIntiSurat(tmpl.tipeTabel === "sppd_resmi" ? "" : tmpl.inti);
    setTipeTabel(tmpl.tipeTabel);
    setModelTtd(tmpl.modelTtd);
    setJenisPenutup(tmpl.penutupJenis);
    if (tmpl.tembusan) setTembusanList(tmpl.tembusan);

    // Apply template table data
    if (tmpl.tipeTabel === "jadwal_pelaksanaan" && tmpl.tableData) {
      setJadwalData(tmpl.tableData);
    } else if (tmpl.tipeTabel === "sppd_resmi" && tmpl.tableData) {
      setSppdData(tmpl.tableData);
    } else if (tmpl.tipeTabel === "daftar_siswa" && Array.isArray(tmpl.tableData)) {
      setSiswaData(tmpl.tableData);
    } else if (tmpl.tipeTabel === "pengantar_berkas" && Array.isArray(tmpl.tableData)) {
      setPengantarData(tmpl.tableData);
    } else if (tmpl.tipeTabel === "outing_class" && Array.isArray(tmpl.tableData)) {
      setOutingData(tmpl.tableData);
    } else if (tmpl.tipeTabel === "rincian_catering" && Array.isArray(tmpl.tableData)) {
      setCateringData(tmpl.tableData);
    } else if (tmpl.tipeTabel === "sk_susunan_tim" && tmpl.tableData) {
      setSkData(tmpl.tableData);
      setPerihal(tmpl.perihal);
      setJudulSurat(tmpl.judulSurat);
    }
  };

  // Helper to generate the Table HTML based on active selection
  const assembleTableHtml = () => {
    switch (tipeTabel) {
      case "sk_susunan_tim":
        return generateSkHtml({
          ...skData,
          nomorSurat: effectiveNomorSurat,
          tanggalSurat: formatIndonesianDate(tanggalSurat),
          namaKepsek: schoolSettings?.namaKepsek || "Mokhamat Ekhsan, S.Kom",
          niyKepsek: schoolSettings?.niyKepsek || "14215094",
          kopVariant,
          displayStamp: schoolSettings?.stempelUrl || STEMPEL_SEKOLAH_DATA_URL,
          displayTtd: schoolSettings?.ttdKepsekUrl || TTD_KEPSEK_DATA_URL,
          isApprovedOrHasTtd: statusTujuan === "disetujui",
          isApprovedOrHasStempel: statusTujuan === "disetujui",
          logoYayasanOverride: schoolSettings?.logoYayasanUrl,
          logoSmkOverride: schoolSettings?.logoSmkUrl,
        });
      case "jadwal_pelaksanaan":
        return generateJadwalPelaksanaanHtml(jadwalData);
      case "sppd_resmi":
        return generateSppdHtml({
          ...sppdData,
          nomorSurat: effectiveNomorSurat,
          namaKepsek: schoolSettings?.namaKepsek || "Mokhamat Ekhsan, S.Kom",
          niyKepsek: schoolSettings?.niyKepsek || "14215094",
          tanggalSurat: formatIndonesianDate(tanggalSurat),
          displayStamp: schoolSettings?.stempelUrl || STEMPEL_SEKOLAH_DATA_URL,
          displayTtd: schoolSettings?.ttdKepsekUrl || TTD_KEPSEK_DATA_URL,
        });
      case "daftar_siswa":
        return generateDaftarSiswaHtml(siswaData);
      case "pengantar_berkas":
        return generatePengantarBerkasHtml(pengantarData);
      case "outing_class":
        return generateOutingClassHtml(outingData);
      case "rincian_catering":
        return generateRincianCateringHtml(cateringData);
      case "none":
      default:
        return "";
    }
  };

  // Build the complete combined letter body (with SIGAP_META comment header)
  const assembleFullBodyHtml = () => {
    // Untuk SPPD resmi & SK Kepala Sekolah: langsung render formulir/dokumen lengkap tanpa narasi pembuka/penutup umum
    if (tipeTabel === "sppd_resmi" || tipeTabel === "sk_susunan_tim") {
      return assembleTableHtml();
    }

    let html = "";

    // 1. If layout is korespondensi, prepend Islamic opening
    if (layoutFormat === "korespondensi") {
      html += SALAM_PEMBUKA_FIXED + "\n";
    }

    // 2. Format paragraphs from user's intiSurat
    const paragraphs = intiSurat
      .split("\n\n")
      .map((p) => p.trim())
      .filter(Boolean);

    paragraphs.forEach((p) => {
      // 1. Check for numbered list
      if (p.includes("\n1.") || p.startsWith("1.")) {
        const lines = p.split("\n");
        const normalLines = lines.filter((l) => !/^\d+\./.test(l.trim()));
        const listLines = lines.filter((l) => /^\d+\./.test(l.trim()));

        if (normalLines.length > 0) {
          html += `<p>${normalLines.join("<br/>")}</p>\n`;
        }
        if (listLines.length > 0) {
          html += `<ol style="margin-left: 20px; margin-top: 4px; margin-bottom: 6px;">\n`;
          listLines.forEach((li) => {
            const cleanLi = li.replace(/^\d+\.\s*/, "");
            html += `  <li>${cleanLi}</li>\n`;
          });
          html += `</ol>\n`;
        }
        return;
      }

      // 2. Check for key-value pair lines (e.g. Nama : ..., NIY : ..., Jabatan : ...)
      const lines = p.split("\n").map((l) => l.trim()).filter(Boolean);
      const kvRegex = /^([A-Za-z0-9\s\/\(\)\.,'-]{2,30})\s*:\s*(.+)$/;
      const kvLines = lines.filter((l) => kvRegex.test(l));
      const nonKvLines = lines.filter((l) => !kvRegex.test(l));

      if (kvLines.length >= 2 && kvLines.length >= lines.length / 2) {
        if (nonKvLines.length > 0) {
          html += `<p>${nonKvLines.join("<br/>")}</p>\n`;
        }
        html += `<table style="width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 11pt;">\n`;
        kvLines.forEach((l, idx) => {
          const m = l.match(kvRegex);
          if (m) {
            const widthStyle = idx === 0 ? "width: 130px; " : "";
            html += `  <tr><td style="${widthStyle}padding: 3px 0; vertical-align: top;">${m[1].trim()}</td><td style="padding: 3px 0; vertical-align: top;">: ${m[2].trim()}</td></tr>\n`;
          }
        });
        html += `</table>\n`;
        return;
      }

      // 3. Normal paragraph
      html += `<p>${p.replace(/\n/g, "<br/>")}</p>\n`;
    });

    // 3. Append Table HTML
    const tableMarkup = assembleTableHtml();
    if (tableMarkup) {
      html += "\n" + tableMarkup + "\n";
    }

    // 4. Append Closing
    html += getClosingHtml(jenisPenutup, layoutFormat);

    return html;
  };

  const currentPreviewBody = assembleFullBodyHtml();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!perihal.trim() && (!intiSurat.trim() && tipeTabel !== "sppd_resmi" && tipeTabel !== "sk_susunan_tim")) {
      alert("Harap lengkapi Perihal dan Inti Surat.");
      return;
    }
    if (layoutFormat === "korespondensi" && !tujuan.trim()) {
      alert("Harap lengkapi Tujuan Surat.");
      return;
    }

    setIsSubmitting(true);

    const bodyHtml = assembleFullBodyHtml();
    const metaHeader = encodeLetterMeta({
      layout: layoutFormat,
      judul: judulSurat.trim() || perihal.trim(),
      modelTtd,
      tipeTabel,
      tembusan: tembusanList.filter(Boolean),
      kopVariant,
      kodeKlasifikasi,
    });

    const completePayloadHtml = `${metaHeader}\n${bodyHtml}`;

    if (isEditMode && initialSuratId) {
      updateSuratKeluar(initialSuratId, {
        nomor_surat: effectiveNomorSurat,
        kode_klasifikasi: kodeKlasifikasi,
        jenis_surat: jenisSurat,
        perihal: perihal.trim(),
        tujuan: tujuan.trim() || (layoutFormat === "judul_tengah" ? "Pihak yang Berkepentingan" : "-"),
        tanggal_surat: tanggalSurat,
        lampiran: lampiran.trim() || "-",
        isi_surat: completePayloadHtml,
        status: statusTujuan,
      });

      setTimeout(() => {
        setIsSubmitting(false);
        router.push(`/surat-keluar/${initialSuratId}`);
      }, 400);
      return;
    }

    const created = addSuratKeluar({
      jenis_surat: jenisSurat,
      kode_klasifikasi: kodeKlasifikasi,
      nomor_surat: customNomorSurat.trim() || undefined,
      perihal: perihal.trim(),
      tujuan: (tujuan.trim() || (layoutFormat === "judul_tengah" ? "Pihak yang Berkepentingan" : "-")),
      tanggal_surat: tanggalSurat,
      lampiran: lampiran.trim() || "-",
      isi_surat: completePayloadHtml,
      status: statusTujuan,
      created_by: currentUser.id,
      creator_name: `${currentUser.name} (${currentUser.jabatan})`,
      has_ttd: false,
      has_stempel: false,
    });

    setTimeout(() => {
      setIsSubmitting(false);
      router.push(`/surat-keluar/${created.id}`);
    }, 400);
  };

  const handleSelectCatalogCard = (cardId: string) => {
    if (cardId === "surat-kosong") {
      setSelectedTemplateId("");
      setJenisSurat("surat_undangan");
      setKodeKlasifikasi("000");
      setLayoutFormat("korespondensi");
      setJudulSurat("");
      setPerihal("");
      setTujuan("");
      setIntiSurat("");
      setTipeTabel("none");
      setModelTtd("1_kepsek");
      setJenisPenutup("undangan");
      setLampiran("-");
    } else {
      const tmpl = REAL_2026_LETTER_TEMPLATES.find((t) => t.id === cardId);
      if (tmpl) handleApplyTemplate(tmpl);
    }
    setCurrentStep("editor");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const filteredCatalogCards = CATALOG_TEMPLATES.filter((card) => {
    const matchesCategory =
      catalogCategory === "all" || card.category === catalogCategory || card.category === "all";
    const matchesSearch =
      card.title.toLowerCase().includes(catalogSearch.toLowerCase()) ||
      card.description.toLowerCase().includes(catalogSearch.toLowerCase()) ||
      card.badge.toLowerCase().includes(catalogSearch.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  
  if (isLoadingInitial) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="w-10 h-10 border-4 border-amber-600 border-t-transparent rounded-full animate-spin mb-4" />
        <h3 className="text-sm font-bold text-gray-800">Memuat Data Dokumen Surat...</h3>
        <p className="text-xs text-gray-500 mt-1">Mempersiapkan formulir dan pratinjau A4.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      {currentStep === "catalog" ? (
        // =========================================================
        // 🗂️ STEP 1: KATALOG / GALERI TEMPLATE SURAT RESMI
        // (Sesuai persis dengan gambar referensi dari pengguna)
        // =========================================================
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          {/* Header Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-stone-200 p-6 rounded-2xl shadow-xs">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200/80 px-3 py-1 rounded-full">
                <Bookmark className="w-3.5 h-3.5 text-amber-800" />
                Katalog Template Surat Resmi
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
                Pilih Format Surat Keluar
              </h1>
              <p className="text-xs text-gray-500 max-w-2xl">
                Pilih salah satu template surat resmi di bawah ini untuk memulai draf secara otomatis, atau mulai dari draf surat kosong.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/surat-keluar"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900 bg-stone-100 hover:bg-stone-200/70 border border-stone-200 px-3.5 py-2 rounded-xl transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Daftar Surat
              </Link>
              <div className="text-xs text-gray-600 bg-stone-50 border border-stone-200 px-3 py-2 rounded-xl hidden md:block">
                Nomor Surat Baku: <strong className="font-mono text-brand-900">{previewNomorSurat}</strong>
              </div>
            </div>
          </div>

          {/* Filter Bar & Search */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-stone-200 shadow-xs">
            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0 text-xs">
              {[
                { id: "all", label: "Semua Template" },
                { id: "undangan", label: "Undangan" },
                { id: "tugas_sppd", label: "Surat Tugas & SPPD" },
                { id: "permohonan", label: "Permohonan" },
                { id: "kesiswaan", label: "Kesiswaan" },
                { id: "pengantar_kuasa", label: "Pengantar & Kuasa" },
                { id: "peringatan", label: "Peringatan" },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCatalogCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs whitespace-nowrap transition-colors ${
                    catalogCategory === cat.id
                      ? "bg-[#78350F] text-white shadow-xs"
                      : "bg-stone-50 hover:bg-stone-100 text-stone-600 border border-stone-200/70"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Search Box */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Cari jenis surat..."
                className="w-full text-xs pl-9 pr-3 py-1.5 rounded-xl border border-gray-300 focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* CATALOG GRID OF CARDS (PERSIS SEPERTI GAMBAR DARI USER) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredCatalogCards.map((card) => (
              <div
                key={card.id}
                className="bg-white rounded-2xl border border-stone-200/90 p-5 shadow-xs hover:shadow-md hover:border-amber-700/40 transition-all flex flex-col justify-between group"
              >
                <div>
                  {/* Top row: Badge and Green dot */}
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-extrabold px-3 py-1 rounded-full bg-[#78350F] text-white tracking-wider uppercase">
                      {card.badge}
                    </span>
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-50" />
                  </div>

                  {/* Document Icon in rounded brown box */}
                  <div className="w-12 h-12 rounded-2xl bg-[#78350F] text-white flex items-center justify-center shadow-xs mb-3 group-hover:scale-105 transition-transform">
                    <FileText className="w-6 h-6 stroke-[1.8]" />
                  </div>

                  {/* Title */}
                  <h3 className="font-bold text-gray-900 text-sm sm:text-base leading-snug line-clamp-1 group-hover:text-amber-900 transition-colors">
                    {card.title}
                  </h3>

                  {/* Description */}
                  <p className="text-xs text-gray-500 mt-1 line-clamp-2 leading-relaxed min-h-[34px]">
                    {card.description}
                  </p>

                  {/* Metadata Row: Field count & Tersedia */}
                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-stone-100">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-stone-600 bg-stone-50 border border-stone-200/80 px-2.5 py-1 rounded-lg">
                      <FileText className="w-3 h-3 text-stone-400" />
                      {card.fields}
                    </span>
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-2.5 py-0.5 rounded-lg">
                      Tersedia
                    </span>
                  </div>
                </div>

                {/* Button Generate Surat */}
                <button
                  type="button"
                  onClick={() => handleSelectCatalogCard(card.id)}
                  className="w-full mt-4 py-2.5 px-4 rounded-xl bg-[#78350F] hover:bg-[#5C270A] text-white text-xs font-bold shadow-xs hover:shadow transition-all flex items-center justify-center gap-2 group-hover:ring-2 group-hover:ring-amber-500/30 cursor-pointer"
                >
                  <span>Generate Surat</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        // =========================================================
        // ✍️ STEP 2: FORM EDITOR LENGKAP & PRATINJAU LEMBAR A4
        // =========================================================
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          {/* Top Control Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-stone-200 p-4 rounded-2xl shadow-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setCurrentStep("catalog");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#78350F] hover:text-[#5C270A] bg-amber-50 hover:bg-amber-100/80 border border-amber-200/80 px-3.5 py-2 rounded-xl transition-all shadow-2xs"
              >
                <ArrowLeft className="w-4 h-4" />
                Pilih Template Lain
              </button>
              <div className="border-l border-stone-200 pl-3">
                <span className="text-[11px] text-stone-500 block leading-tight">Template Surat Aktif:</span>
                <span className="text-xs font-bold text-stone-900">
                  {REAL_2026_LETTER_TEMPLATES.find((t) => t.id === selectedTemplateId)?.label || "Surat Kosong (Kustom Sendiri)"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500 hidden sm:inline-block">Preview Nomor Surat:</span>
              <div className="text-xs text-brand-900 font-mono font-bold bg-brand-50 border border-brand-200 px-3 py-1.5 rounded-xl">
                {effectiveNomorSurat}
              </div>
            </div>
          </div>

          {/* Main Grid: Form Editor (Left) & Real-time A4 Simulation (Right) */}
          <div className="flex flex-col lg:flex-row gap-6">
            {/* ================= LEFT COLUMN: FORM CONTROLS ================= */}
            <div className="w-full lg:w-7/12 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
              {/* Header */}
              <div className="pb-3 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-brand-100 text-brand-800 flex items-center justify-center font-bold">
                    <FileCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-gray-900">
                      Editor Draf Surat Keluar
                    </h2>
                    <p className="text-xs text-gray-500">
                      Standar Tata Naskah Dinas SMK Bayt Al-Hikmah ([Kode]/[Urut]/SMK-BAYHI/[Bulan]/[Tahun]).
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono font-bold bg-brand-50 text-brand-900 border border-brand-200 px-2.5 py-1 rounded-md hidden sm:inline-block">
                  {effectiveNomorSurat}
                </span>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Section 1: Format Layout & Identitas Dokumen */}
            <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-4">
              <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-gray-100">
                <Layers className="w-3.5 h-3.5 text-brand-600" />
                1. Tata Letak (Layout) & Identitas Surat
              </h3>

              {/* Kop Surat Template Selector (Tradisional vs Modern TP 2027/2028) */}
              <div>
                <label className="block text-xs font-bold text-gray-800 uppercase tracking-wide mb-2 flex items-center justify-between">
                  <span>Pilihan Template Kop Surat & Identitas (Header & Footer):</span>
                  <span className="text-[10px] text-amber-800 font-bold bg-amber-100 px-2 py-0.5 rounded">
                    Resmi TP 2027/2028 Tersedia
                  </span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    onClick={() => setKopVariant("tradisional")}
                    className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-2.5 ${
                      kopVariant === "tradisional"
                        ? "border-brand-600 bg-brand-50/70 ring-2 ring-brand-500/25"
                        : "border-gray-200 bg-slate-50/50 hover:bg-slate-100/60"
                    }`}
                  >
                    <input
                      type="radio"
                      name="kopVariant"
                      checked={kopVariant === "tradisional"}
                      onChange={() => setKopVariant("tradisional")}
                      className="mt-0.5 text-brand-700 focus:ring-brand-500"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-gray-900">
                          Template 1: Kop Tradisional
                        </span>
                        <span className="text-[9px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded font-bold">
                          Standar Saat Ini
                        </span>
                      </div>
                      <span className="text-[10.5px] text-gray-500 leading-tight block mt-0.5">
                        Format 3 kolom: Logo Yayasan di kiri, Logo SMK di kanan, alamat tengah dengan dobel garis pembatas hitam.
                      </span>
                    </div>
                  </div>

                  <div
                    onClick={() => setKopVariant("modern_2027")}
                    className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-2.5 ${
                      kopVariant === "modern_2027"
                        ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/25"
                        : "border-gray-200 bg-slate-50/50 hover:bg-slate-100/60"
                    }`}
                  >
                    <input
                      type="radio"
                      name="kopVariant"
                      checked={kopVariant === "modern_2027"}
                      onChange={() => setKopVariant("modern_2027")}
                      className="mt-0.5 text-emerald-700 focus:ring-emerald-500"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-gray-900">
                          Template 2: Kop Modern Baru
                        </span>
                        <span className="text-[9px] bg-emerald-600 text-white px-1.5 py-0.5 rounded font-bold">
                          Resmi TP 2027/2028
                        </span>
                      </div>
                      <span className="text-[10.5px] text-gray-500 leading-tight block mt-0.5">
                        Header modern: Logo ganda di kiri, branding Bayt Al-Hikmah, pilar kontak hijau tua di kanan, serta footer bar kuning keemasan.
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Layout Mode Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  onClick={() => setLayoutFormat("korespondensi")}
                  className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-2.5 ${
                    layoutFormat === "korespondensi"
                      ? "border-brand-600 bg-brand-50/60 ring-2 ring-brand-500/20"
                      : "border-gray-200 bg-slate-50/50 hover:bg-slate-100/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="layoutFormat"
                    checked={layoutFormat === "korespondensi"}
                    onChange={() => setLayoutFormat("korespondensi")}
                    className="mt-0.5 text-brand-700 focus:ring-brand-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-gray-900 block">
                      Format A: Korespondensi / Surat Dinas
                    </span>
                    <span className="text-[10.5px] text-gray-500 leading-tight block mt-0.5">
                      Nomor, Lampiran, & Perihal di sisi kiri, Kepada Yth., serta Salam Pembuka & Doa Penutup Islami.
                    </span>
                  </div>
                </div>

                <div
                  onClick={() => setLayoutFormat("judul_tengah")}
                  className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-2.5 ${
                    layoutFormat === "judul_tengah"
                      ? "border-brand-600 bg-brand-50/60 ring-2 ring-brand-500/20"
                      : "border-gray-200 bg-slate-50/50 hover:bg-slate-100/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="layoutFormat"
                    checked={layoutFormat === "judul_tengah"}
                    onChange={() => setLayoutFormat("judul_tengah")}
                    className="mt-0.5 text-brand-700 focus:ring-brand-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-gray-900 block">
                      Format B: Judul Tengah (Surat Tugas / Rekomendasi)
                    </span>
                    <span className="text-[10.5px] text-gray-500 leading-tight block mt-0.5">
                      Judul kapital bergaris bawah tebal di tengah, Nomor di bawah judul, langsung pengantar resmi.
                    </span>
                  </div>
                </div>
              </div>

              {/* Conditional Judul Surat for Format B */}
              {layoutFormat === "judul_tengah" && (
                <div className="animate-in fade-in-50">
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Judul Dokumen (Kapital & Garis Bawah di Tengah) <span className="text-rose-500">*</span>:
                  </label>
                  <input
                    type="text"
                    required
                    value={judulSurat}
                    onChange={(e) => setJudulSurat(e.target.value)}
                    placeholder="Contoh: SURAT TUGAS, SURAT REKOMENDASI, SURAT KUASA, dll."
                    className="w-full text-xs font-bold font-mono tracking-wider rounded-xl border border-gray-300 px-3 py-2 uppercase focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              )}

              {/* Kode Klasifikasi Surat */}
              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="block text-xs font-bold text-emerald-950">
                    Kode Klasifikasi Surat (Tata Naskah Dinas) <span className="text-rose-500">*</span>:
                  </label>
                  <span className="text-[10px] font-mono font-bold text-emerald-800 bg-white border border-emerald-200 px-2 py-0.5 rounded-md">
                    Agenda Induk {currentYear}: Urut #{String(nextNoUrut).padStart(3, "0")}
                  </span>
                </div>
                <select
                  value={kodeKlasifikasi}
                  onChange={(e) => setKodeKlasifikasi(e.target.value as KodeKlasifikasiSurat)}
                  className="w-full text-xs font-semibold rounded-xl border border-emerald-300 bg-white px-3 py-2.5 text-gray-900 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden cursor-pointer"
                >
                  {KODE_KLASIFIKASI_OPTIONS.map((opt) => (
                    <option key={opt.kode} value={opt.kode}>
                      {opt.kode} : {opt.nama} ({opt.deskripsi})
                    </option>
                  ))}
                </select>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[10.5px] text-emerald-900/90">
                  <span>
                    <strong>Cakupan {kodeKlasifikasi}:</strong> {getKodeKlasifikasiInfo(kodeKlasifikasi)?.deskripsi}
                  </span>
                  <span className="text-[10px] text-emerald-700 font-medium shrink-0">
                    *Nomor urut terus berlanjut lintas klasifikasi &amp; reset ke 001 tiap ganti tahun.
                  </span>
                </div>
              </div>

              {/* Nomor & Tanggal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-gray-700">
                      Preview / Nomor Surat (Otomatis):
                    </label>
                    {!isEditMode && customNomorSurat.trim() && (
                      <button
                        type="button"
                        onClick={() => setCustomNomorSurat("")}
                        className="text-[10px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        Reset Otomatis
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={customNomorSurat || (isEditMode ? "" : previewNomorSurat)}
                    onChange={(e) => setCustomNomorSurat(e.target.value)}
                    placeholder={previewNomorSurat}
                    className="w-full text-xs font-mono font-bold bg-white border border-slate-300 rounded-xl px-3 py-2 text-brand-950 focus:ring-2 focus:ring-brand-500"
                  />
                  <p className="text-[10px] text-gray-500 mt-0.5">
                    {isEditMode
                      ? "Nomor surat tersimpan (nomor lama tetap aman dan tidak berubah otomatis)."
                      : `Format aktif: ${previewNomorSurat}`}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Tanggal Surat:
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggalSurat}
                    onChange={(e) => setTanggalSurat(e.target.value)}
                    className="w-full text-xs rounded-xl border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              {/* Perihal & Lampiran */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Perihal / Hal Surat <span className="text-rose-500">*</span>:
                  </label>
                  <input
                    type="text"
                    required
                    value={perihal}
                    onChange={(e) => setPerihal(e.target.value)}
                    placeholder="Contoh: Undangan Pembekalan PKL"
                    className="w-full text-xs rounded-xl border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Lampiran:
                  </label>
                  <input
                    type="text"
                    value={lampiran}
                    onChange={(e) => setLampiran(e.target.value)}
                    placeholder="Contoh: - atau 1 Berkas"
                    className="w-full text-xs rounded-xl border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              {/* Tujuan Surat (Shown for Format A, or optional note for Format B) */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Tujuan / Penerima Surat (Yth.) {layoutFormat === "korespondensi" && <span className="text-rose-500">*</span>}:
                </label>
                <input
                  type="text"
                  required={layoutFormat === "korespondensi"}
                  value={tujuan}
                  onChange={(e) => setTujuan(e.target.value)}
                  placeholder={
                    layoutFormat === "korespondensi"
                      ? "Contoh: Direktur Pendidikan Bayt Al-Hikmah / Kepala BLK Komunitas"
                      : "Contoh: Moh. Nasih Aminulloh, S.Mat, M.Si (atau pihak terkait)"
                  }
                  className="w-full text-xs rounded-xl border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-brand-500"
                />
                {layoutFormat === "korespondensi" && (
                  <span className="text-[10px] text-gray-400 mt-0.5 block">
                    Format korespondensi otomatis dilengkapi baris "Di tempat"
                  </span>
                )}
              </div>
            </div>

            {/* Section 2: Isi Surat (Inti/Maksud Surat) */}
            <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                  <PenTool className="w-3.5 h-3.5 text-brand-600" />
                  2. Isi Utama Dokumen
                </h3>
                {tipeTabel === "sk_susunan_tim" ? (
                  <span className="text-[10px] bg-emerald-100 text-emerald-900 font-bold px-2 py-0.5 rounded">
                    Format Resmi SK Kepala Sekolah 4 Halaman F4
                  </span>
                ) : tipeTabel === "sppd_resmi" ? (
                  <span className="text-[10px] bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded">
                    Format Formulir SPPD 10 Butir Baku
                  </span>
                ) : layoutFormat === "korespondensi" ? (
                  <span className="text-[10px] bg-emerald-100 text-emerald-900 font-bold px-2 py-0.5 rounded">
                    Salam Pembuka Islami Terpasang Otomatis
                  </span>
                ) : null}
              </div>

              {tipeTabel === "sk_susunan_tim" ? (
                <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-xl p-3.5 text-xs text-emerald-950 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-800" />
                    Format Baku Surat Keputusan (SK) Kepala Sekolah
                  </div>
                  <p className="text-[11px] text-emerald-900 leading-relaxed">
                    Dokumen SK disusun dalam format multi-lembar F4 baku: <strong>Lembar Pokok SK</strong> (Konsiderans Menimbang, Mengingat, Memperhatikan, serta Diktum Putusan), <strong>Lampiran I</strong> (Susunan Tim Pelaksana), dan <strong>Lampiran II</strong> (Uraian Tugas Kepanitiaan). Silakan atur rinciannya pada Bagian 3 di bawah.
                  </p>
                </div>
              ) : tipeTabel === "sppd_resmi" ? (
                <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl p-3.5 text-xs text-amber-950 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-amber-800" />
                    Format Formulir SPPD Resmi Tanpa Narasi Pembuka
                  </div>
                  <p className="text-[11px] text-amber-900 leading-relaxed">
                    Sesuai format dinas baku SMK Bayt Al-Hikmah, dokumen SPPD langsung menampilkan judul <strong>SURAT PERINTAH PERJALANAN DINAS (SPPD)</strong>, nomor surat di bawahnya, tabel rincian 10 butir penugasan, dan lembar visum. Teks pengantar paragraf telah ditiadakan.
                  </p>
                </div>
              ) : (
                <>
                  {/* Salam info banner */}
                  {layoutFormat === "korespondensi" && (
                    <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3 text-[11px] text-emerald-950 italic font-serif leading-relaxed">
                      "Assalamu’alaikum wr. wb. Salam silaturrahim kami sampaikan, semoga Allah SWT senantiasa melimpahkan rahmat, taufiq, serta hidayahNya kepada kita dalam menjalani rutinitas sehari-hari. Amin."
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-gray-800 mb-1">
                      Inti / Maksud Surat <span className="text-rose-500">*</span>:
                    </label>
                    <textarea
                      rows={6}
                      required
                      value={intiSurat}
                      onChange={(e) => setIntiSurat(e.target.value)}
                      placeholder="Ketikkan teks inti surat Anda di sini..."
                      className="w-full text-xs rounded-xl border border-gray-300 p-3 leading-relaxed focus:ring-2 focus:ring-brand-500 font-serif"
                    />
                    <span className="text-[10.5px] text-gray-400 block mt-1">
                      Tips: Pisahkan antar-paragraf dengan menekan Enter 2 kali. Gunakan penomoran (1., 2.) untuk daftar butir.
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Section 3: Sertakan Tabel Interaktif */}
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-gray-200">
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                  <TableIcon className="w-3.5 h-3.5 text-brand-700" />
                  3. Sertakan Tabel Pelaksanaan / Rincian Dokumen
                </h3>
                <span className="text-[10px] font-bold text-brand-800 bg-brand-100 px-2.5 py-0.5 rounded-full">
                  {tipeTabel === "none" ? "Tanpa Tabel" : "Tabel Aktif"}
                </span>
              </div>

              {/* Tipe Tabel Selector */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Pilih Format Tabel:
                </label>
                <select
                  value={tipeTabel}
                  onChange={(e) => {
                    const val = e.target.value as TipeTabelSurat;
                    setTipeTabel(val);
                    if (val === "sppd_resmi") {
                      setIntiSurat("");
                      setLayoutFormat("judul_tengah");
                      setJudulSurat("SURAT PERINTAH PERJALANAN DINAS (SPPD)");
                      setPerihal("Surat Perintah Perjalanan Dinas (SPPD)");
                    } else if (val === "sk_susunan_tim") {
                      setIntiSurat("");
                      setLayoutFormat("judul_tengah");
                      setJenisSurat("surat_keputusan");
                      setJudulSurat("SURAT KEPUTUSAN KEPALA SMK BAYT AL-HIKMAH");
                      setPerihal(skData.tentang || "Pembentukan Tim Pelaksana Supervisi dan Penilaian Kinerja Pendidik dan Tenaga Kependidikan");
                      setTujuan("Seluruh Pendidik & Tenaga Kependidikan SMK Bayt Al-Hikmah");
                    }
                  }}
                  className="w-full text-xs font-semibold rounded-xl border border-gray-300 p-2.5 bg-white focus:ring-2 focus:ring-brand-500"
                >
                  <option value="none">Tanpa Tabel</option>
                  <option value="sk_susunan_tim">📜 Surat Keputusan (SK) Resmi (4 Halaman F4: Konsiderans, Diktum, Lampiran I & II)</option>
                  <option value="jadwal_pelaksanaan">📅 Tabel Jadwal Pelaksanaan (Hari, Tanggal, Waktu, Tempat, Agenda)</option>
                  <option value="sppd_resmi">🎖️ Tabel SPPD Resmi (10 Butir Standar & Lembar Visum)</option>
                  <option value="daftar_siswa">🎓 Tabel Siswa / Rekomendasi Kolektif (Daftar Nama Siswa)</option>
                  <option value="pengantar_berkas">📂 Tabel Pengantar Berkas Cabdin (No, Berkas, Jumlah, Keterangan)</option>
                  <option value="outing_class">🚌 Tabel Outing Class Santri (Rute & Rundown)</option>
                  <option value="rincian_catering">🍱 Tabel Rincian Anggaran / Catering Santri PKL</option>
                </select>
              </div>

              {/* TABEL TYPE SK: SURAT KEPUTUSAN RESMI MULTI-HALAMAN F4 */}
              {tipeTabel === "sk_susunan_tim" && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4 animate-in fade-in-50">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <div>
                      <span className="text-xs font-bold text-brand-900 block">
                        Konfigurasi Surat Keputusan (SK) Kepala Sekolah
                      </span>
                      <span className="text-[11px] text-gray-500">
                        Format resmi 4 lembar F4 baku sesuai dokumen SK SMK Bayt Al-Hikmah
                      </span>
                    </div>
                    <span className="text-[10px] bg-brand-100 text-brand-800 font-bold px-2 py-0.5 rounded-full">
                      4 Halaman Baku
                    </span>
                  </div>

                  {/* Sub-Section 1: Data Pokok SK */}
                  <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3">
                    <span className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-brand-600" />
                      A. Ketentuan & Judul Surat Keputusan
                    </span>
                    <div className="space-y-2.5 text-xs">
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">
                          Tentang / Hal yang Ditetapkan <span className="text-rose-500">*</span>:
                        </label>
                        <textarea
                          rows={2}
                          value={skData.tentang}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSkData({ ...skData, tentang: val });
                            setPerihal(val);
                          }}
                          placeholder="PEMBENTUKAN TIM PELAKSANA SUPERVISI DAN PENILAIAN KINERJA PENDIDIK DAN TENAGA KEPENDIDIKAN"
                          className="w-full text-xs font-semibold rounded-lg border border-gray-300 p-2.5 uppercase focus:ring-2 focus:ring-brand-500 font-serif"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-gray-700 mb-1">Tahun Pelajaran / Akademik:</label>
                          <input
                            type="text"
                            value={skData.tahunAjaran || ""}
                            onChange={(e) => setSkData({ ...skData, tahunAjaran: e.target.value })}
                            placeholder="Contoh: 2026/2027"
                            className="w-full text-xs rounded-lg border border-gray-300 p-2"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-gray-700 mb-1">Tempat Penetapan:</label>
                          <input
                            type="text"
                            value={skData.tempatPenetapan || "Pasuruan"}
                            onChange={(e) => setSkData({ ...skData, tempatPenetapan: e.target.value })}
                            placeholder="Pasuruan"
                            className="w-full text-xs rounded-lg border border-gray-300 p-2"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Sub-Section 2: Konsiderans (Menimbang, Mengingat, Memperhatikan) */}
                  <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-4">
                    <span className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-brand-600" />
                      B. Konsiderans Surat Keputusan
                    </span>

                    {/* Menimbang */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-gray-800">
                          Menimbang (Latar Belakang & Pertimbangan):
                        </label>
                        <button
                          type="button"
                          onClick={() => setSkData({ ...skData, menimbang: [...skData.menimbang, ""] })}
                          className="text-[11px] font-bold text-brand-700 hover:text-brand-900 flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Tambah Butir
                        </button>
                      </div>
                      {skData.menimbang.map((item, idx) => {
                        const letter = ["a", "b", "c", "d", "e", "f"][idx] || String(idx + 1);
                        return (
                          <div key={idx} className="flex items-start gap-2">
                            <span className="w-5 text-xs font-bold text-gray-600 mt-2">{letter}.</span>
                            <textarea
                              rows={2}
                              value={item}
                              onChange={(e) => {
                                const upd = [...skData.menimbang];
                                upd[idx] = e.target.value;
                                setSkData({ ...skData, menimbang: upd });
                              }}
                              className="flex-1 text-xs rounded-lg border border-gray-300 p-2 focus:ring-2 focus:ring-brand-500 font-serif leading-relaxed"
                              placeholder="Isi butir pertimbangan..."
                            />
                            <button
                              type="button"
                              onClick={() => setSkData({ ...skData, menimbang: skData.menimbang.filter((_, i) => i !== idx) })}
                              className="text-rose-500 hover:text-rose-700 p-1 mt-1.5"
                              title="Hapus butir"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {/* Mengingat */}
                    <div className="space-y-2 pt-2 border-t border-gray-100">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-gray-800">
                          Mengingat (Dasar Hukum & Peraturan Perundang-undangan):
                        </label>
                        <button
                          type="button"
                          onClick={() => setSkData({ ...skData, mengingat: [...skData.mengingat, ""] })}
                          className="text-[11px] font-bold text-brand-700 hover:text-brand-900 flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Tambah Dasar Hukum
                        </button>
                      </div>
                      {skData.mengingat.map((item, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <span className="w-5 text-xs font-bold text-gray-600 mt-2">{idx + 1}.</span>
                          <textarea
                            rows={2}
                            value={item}
                            onChange={(e) => {
                              const upd = [...skData.mengingat];
                              upd[idx] = e.target.value;
                              setSkData({ ...skData, mengingat: upd });
                            }}
                            className="flex-1 text-xs rounded-lg border border-gray-300 p-2 focus:ring-2 focus:ring-brand-500 font-serif leading-relaxed"
                            placeholder="Contoh: Undang-Undang RI Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;"
                          />
                          <button
                            type="button"
                            onClick={() => setSkData({ ...skData, mengingat: skData.mengingat.filter((_, i) => i !== idx) })}
                            className="text-rose-500 hover:text-rose-700 p-1 mt-1.5"
                            title="Hapus dasar hukum"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Memperhatikan */}
                    <div className="space-y-2 pt-2 border-t border-gray-100">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-gray-800">
                          Memperhatikan (Surat Keputusan / Notulen Rapat / Kalender):
                        </label>
                        <button
                          type="button"
                          onClick={() => setSkData({ ...skData, memperhatikan: [...skData.memperhatikan, ""] })}
                          className="text-[11px] font-bold text-brand-700 hover:text-brand-900 flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Tambah Butir
                        </button>
                      </div>
                      {skData.memperhatikan.map((item, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <span className="w-5 text-xs font-bold text-gray-600 mt-2">{idx + 1}.</span>
                          <input
                            type="text"
                            value={item}
                            onChange={(e) => {
                              const upd = [...skData.memperhatikan];
                              upd[idx] = e.target.value;
                              setSkData({ ...skData, memperhatikan: upd });
                            }}
                            className="flex-1 text-xs rounded-lg border border-gray-300 p-2 focus:ring-2 focus:ring-brand-500 font-serif"
                            placeholder="Contoh: Keputusan Kepala Dinas Pendidikan Provinsi Jawa Timur..."
                          />
                          <button
                            type="button"
                            onClick={() => setSkData({ ...skData, memperhatikan: skData.memperhatikan.filter((_, i) => i !== idx) })}
                            className="text-rose-500 hover:text-rose-700 p-1 mt-1.5"
                            title="Hapus butir"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Sub-Section 3: Diktum MEMUTUSKAN */}
                  <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                        <CheckSquare className="w-3.5 h-3.5 text-brand-600" />
                        C. Diktum Putusan (MEMUTUSKAN / Menetapkan)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const labels = ["Pertama", "Kedua", "Ketiga", "Keempat", "Kelima", "Keenam", "Ketujuh"];
                          const nextLabel = labels[skData.diktum.length] || `Ke-${skData.diktum.length + 1}`;
                          setSkData({
                            ...skData,
                            diktum: [...skData.diktum, { poin: nextLabel, teks: "" }],
                          });
                        }}
                        className="text-[11px] font-bold text-brand-700 hover:text-brand-900 flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" /> Tambah Diktum
                      </button>
                    </div>

                    <div className="space-y-3">
                      {skData.diktum.map((item, idx) => (
                        <div key={idx} className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <input
                              type="text"
                              value={item.poin}
                              onChange={(e) => {
                                const upd = [...skData.diktum];
                                upd[idx].poin = e.target.value;
                                setSkData({ ...skData, diktum: upd });
                              }}
                              className="w-32 text-xs font-bold rounded-lg border border-gray-300 px-2 py-1 bg-white"
                              placeholder="Poin"
                            />
                            <button
                              type="button"
                              onClick={() => setSkData({ ...skData, diktum: skData.diktum.filter((_, i) => i !== idx) })}
                              className="text-rose-500 hover:text-rose-700 p-1"
                              title="Hapus diktum"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <textarea
                            rows={2}
                            value={item.teks}
                            onChange={(e) => {
                              const upd = [...skData.diktum];
                              upd[idx].teks = e.target.value;
                              setSkData({ ...skData, diktum: upd });
                            }}
                            className="w-full text-xs rounded-lg border border-gray-300 p-2 bg-white focus:ring-2 focus:ring-brand-500 font-serif leading-relaxed"
                            placeholder="Isi ketetapan putusan..."
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Sub-Section 4: Lampiran I (Susunan Tim) */}
                  <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                          <TableIcon className="w-3.5 h-3.5 text-brand-600" />
                          D. Lampiran I: Susunan Tim Pelaksana Supervisi
                        </span>
                        <span className="text-[11px] text-gray-500">
                          Daftar personil, jabatan dinas, dan jabatan dalam tim supervisi
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextNo = skData.lampiran1Rows.length + 1;
                          setSkData({
                            ...skData,
                            lampiran1Rows: [
                              ...skData.lampiran1Rows,
                              { no: nextNo, nama: "", jabatanDinas: "Guru", jabatanTim: "Anggota" },
                            ],
                          });
                        }}
                        className="text-[11px] font-bold text-brand-700 hover:text-brand-900 flex items-center gap-1 bg-brand-50 border border-brand-200 px-2.5 py-1 rounded-lg"
                      >
                        <Plus className="w-3 h-3" /> Tambah Personil
                      </button>
                    </div>

                    <div className="space-y-2">
                      <div className="grid grid-cols-12 gap-2 text-[11px] font-bold text-gray-600 px-1">
                        <span className="col-span-1 text-center">No</span>
                        <span className="col-span-4">Nama Lengkap & Gelar</span>
                        <span className="col-span-3">Jabatan Dinas</span>
                        <span className="col-span-3">Jabatan Tim</span>
                        <span className="col-span-1 text-center">Aksi</span>
                      </div>

                      {skData.lampiran1Rows.map((row, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50/60 p-2 rounded-lg border border-slate-200">
                          <span className="col-span-1 text-xs font-bold text-center text-gray-700">{idx + 1}</span>
                          <input
                            type="text"
                            value={row.nama}
                            onChange={(e) => {
                              const upd = [...skData.lampiran1Rows];
                              upd[idx].nama = e.target.value;
                              setSkData({ ...skData, lampiran1Rows: upd });
                            }}
                            placeholder="Nama & Gelar"
                            className="col-span-4 text-xs font-semibold rounded border border-gray-300 p-1.5 bg-white"
                          />
                          <input
                            type="text"
                            value={row.jabatanDinas}
                            onChange={(e) => {
                              const upd = [...skData.lampiran1Rows];
                              upd[idx].jabatanDinas = e.target.value;
                              setSkData({ ...skData, lampiran1Rows: upd });
                            }}
                            placeholder="Jabatan Dinas"
                            className="col-span-3 text-xs rounded border border-gray-300 p-1.5 bg-white"
                          />
                          <input
                            type="text"
                            value={row.jabatanTim}
                            onChange={(e) => {
                              const upd = [...skData.lampiran1Rows];
                              upd[idx].jabatanTim = e.target.value;
                              setSkData({ ...skData, lampiran1Rows: upd });
                            }}
                            placeholder="Jabatan Tim"
                            className="col-span-3 text-xs font-semibold rounded border border-gray-300 p-1.5 bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => setSkData({ ...skData, lampiran1Rows: skData.lampiran1Rows.filter((_, i) => i !== idx) })}
                            className="col-span-1 text-rose-500 hover:text-rose-700 p-1 flex justify-center"
                            title="Hapus baris"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Sub-Section 5: Lampiran II (Uraian Tugas Kepanitiaan) */}
                  <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                          <Bookmark className="w-3.5 h-3.5 text-brand-600" />
                          E. Lampiran II: Uraian Tugas Kepanitiaan
                        </span>
                        <span className="text-[11px] text-gray-500">
                          Rincian tugas dan fungsi tiap jabatan dalam tim supervisi
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextNo = skData.lampiran2Rows.length + 1;
                          setSkData({
                            ...skData,
                            lampiran2Rows: [
                              ...skData.lampiran2Rows,
                              { no: nextNo, jabatan: "", uraianTugas: "" },
                            ],
                          });
                        }}
                        className="text-[11px] font-bold text-brand-700 hover:text-brand-900 flex items-center gap-1 bg-brand-50 border border-brand-200 px-2.5 py-1 rounded-lg"
                      >
                        <Plus className="w-3 h-3" /> Tambah Uraian Tugas
                      </button>
                    </div>

                    <div className="space-y-3">
                      {skData.lampiran2Rows.map((row, idx) => (
                        <div key={idx} className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-gray-700">{idx + 1}.</span>
                              <input
                                type="text"
                                value={row.jabatan}
                                onChange={(e) => {
                                  const upd = [...skData.lampiran2Rows];
                                  upd[idx].jabatan = e.target.value;
                                  setSkData({ ...skData, lampiran2Rows: upd });
                                }}
                                className="text-xs font-bold rounded-lg border border-gray-300 px-2.5 py-1 bg-white w-56"
                                placeholder="Jabatan dalam Kepanitiaan"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => setSkData({ ...skData, lampiran2Rows: skData.lampiran2Rows.filter((_, i) => i !== idx) })}
                              className="text-rose-500 hover:text-rose-700 p-1"
                              title="Hapus jabatan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <textarea
                            rows={3}
                            value={row.uraianTugas}
                            onChange={(e) => {
                              const upd = [...skData.lampiran2Rows];
                              upd[idx].uraianTugas = e.target.value;
                              setSkData({ ...skData, lampiran2Rows: upd });
                            }}
                            className="w-full text-xs rounded-lg border border-gray-300 p-2.5 bg-white focus:ring-2 focus:ring-brand-500 font-serif leading-relaxed"
                            placeholder="Rincian uraian tugas (gunakan nomor 1., 2., dst bila banyak butir)..."
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TABEL TYPE A: JADWAL PELAKSANAAN */}
              {tipeTabel === "jadwal_pelaksanaan" && (
                <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3 animate-in fade-in-50">
                  <span className="text-xs font-bold text-brand-900 block">
                    Isi Rincian Jadwal Pelaksanaan:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Hari:</label>
                      <input
                        type="text"
                        value={jadwalData.hari}
                        onChange={(e) => setJadwalData({ ...jadwalData, hari: e.target.value })}
                        placeholder="Contoh: Sabtu"
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Tanggal Pelaksanaan:</label>
                      <input
                        type="text"
                        value={jadwalData.tanggal}
                        onChange={(e) => setJadwalData({ ...jadwalData, tanggal: e.target.value })}
                        placeholder="Contoh: 3 Januari 2026"
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Pukul / Waktu:</label>
                      <input
                        type="text"
                        value={jadwalData.waktu}
                        onChange={(e) => setJadwalData({ ...jadwalData, waktu: e.target.value })}
                        placeholder="Contoh: 09.00 WIB s.d selesai"
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Tempat:</label>
                      <input
                        type="text"
                        value={jadwalData.tempat}
                        onChange={(e) => setJadwalData({ ...jadwalData, tempat: e.target.value })}
                        placeholder="Contoh: Ruang Rapat Pimpinan SMK"
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block font-semibold text-gray-700">Agenda / Acara Kegiatan:</label>
                        <span className="text-[10px] text-amber-800 font-medium bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                          Mendukung 1 acara atau daftar berurutan (1, 2, 3...)
                        </span>
                      </div>
                      <textarea
                        rows={4}
                        value={jadwalData.agenda}
                        onChange={(e) => setJadwalData({ ...jadwalData, agenda: e.target.value })}
                        placeholder={"Contoh:\n1. Penetapan & Sosialisasi Struktur Organisasi dan Pembagian Tugas TA 2026/2027\n2. Sosialisasi Kurikulum Satuan Pendidikan (KSP) & Peraturan Akademik SMK\n3. Sosialisasi Buku Saku Pegawai & Buku Panduan Santri"}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2.5 font-sans focus:ring-2 focus:ring-brand-500 leading-relaxed"
                      />
                      <p className="text-[10px] text-gray-500 mt-1">
                        Tips: Tekan Enter untuk membuat baris baru. Format nomor otomatis (1., 2., dst.) akan tersusun rapi dengan nomor dan teks yang sejajar pada dokumen A4.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* TABEL TYPE B: SPPD RESMI 10 BUTIR */}
              {tipeTabel === "sppd_resmi" && (
                <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3 animate-in fade-in-50 text-xs">
                  <div className="flex items-center justify-between border-b pb-2">
                    <span className="text-xs font-bold text-brand-900 block">
                      Formulir Isian SPPD Resmi (10 Butir Standar & Lembar Visum):
                    </span>
                    <span className="text-[10px] bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded">
                      Lembar Depan & Belakang
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">1. Pejabat yang Memberi Perintah:</label>
                      <input
                        type="text"
                        value={sppdData.pejabat}
                        onChange={(e) => setSppdData({ ...sppdData, pejabat: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Contoh: Kepala SMK Bayt Al-Hikmah"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">2. Nama Pegawai yang Diperintahkan:</label>
                      <input
                        type="text"
                        value={sppdData.pegawai}
                        onChange={(e) => setSppdData({ ...sppdData, pegawai: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2 font-bold"
                        placeholder="Contoh: Moh. Nasih Aminulloh, S.Mat, M.Si"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">NIY / NUPTK Pegawai:</label>
                      <input
                        type="text"
                        value={sppdData.niyPegawai}
                        onChange={(e) => setSppdData({ ...sppdData, niyPegawai: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2 font-mono"
                        placeholder="Contoh: 23060333"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">3a. Pangkat dan Golongan:</label>
                      <input
                        type="text"
                        value={sppdData.pangkat}
                        onChange={(e) => setSppdData({ ...sppdData, pangkat: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Isi jika ada, atau '-'"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">3b. Jabatan / Instansi:</label>
                      <input
                        type="text"
                        value={sppdData.jabatanPegawai}
                        onChange={(e) => setSppdData({ ...sppdData, jabatanPegawai: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Contoh: Guru Produktif SMK Bayt Al-Hikmah"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">3c. Tingkat Biaya Perjalanan Dinas:</label>
                      <input
                        type="text"
                        value={sppdData.tingkatBiaya}
                        onChange={(e) => setSppdData({ ...sppdData, tingkatBiaya: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Contoh: Sesuai Standar Yayasan / BOSP"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-gray-700 mb-1">4. Maksud Perjalanan Dinas:</label>
                      <textarea
                        rows={2}
                        value={sppdData.maksud}
                        onChange={(e) => setSppdData({ ...sppdData, maksud: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Contoh: Pendampingan Siswa PKL / Mengikuti Workshop"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">5. Alat Angkutan yang Dipergunakan:</label>
                      <input
                        type="text"
                        value={sppdData.transportasi}
                        onChange={(e) => setSppdData({ ...sppdData, transportasi: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Kendaraan Umum / Kendaraan Pribadi / Kendaraan Dinas"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">6a. Tempat Berangkat:</label>
                      <input
                        type="text"
                        value={sppdData.tempatBerangkat}
                        onChange={(e) => setSppdData({ ...sppdData, tempatBerangkat: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="SMK Bayt Al-Hikmah, Kota Pasuruan"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">6b. Tempat Tujuan:</label>
                      <input
                        type="text"
                        value={sppdData.tempatTujuan}
                        onChange={(e) => setSppdData({ ...sppdData, tempatTujuan: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Nama Instansi/Perusahaan Tujuan, Kota/Kabupaten"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">7a. Lamanya Perjalanan Dinas:</label>
                      <input
                        type="text"
                        value={sppdData.durasi}
                        onChange={(e) => setSppdData({ ...sppdData, durasi: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Contoh: 1 (satu) hari"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">7b. Tanggal Berangkat:</label>
                      <input
                        type="text"
                        value={sppdData.tglBerangkat}
                        onChange={(e) => setSppdData({ ...sppdData, tglBerangkat: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Contoh: 14 Januari 2026"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">7c. Tanggal Harus Kembali:</label>
                      <input
                        type="text"
                        value={sppdData.tglKembali}
                        onChange={(e) => setSppdData({ ...sppdData, tglKembali: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Contoh: 14 Januari 2026"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-gray-700 mb-1">
                        8. Pengikut (Format: Nama - Keterangan):
                      </label>
                      <textarea
                        rows={2}
                        value={sppdData.pengikut}
                        onChange={(e) => setSppdData({ ...sppdData, pengikut: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2 font-mono"
                        placeholder="Contoh: 1. Muhammad Alif - Siswa PKL (atau isi '-' jika tidak ada)"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">9a. Pembebanan Anggaran (Instansi):</label>
                      <input
                        type="text"
                        value={sppdData.instansiBeban}
                        onChange={(e) => setSppdData({ ...sppdData, instansiBeban: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="SMK Bayt Al-Hikmah"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">9b. Mata Anggaran / Akun:</label>
                      <input
                        type="text"
                        value={sppdData.mataAnggaran}
                        onChange={(e) => setSppdData({ ...sppdData, mataAnggaran: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Dana BOSP / Anggaran Rutin Yayasan"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">10. Keterangan Lain-Lain:</label>
                      <input
                        type="text"
                        value={sppdData.keterangan}
                        onChange={(e) => setSppdData({ ...sppdData, keterangan: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Surat Tugas Nomor: .../ST/SMK-BAYHI/XI/2026"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Catatan Lain-Lain (Lembar Belakang Visum):</label>
                      <input
                        type="text"
                        value={sppdData.catatanLain}
                        onChange={(e) => setSppdData({ ...sppdData, catatanLain: e.target.value })}
                        className="w-full text-xs rounded-lg border border-gray-300 p-2"
                        placeholder="Isi '-' jika tidak ada"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TABEL TYPE C: DAFTAR SISWA DINAMIS */}
              {tipeTabel === "daftar_siswa" && (
                <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3 animate-in fade-in-50 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-brand-900">Daftar Baris Siswa:</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSiswaData([
                          ...siswaData,
                          {
                            no: siswaData.length + 1,
                            nama: "",
                            nisn: "",
                            kelas: "XII DKV",
                            keahlian: "Desain Komunikasi Visual",
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:text-brand-900 bg-brand-50 px-2.5 py-1 rounded-lg border border-brand-200"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Siswa
                    </button>
                  </div>

                  <div className="space-y-2">
                    {siswaData.map((row, idx) => (
                      <div key={idx} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-12 gap-2 items-center">
                        <span className="col-span-1 font-bold text-center text-gray-500">{idx + 1}</span>
                        <input
                          type="text"
                          value={row.nama}
                          onChange={(e) => {
                            const updated = [...siswaData];
                            updated[idx].nama = e.target.value;
                            setSiswaData(updated);
                          }}
                          placeholder="Nama Siswa"
                          className="col-span-4 text-xs rounded border border-gray-300 p-1.5"
                        />
                        <input
                          type="text"
                          value={row.nisn}
                          onChange={(e) => {
                            const updated = [...siswaData];
                            updated[idx].nisn = e.target.value;
                            setSiswaData(updated);
                          }}
                          placeholder="NISN"
                          className="col-span-3 text-xs rounded border border-gray-300 p-1.5"
                        />
                        <input
                          type="text"
                          value={row.kelas}
                          onChange={(e) => {
                            const updated = [...siswaData];
                            updated[idx].kelas = e.target.value;
                            setSiswaData(updated);
                          }}
                          placeholder="Kelas"
                          className="col-span-2 text-xs rounded border border-gray-300 p-1.5"
                        />
                        <button
                          type="button"
                          onClick={() => setSiswaData(siswaData.filter((_, i) => i !== idx))}
                          className="col-span-2 text-rose-600 hover:text-rose-800 p-1 flex justify-center"
                          title="Hapus Baris"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TABEL TYPE D: PENGANTAR BERKAS DINAMIS */}
              {tipeTabel === "pengantar_berkas" && (
                <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3 animate-in fade-in-50 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-brand-900">Daftar Berkas Pengantar:</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPengantarData([
                          ...pengantarData,
                          {
                            no: pengantarData.length + 1,
                            jenisSurat: "",
                            banyak: "1 (satu) Berkas",
                            keterangan: "Dikirim dengan hormat untuk mendapatkan periksa.",
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:text-brand-900 bg-brand-50 px-2.5 py-1 rounded-lg border border-brand-200"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Berkas
                    </button>
                  </div>

                  <div className="space-y-2">
                    {pengantarData.map((row, idx) => (
                      <div key={idx} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-gray-700">Berkas #{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => setPengantarData(pengantarData.filter((_, i) => i !== idx))}
                            className="text-rose-600 hover:text-rose-800 text-xs flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Hapus
                          </button>
                        </div>
                        <input
                          type="text"
                          value={row.jenisSurat}
                          onChange={(e) => {
                            const updated = [...pengantarData];
                            updated[idx].jenisSurat = e.target.value;
                            setPengantarData(updated);
                          }}
                          placeholder="Nama/Jenis Dokumen..."
                          className="w-full text-xs rounded border border-gray-300 p-1.5"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={row.banyak}
                            onChange={(e) => {
                              const updated = [...pengantarData];
                              updated[idx].banyak = e.target.value;
                              setPengantarData(updated);
                            }}
                            placeholder="Jumlah (misal: 1 Bendel)"
                            className="text-xs rounded border border-gray-300 p-1.5"
                          />
                          <input
                            type="text"
                            value={row.keterangan}
                            onChange={(e) => {
                              const updated = [...pengantarData];
                              updated[idx].keterangan = e.target.value;
                              setPengantarData(updated);
                            }}
                            placeholder="Keterangan..."
                            className="text-xs rounded border border-gray-300 p-1.5"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TABEL TYPE E: OUTING CLASS */}
              {tipeTabel === "outing_class" && (
                <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3 animate-in fade-in-50 text-xs">
                  <span className="font-bold text-brand-900 block">Rincian Lokasi Outing Class & Pendamping:</span>
                  <div className="space-y-3">
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Waktu Pelaksanaan:</label>
                      <input
                        type="text"
                        value={outingData[0]?.waktu || ""}
                        onChange={(e) => {
                          const updated = [...outingData];
                          updated[0].waktu = e.target.value;
                          setOutingData(updated);
                        }}
                        className="w-full text-xs rounded border border-gray-300 p-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Daftar Pendamping:</label>
                      <textarea
                        rows={3}
                        value={outingData[0]?.pendamping || ""}
                        onChange={(e) => {
                          const updated = [...outingData];
                          updated[0].pendamping = e.target.value;
                          setOutingData(updated);
                        }}
                        className="w-full text-xs rounded border border-gray-300 p-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Tempat Tujuan (Putra / Putri):</label>
                      <textarea
                        rows={3}
                        value={outingData[0]?.tempat || ""}
                        onChange={(e) => {
                          const updated = [...outingData];
                          updated[0].tempat = e.target.value;
                          setOutingData(updated);
                        }}
                        className="w-full text-xs rounded border border-gray-300 p-2 font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TABEL TYPE F: RINCIAN CATERING */}
              {tipeTabel === "rincian_catering" && (
                <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3 animate-in fade-in-50 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-brand-900">Rincian Biaya Santri:</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCateringData([
                          ...cateringData,
                          {
                            santriJk: "Putra",
                            tglPkl: "Januari 2026",
                            jmlSantri: "4",
                            jmlHari: "6",
                            volume: "3 kali @ Rp 4.800",
                            nominal: "Rp 345.600",
                            tglCatering: "11 Januari 2026",
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:text-brand-900 bg-brand-50 px-2.5 py-1 rounded-lg border border-brand-200"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Baris
                    </button>
                  </div>
                  <div className="space-y-2">
                    {cateringData.map((row, idx) => (
                      <div key={idx} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={row.santriJk}
                          onChange={(e) => {
                            const upd = [...cateringData];
                            upd[idx].santriJk = e.target.value;
                            setCateringData(upd);
                          }}
                          placeholder="Putra/Putri"
                          className="col-span-2 text-xs rounded border border-gray-300 p-1"
                        />
                        <input
                          type="text"
                          value={row.tglPkl}
                          onChange={(e) => {
                            const upd = [...cateringData];
                            upd[idx].tglPkl = e.target.value;
                            setCateringData(upd);
                          }}
                          placeholder="Tgl PKL"
                          className="col-span-3 text-xs rounded border border-gray-300 p-1"
                        />
                        <input
                          type="text"
                          value={row.volume}
                          onChange={(e) => {
                            const upd = [...cateringData];
                            upd[idx].volume = e.target.value;
                            setCateringData(upd);
                          }}
                          placeholder="Volume"
                          className="col-span-3 text-xs rounded border border-gray-300 p-1"
                        />
                        <input
                          type="text"
                          value={row.nominal}
                          onChange={(e) => {
                            const upd = [...cateringData];
                            upd[idx].nominal = e.target.value;
                            setCateringData(upd);
                          }}
                          placeholder="Nominal"
                          className="col-span-3 text-xs rounded border border-gray-300 p-1 font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => setCateringData(cateringData.filter((_, i) => i !== idx))}
                          className="col-span-1 text-rose-600 hover:text-rose-800 p-1 flex justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Section 4: Model Pengesahan & Tanda Tangan */}
            <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-4">
              <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-gray-100">
                <PenTool className="w-3.5 h-3.5 text-brand-600" />
                4. Model Tanda Tangan & Tembusan
              </h3>

              {tipeTabel === "sk_susunan_tim" && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <p className="text-[11px] leading-relaxed">
                    <strong>Format Tanda Tangan Resmi SK:</strong> Tanda tangan dan stempel resmi Kepala Sekolah secara otomatis disematkan pada setiap lembar (Lembar Pokok SK, Lampiran I, dan Lampiran II) sesuai ketentuan resmi surat keputusan.
                  </p>
                </div>
              )}

              {/* Model TTD Selector */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Format Penandatangan Dokumen:
                </label>
                <select
                  value={modelTtd}
                  onChange={(e) => setModelTtd(e.target.value as ModelTandaTangan)}
                  className="w-full text-xs font-semibold rounded-xl border border-gray-300 p-2.5 bg-white focus:ring-2 focus:ring-brand-500"
                >
                  <option value="1_kepsek">1 Pihak: Kepala SMK Bayt Al-Hikmah (Standar Resmi)</option>
                  <option value="2_cabdin">2 Pihak: Mengetahui Kepala Cabang Dinas Pendidikan (Kiri) + Kepala Sekolah (Kanan)</option>
                  <option value="2_yayasan">2 Pihak: Mengetahui Direktur Pendidikan Yayasan (Kiri) + Kepala Sekolah (Kanan)</option>
                  <option value="3_bank_jatim">3 Pihak: Surat Kuasa Bank Jatim (Penerima Kuasa + Kepala SMKS + Bendahara BOS)</option>
                  <option value="sp_kedisiplinan">3 Pihak: Surat Peringatan SP (Penerima SP + Kepala Sekolah + Mengetahui Wadir)</option>
                </select>
              </div>

              {/* Salam Penutup Pilihan */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Pilihan Kalimat Penutup & Doa:
                </label>
                <select
                  value={jenisPenutup}
                  onChange={(e) => setJenisPenutup(e.target.value)}
                  className="w-full text-xs rounded-xl border border-gray-300 p-2 bg-white focus:ring-2 focus:ring-brand-500"
                >
                  <option value="undangan">Format Surat Undangan ("Demikian undangan ini...")</option>
                  <option value="permohonan">Format Permohonan ("Demikian surat permohonan dari kami...")</option>
                  <option value="tugas">Format Surat Tugas ("Demikian surat tugas ini diberikan...")</option>
                  <option value="keterangan">Format Keterangan / Rekomendasi ("Demikian surat keterangan ini...")</option>
                  <option value="pemberitahuan">Format Pemberitahuan Umum</option>
                  <option value="peringatan">Format Surat Peringatan / Evaluasi</option>
                </select>
              </div>

              {/* Tembusan Dinamis */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Tembusan Surat (Opsional):
                </label>
                <div className="space-y-1.5 mb-2">
                  {tembusanList.map((t, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg text-xs">
                      <span className="text-gray-800">{t}</span>
                      <button
                        type="button"
                        onClick={() => setTembusanList(tembusanList.filter((_, i) => i !== idx))}
                        className="text-rose-500 hover:text-rose-700 p-0.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTembusanInput}
                    onChange={(e) => setNewTembusanInput(e.target.value)}
                    placeholder="Tambah tembusan baru (Contoh: Arsip)"
                    className="flex-1 text-xs rounded-xl border border-gray-300 px-3 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newTembusanInput.trim()) {
                        const prefix = `${tembusanList.length + 1}. `;
                        setTembusanList([...tembusanList, prefix + newTembusanInput.trim()]);
                        setNewTembusanInput("");
                      }
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl border border-slate-300"
                  >
                    Tambah
                  </button>
                </div>
              </div>
            </div>

            {/* Submission Status */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-gray-800 block">
                  Status Pengajuan Dokumen:
                </span>
                <span className="text-[11px] text-gray-500">
                  Pilih "Menunggu Persetujuan" agar otomatis masuk ke antrean TTD Kepala Sekolah.
                </span>
              </div>

              <select
                value={statusTujuan}
                onChange={(e) => setStatusTujuan(e.target.value as StatusSuratKeluar)}
                className="text-xs font-semibold rounded-lg border border-gray-300 px-3 py-1.5 bg-white focus:ring-2 focus:ring-brand-500"
              >
                <option value="menunggu_persetujuan">Menunggu Persetujuan (Kepsek)</option>
                <option value="draft">Simpan Sebagai Draf Internal</option>
              </select>
            </div>

            {/* Submit Action Buttons */}
            <div className="pt-2 flex items-center justify-end gap-3">
              <Link
                href="/surat-keluar"
                className="px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                Batal
              </Link>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 text-xs font-bold text-white bg-brand-700 hover:bg-brand-800 disabled:opacity-50 rounded-xl shadow-sm hover:shadow transition-all flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                {isSubmitting ? "Menyimpan Dokumen..." : "Simpan & Ajukan Surat Keluar"}
              </button>
            </div>
          </form>
        </div>

        {/* ================= RIGHT COLUMN: REAL-TIME LIVE PREVIEW ================= */}
        <div className="w-full lg:w-5/12 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <div className="flex items-center gap-2 text-brand-900 font-bold text-xs uppercase tracking-wider">
              <Eye className="w-4 h-4 text-gold-600" />
              <span>Pratinjau Hasil Akhir Dokumen</span>
            </div>
            <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold px-2 py-0.5 rounded">
              Ukuran Kertas: F4 / Folio (215 x 330 mm)
            </span>
          </div>

          {/* Letter Sheet Simulation */}
          <style jsx global>{`
            .sk-page-lampiran {
              margin-top: 24px !important;
              padding-top: 14px !important;
              border-top: 2px dashed #94a3b8 !important;
              position: relative;
            }
            .sk-page-lampiran-1::before {
              content: "--- HALAMAN 3: LAMPIRAN I (SUSUNAN TIM) ---";
              display: block;
              text-align: center;
              font-size: 8pt;
              font-weight: bold;
              color: #64748b;
              margin-bottom: 10px;
              font-family: ui-sans-serif, system-ui, sans-serif;
            }
            .sk-page-lampiran-2::before {
              content: "--- HALAMAN 4: LAMPIRAN II (URAIAN TUGAS) ---";
              display: block;
              text-align: center;
              font-size: 8pt;
              font-weight: bold;
              color: #64748b;
              margin-bottom: 10px;
              font-family: ui-sans-serif, system-ui, sans-serif;
            }
          `}</style>
          <div
            className="bg-white border border-gray-300 rounded-xl p-5 shadow-sm surat-resmi text-[11px] text-gray-900 leading-relaxed overflow-hidden"
            style={{ fontFamily: '"Times New Roman", Times, "Nimbus Roman No9 L", Georgia, serif' }}
          >
            {/* Kop Surat Resmi (Sesuai Pilihan: Tradisional atau Modern TP 2027/2028) */}
            <OfficialKopSurat variant={kopVariant} />

            {/* FORMAT B: JUDUL TENGAH (Kecuali SPPD & SK yang telah memiliki header tabel lembar ke & judul sendiri) */}
            {layoutFormat === "judul_tengah" && tipeTabel !== "sppd_resmi" && tipeTabel !== "sk_susunan_tim" && (
              <div className="text-center my-3">
                <h2 className="text-[13pt] font-bold uppercase underline tracking-wider text-black">
                  {judulSurat || perihal || "SURAT RESMI"}
                </h2>
                <p className="text-[10pt] font-medium text-black mt-0.5">
                  Nomor: {effectiveNomorSurat}
                </p>
              </div>
            )}

            {/* FORMAT A: KORESPONDENSI DINAS (Kecuali SPPD & SK Resmi) */}
            {layoutFormat === "korespondensi" && tipeTabel !== "sppd_resmi" && tipeTabel !== "sk_susunan_tim" && (
              <>
                <div className="mb-3 text-[11px]">
                  <table className="border-collapse">
                    <tbody>
                      <tr>
                        <td className="w-16 py-0.5 text-gray-700">Nomor</td>
                        <td className="w-3 py-0.5">:</td>
                        <td className="py-0.5 font-medium">{effectiveNomorSurat}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5 text-gray-700">Lampiran</td>
                        <td className="py-0.5">:</td>
                        <td className="py-0.5">{lampiran || "-"}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5 text-gray-700 align-top">Perihal</td>
                        <td className="py-0.5 align-top">:</td>
                        <td className="py-0.5 font-bold text-black">{perihal}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Destination */}
                <div className="mb-3 text-[11px] leading-snug">
                  <p>Kepada Yth.</p>
                  <p className="font-bold text-black">{tujuan || "[Penerima Surat]"}</p>
                  <p>Di tempat</p>
                </div>
              </>
            )}

            {/* Assembled Body Preview */}
            <div
              className="prose prose-sm max-w-none text-[11px] text-black mb-4 space-y-2 leading-relaxed text-justify"
              dangerouslySetInnerHTML={{ __html: alignParagraphsWithKeyValueTables(currentPreviewBody, effectiveNomorSurat) }}
            />

            {/* Signature Block Simulation (Hanya untuk selain SPPD dan SK) */}
            {tipeTabel !== "sppd_resmi" && tipeTabel !== "sk_susunan_tim" && (
              <SuratSignatureBlock
                modelTtd={modelTtd}
                tanggalSurat={tanggalSurat}
                namaKepsek={schoolSettings?.namaKepsek || "Mokhamat Ekhsan, S.Kom"}
                niyKepsek={schoolSettings?.niyKepsek || "14215094"}
                displayStamp={schoolSettings?.stempelUrl || STEMPEL_SEKOLAH_DATA_URL}
                displayTtd={schoolSettings?.ttdKepsekUrl || TTD_KEPSEK_DATA_URL}
                isApprovedOrHasTtd={true}
                isApprovedOrHasStempel={true}
                namaPenerima={tujuan}
                tembusan={tembusanList.filter(Boolean)}
                isPrint={false}
              />
            )}

            {/* Official Footer Accent Bar (Aktif bila Template Kop Modern TP 2027/2028 dipilih dan bukan SK) */}
            {tipeTabel !== "sk_susunan_tim" && <OfficialFooterSurat variant={kopVariant} isPrint={false} />}
          </div>
        </div>
      </div>
    </div>
  )}
</div>
);
}
