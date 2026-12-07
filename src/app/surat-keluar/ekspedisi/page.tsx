"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/context/AppDataContext";
import {
  formatIndonesianDate,
  formatIndonesianDateTime,
} from "@/lib/utils";
import {
  getStatusEkspedisiBadge,
  getMetodeEkspedisiLabel,
} from "@/lib/ekspedisiService";
import { SuratKeluar } from "@/lib/database.types";
import { EkspedisiModal } from "@/components/surat/EkspedisiModal";
import { OfficialKopSurat } from "@/components/kop-surat/OfficialKopSurat";
import { TTD_KEPSEK_DATA_URL, STEMPEL_SEKOLAH_DATA_URL } from "@/lib/seedData";
import {
  ArrowLeft,
  BookOpenCheck,
  Printer,
  RefreshCw,
  Search,
  Send,
  Eye,
  CheckCircle2,
  Clock,
  Truck,
  ExternalLink,
} from "lucide-react";

export default function BukuEkspedisiSuratKeluarPage() {
  const { currentUser } = useAuth();
  const {
    suratKeluar,
    ekspedisiMap,
    saveSuratKeluarEkspedisi,
    syncWithCloud,
    schoolSettings,
    addToast,
  } = useAppData();

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("semua");
  const [tahunFilter, setTahunFilter] = useState<string>("semua");
  const [isSyncing, setIsSyncing] = useState(false);
  const [activeModalSurat, setActiveModalSurat] = useState<SuratKeluar | null>(null);
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const years = Array.from(new Set(suratKeluar.map((s) => String(s.tahun)))).sort((a, b) =>
      b.localeCompare(a)
    );
    return years;
  }, [suratKeluar]);

  const enrichedList = useMemo(() => {
    return suratKeluar.map((surat) => ({
      surat,
      ekspedisi: ekspedisiMap[surat.id] || surat.ekspedisi || { status: "belum_dikirim" as const },
    }));
  }, [suratKeluar, ekspedisiMap]);

  const filteredList = useMemo(() => {
    return enrichedList.filter(({ surat, ekspedisi }) => {
      const q = searchTerm.toLowerCase();
      const matchSearch =
        !q ||
        surat.nomor_surat.toLowerCase().includes(q) ||
        surat.perihal.toLowerCase().includes(q) ||
        surat.tujuan.toLowerCase().includes(q) ||
        (ekspedisi.nama_penerima && ekspedisi.nama_penerima.toLowerCase().includes(q));

      const matchStatus =
        statusFilter === "semua" ? true : ekspedisi.status === statusFilter;

      const matchYear =
        tahunFilter === "semua" ? true : String(surat.tahun) === tahunFilter;

      return matchSearch && matchStatus && matchYear;
    });
  }, [enrichedList, searchTerm, statusFilter, tahunFilter]);

  const metrics = useMemo(() => {
    const total = enrichedList.length;
    const dikirim = enrichedList.filter((i) => i.ekspedisi.status === "dikirim").length;
    const dibaca = enrichedList.filter((i) => i.ekspedisi.status === "dibaca").length;
    const diterima = enrichedList.filter((i) => i.ekspedisi.status === "diterima").length;
    return { total, dikirim, dibaca, diterima };
  }, [enrichedList]);

  const handleRefreshSync = async () => {
    setIsSyncing(true);
    try {
      await syncWithCloud();
      addToast(
        "success",
        "Status Ekspedisi Diperbarui",
        "Data pelacakan baca dan tanda terima penerima terbaru telah dimuat dari server."
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const displayStamp = schoolSettings?.stempelUrl || STEMPEL_SEKOLAH_DATA_URL;
  const displayTtd = schoolSettings?.ttdKepsekUrl || TTD_KEPSEK_DATA_URL;
  const namaKepsek = schoolSettings?.namaKepsek || "Mokhamat Ekhsan, S.Kom";
  const niyKepsek = schoolSettings?.niyKepsek || "14215094";

  return (
    <>
      {/* ================================================================= */}
      {/* SCREEN VIEW (HIDDEN ON PRINT)                                     */}
      {/* ================================================================= */}
      <div className="space-y-6 pb-16 print:hidden">
        {/* Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div>
            <Link
              href="/surat-keluar"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-brand-800 mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Daftar Surat Keluar
            </Link>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <BookOpenCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-gray-900">
                  Buku Ekspedisi Surat Keluar
                </h1>
                <p className="text-xs text-gray-500">
                  Pelacakan waktu terima, status dibaca oleh penerima luar, serta bukti paraf/tanda terima resmi untuk supervisi Pengawas Cabdin.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleRefreshSync}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-700 ${isSyncing ? "animate-spin" : ""}`} />
              <span>Sinkron Status</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Buku Ekspedisi (F4)</span>
            </button>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-[11px] font-semibold text-gray-500 block">Total Surat Keluar</span>
            <span className="text-2xl font-extrabold text-gray-900 mt-1 block">{metrics.total}</span>
            <span className="text-[10.5px] text-gray-400">Terdaftar di agenda</span>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-amber-200 bg-amber-50/30 shadow-xs">
            <span className="text-[11px] font-semibold text-amber-800 block">Menunggu Dibaca</span>
            <span className="text-2xl font-extrabold text-amber-700 mt-1 block">{metrics.dikirim}</span>
            <span className="text-[10.5px] text-amber-600">Sudah dikirim ke tujuan</span>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-sky-200 bg-sky-50/30 shadow-xs">
            <span className="text-[11px] font-semibold text-sky-800 block">Sudah Dibaca (Tracer)</span>
            <span className="text-2xl font-extrabold text-sky-700 mt-1 block">{metrics.dibaca}</span>
            <span className="text-[10.5px] text-sky-600">Tautan dibuka penerima</span>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-emerald-200 bg-emerald-50/30 shadow-xs">
            <span className="text-[11px] font-semibold text-emerald-800 block">Diterima &amp; Terkonfirmasi</span>
            <span className="text-2xl font-extrabold text-emerald-700 mt-1 block">{metrics.diterima}</span>
            <span className="text-[10.5px] text-emerald-600">Ada bukti/paraf penerima</span>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row gap-3 items-center justify-between">
          <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full lg:w-auto">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari nomor surat, tujuan, perihal, penerima..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <select
              value={tahunFilter}
              onChange={(e) => setTahunFilter(e.target.value)}
              className="w-full sm:w-auto text-xs font-semibold px-3 py-2 rounded-xl border border-gray-200 bg-slate-50 text-gray-700 cursor-pointer"
            >
              <option value="semua">Semua Tahun</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto w-full lg:w-auto pb-1 lg:pb-0">
            {[
              { key: "semua", label: "Semua" },
              { key: "belum_dikirim", label: "Belum Dikirim" },
              { key: "dikirim", label: "Dikirim" },
              { key: "dibaca", label: "Dibaca" },
              { key: "diterima", label: "Diterima" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`text-xs px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  statusFilter === tab.key
                    ? "bg-emerald-800 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-bold uppercase tracking-wider text-[10.5px]">
                  <th className="py-3 px-3 text-center w-10">No</th>
                  <th className="py-3 px-3">No. Surat &amp; Tanggal</th>
                  <th className="py-3 px-3">Tujuan &amp; Perihal</th>
                  <th className="py-3 px-3">Status &amp; Metode</th>
                  <th className="py-3 px-3">Tracer Waktu Dibaca</th>
                  <th className="py-3 px-3">Penerima &amp; Paraf/Bukti</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-gray-400">
                      Tidak ada catatan ekspedisi surat keluar yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredList.map(({ surat, ekspedisi }, idx) => {
                    const badge = getStatusEkspedisiBadge(ekspedisi.status);
                    return (
                      <tr key={surat.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-3 text-center font-bold text-slate-500 align-top">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-3 align-top">
                          <div className="font-mono font-bold text-brand-900 bg-brand-50 border border-brand-200 px-2 py-0.5 rounded inline-block">
                            {surat.nomor_surat}
                          </div>
                          <div className="text-[11px] text-gray-500 mt-1">
                            Tgl: {formatIndonesianDate(surat.tanggal_surat)}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top max-w-xs">
                          <div className="font-bold text-gray-900">{surat.tujuan}</div>
                          <div className="text-[11px] text-gray-600 line-clamp-2 mt-0.5">
                            {surat.perihal}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top">
                          <span
                            className={`inline-block text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border ${badge.color}`}
                          >
                            {badge.label}
                          </span>
                          <div className="text-[10.5px] text-gray-500 mt-1">
                            {getMetodeEkspedisiLabel(ekspedisi.metode)}
                          </div>
                          {ekspedisi.dikirim_at && (
                            <div className="text-[10px] text-gray-400">
                              Kirim: {formatIndonesianDateTime(ekspedisi.dikirim_at)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top">
                          {ekspedisi.dibuka_at ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-800">
                                <Eye className="w-3.5 h-3.5 text-sky-600" />
                                {formatIndonesianDateTime(ekspedisi.dibuka_at)}
                              </span>
                              {ekspedisi.jumlah_dibuka && ekspedisi.jumlah_dibuka > 1 && (
                                <span className="block text-[10px] text-gray-500">
                                  Dibuka {ekspedisi.jumlah_dibuka}×
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-gray-400 italic">Belum tercatat</span>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top">
                          {ekspedisi.status === "diterima" || ekspedisi.nama_penerima ? (
                            <div className="space-y-1">
                              <div className="font-bold text-gray-900 text-[11px]">
                                {ekspedisi.nama_penerima || surat.tujuan}
                              </div>
                              {ekspedisi.jabatan_penerima && (
                                <div className="text-[10px] text-gray-500">
                                  {ekspedisi.jabatan_penerima}
                                </div>
                              )}
                              {ekspedisi.diterima_at && (
                                <div className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  {formatIndonesianDateTime(ekspedisi.diterima_at)}
                                </div>
                              )}
                              <div className="flex items-center gap-1.5 pt-0.5">
                                {ekspedisi.paraf_penerima_url && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewProofUrl(ekspedisi.paraf_penerima_url!)}
                                    className="border border-slate-200 rounded bg-white p-0.5 hover:border-emerald-400 cursor-pointer"
                                    title="Lihat Paraf Penerima"
                                  >
                                    <img
                                      src={ekspedisi.paraf_penerima_url}
                                      alt="Paraf"
                                      className="h-7 w-14 object-contain"
                                    />
                                  </button>
                                )}
                                {ekspedisi.foto_bukti_url && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewProofUrl(ekspedisi.foto_bukti_url!)}
                                    className="text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded hover:bg-blue-100 cursor-pointer"
                                  >
                                    Lihat Bukti Foto
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-gray-400 italic">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setActiveModalSurat(surat)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              <span>Ekspedisi</span>
                            </button>
                            <Link
                              href={`/surat-keluar/${surat.id}`}
                              className="p-1.5 text-slate-600 hover:text-brand-800 hover:bg-slate-100 rounded-lg border border-slate-200"
                              title="Lihat Detail Surat"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* PRINTABLE OFFICIAL BUKU EKSPEDISI SURAT KELUAR (F4 / FOLIO)       */}
      {/* ================================================================= */}
      <div
        className="hidden print:block w-full bg-white text-black"
        style={{ fontFamily: '"Times New Roman", Times, "Nimbus Roman No9 L", Georgia, serif' }}
      >
        <OfficialKopSurat className="mb-3" />

        <div className="text-center my-4">
          <h1 className="text-[13pt] font-bold uppercase tracking-wider underline underline-offset-4">
            BUKU EKSPEDISI SURAT KELUAR
          </h1>
          <p className="text-[10pt] font-semibold mt-1">
            SMK BAYT AL-HIKMAH PASURUAN {tahunFilter !== "semua" ? `• TAHUN ${tahunFilter}` : ""}
          </p>
        </div>

        <table className="w-full text-[9pt] border-collapse border border-black">
          <thead>
            <tr className="bg-gray-100 text-center font-bold">
              <th className="border border-black p-1.5 w-8">No</th>
              <th className="border border-black p-1.5 w-36">Nomor &amp; Tgl Surat</th>
              <th className="border border-black p-1.5">Tujuan &amp; Perihal Surat</th>
              <th className="border border-black p-1.5 w-28">Metode Kirim</th>
              <th className="border border-black p-1.5 w-28">Waktu Dibaca</th>
              <th className="border border-black p-1.5 w-36">Penerima &amp; Tgl Terima</th>
              <th className="border border-black p-1.5 w-24">Paraf / Bukti</th>
            </tr>
          </thead>
          <tbody>
            {filteredList.map(({ surat, ekspedisi }, idx) => (
              <tr key={surat.id} className="break-inside-avoid">
                <td className="border border-black p-1.5 text-center align-top">{idx + 1}</td>
                <td className="border border-black p-1.5 align-top">
                  <div className="font-bold">{surat.nomor_surat}</div>
                  <div className="text-[8pt]">{formatIndonesianDate(surat.tanggal_surat)}</div>
                </td>
                <td className="border border-black p-1.5 align-top">
                  <div className="font-bold">{surat.tujuan}</div>
                  <div className="text-[8.5pt]">{surat.perihal}</div>
                </td>
                <td className="border border-black p-1.5 align-top text-center text-[8pt]">
                  {getMetodeEkspedisiLabel(ekspedisi.metode)}
                  {ekspedisi.dikirim_at && (
                    <div className="mt-0.5">{formatIndonesianDateTime(ekspedisi.dikirim_at)}</div>
                  )}
                </td>
                <td className="border border-black p-1.5 align-top text-center text-[8pt]">
                  {ekspedisi.dibuka_at ? formatIndonesianDateTime(ekspedisi.dibuka_at) : "-"}
                </td>
                <td className="border border-black p-1.5 align-top text-[8.5pt]">
                  {ekspedisi.status === "diterima" || ekspedisi.nama_penerima ? (
                    <>
                      <div className="font-bold">{ekspedisi.nama_penerima || surat.tujuan}</div>
                      {ekspedisi.jabatan_penerima && (
                        <div className="text-[8pt]">{ekspedisi.jabatan_penerima}</div>
                      )}
                      {ekspedisi.diterima_at && (
                        <div className="text-[8pt]">{formatIndonesianDateTime(ekspedisi.diterima_at)}</div>
                      )}
                    </>
                  ) : (
                    <span>{getStatusEkspedisiBadge(ekspedisi.status).shortLabel}</span>
                  )}
                </td>
                <td className="border border-black p-1.5 align-middle text-center">
                  {ekspedisi.paraf_penerima_url ? (
                    <img
                      src={ekspedisi.paraf_penerima_url}
                      alt="Paraf"
                      className="h-9 w-20 object-contain mx-auto"
                    />
                  ) : ekspedisi.foto_bukti_url ? (
                    <span className="text-[8pt] italic font-semibold">Foto Bukti Terlampir</span>
                  ) : ekspedisi.status === "diterima" ? (
                    <span className="text-[8pt] font-bold">✓ Terkonfirmasi</span>
                  ) : (
                    <div className="h-8" />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Verification Signatures */}
        <div className="mt-6 pt-2 text-[10pt] break-inside-avoid">
          <div className="flex items-start justify-between">
            <div className="text-left w-64 space-y-0.5">
              <p className="invisible">Pasuruan</p>
              <p>Mengetahui,</p>
              <p className="font-bold">Kepala SMK Bayt Al-Hikmah,</p>
              <div className="relative h-[46px] my-1 flex items-center justify-start">
                {displayStamp && (
                  <img
                    src={displayStamp}
                    alt="Stempel Sekolah"
                    className="w-[110px] h-[110px] object-contain opacity-85 absolute -left-4 -top-[34px] mix-blend-multiply"
                  />
                )}
                {displayTtd && (
                  <img
                    src={displayTtd}
                    alt={`TTD ${namaKepsek}`}
                    className="w-[100px] h-[100px] object-contain absolute left-4 -top-[24px] z-10 mix-blend-multiply"
                  />
                )}
              </div>
              <p className="font-bold underline">{namaKepsek}</p>
              <p className="text-[9pt] font-mono">NIY. {niyKepsek}</p>
            </div>

            <div className="text-left w-64 space-y-0.5">
              <p>Pasuruan, {formatIndonesianDate(new Date().toISOString().split("T")[0])}</p>
              <p>Petugas Ekspedisi / Administrasi,</p>
              <p className="font-bold">Kepala Tata Usaha,</p>
              <div className="h-[46px] my-1" />
              <p className="font-bold underline">AINIYATUL FITRIYAH, S.S</p>
              <p className="text-[9pt] font-mono">NIY. 11861027</p>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Ekspedisi */}
      {activeModalSurat && (
        <EkspedisiModal
          surat={activeModalSurat}
          existingEkspedisi={ekspedisiMap[activeModalSurat.id] || activeModalSurat.ekspedisi}
          senderName={currentUser.name}
          onClose={() => setActiveModalSurat(null)}
          onSave={async (id, rec) => {
            await saveSuratKeluarEkspedisi(id, rec);
            addToast("success", "Ekspedisi Diperbarui", `Status ekspedisi ${activeModalSurat.nomor_surat} berhasil disimpan.`);
          }}
        />
      )}

      {/* Proof / Signature Preview Modal */}
      {previewProofUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 print:hidden"
          onClick={() => setPreviewProofUrl(null)}
        >
          <div className="bg-white rounded-2xl p-4 max-w-lg w-full space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b pb-2">
              <h4 className="text-xs font-bold text-slate-900">Bukti Penerimaan / Paraf Digital</h4>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-900 px-2 py-1"
              >
                Tutup
              </button>
            </div>
            <img src={previewProofUrl} alt="Bukti Ekspedisi" className="w-full max-h-[65vh] object-contain rounded-lg border bg-slate-50" />
          </div>
        </div>
      )}
    </>
  );
}
