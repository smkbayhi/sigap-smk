"use client";

import React, { useEffect, useState, useRef } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";
import { mapDbToSuratKeluar } from "@/lib/supabaseSync";
import { SuratKeluar, EkspedisiSuratKeluar } from "@/lib/database.types";
import {
  getEkspedisiMap,
  recordPublicEkspedisiOpened,
  confirmPublicEkspedisiReceived,
} from "@/lib/ekspedisiService";
import { OfficialKopSurat } from "@/components/kop-surat/OfficialKopSurat";
import { OfficialFooterSurat } from "@/components/kop-surat/OfficialFooterSurat";
import { SuratSignatureBlock } from "@/components/surat/SuratSignatureBlock";
import { SignaturePadCanvas } from "@/components/surat/SignaturePadCanvas";
import { parseLetterMeta } from "@/lib/letterTemplates";
import { alignParagraphsWithKeyValueTables, syncSkHtmlContent } from "@/lib/tableGenerators";
import { formatIndonesianDate, formatIndonesianDateTime } from "@/lib/utils";
import {
  LOGO_YAYASAN_DATA_URL,
  LOGO_SMK_CIRCULAR_DATA_URL,
  STEMPEL_SEKOLAH_DATA_URL,
  TTD_KEPSEK_DATA_URL,
} from "@/lib/seedData";
import {
  CheckCircle2,
  Printer,
  ShieldCheck,
  Clock,
  FileCheck2,
  AlertCircle,
} from "lucide-react";

export default function PublicEkspedisiSuratPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = String(params.id);
  const queryToken = searchParams.get("t");

  const [surat, setSurat] = useState<SuratKeluar | null>(null);
  const [ekspedisi, setEkspedisi] = useState<EkspedisiSuratKeluar | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [tokenInvalid, setTokenInvalid] = useState(false);

  // Form states for external recipient confirmation
  const [namaPenerima, setNamaPenerima] = useState("");
  const [jabatanPenerima, setJabatanPenerima] = useState("");
  const [parafUrl, setParafUrl] = useState<string | undefined>(undefined);
  const [catatan, setCatatan] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasRecordedOpenRef = useRef(false);

  useEffect(() => {
    let isMounted = true;

    async function loadLetterAndTrack() {
      let foundSurat: SuratKeluar | null = null;

      // 1. Fetch from Supabase directly (public read)
      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase
            .from("surat_keluar")
            .select("*")
            .eq("id", id)
            .maybeSingle();

          if (data && !error) {
            foundSurat = mapDbToSuratKeluar(data);
          }
        } catch (err) {
          console.warn("Fetch public surat_keluar failed:", err);
        }
      }

      // 2. Fallback localStorage (if tested on same device without cloud)
      if (!foundSurat && typeof window !== "undefined") {
        try {
          const raw = localStorage.getItem("sigap_smk_surat_keluar");
          if (raw) {
            const list: SuratKeluar[] = JSON.parse(raw);
            foundSurat = list.find((s) => s.id === id) || null;
          }
        } catch {
          // ignore
        }
      }

      if (!isMounted) return;

      if (!foundSurat) {
        setIsLoading(false);
        return;
      }

      const map = await getEkspedisiMap();
      const existingRecord = map[id];

      // Validate token only if both stored token and query token exist and mismatch
      if (existingRecord?.token && queryToken && existingRecord.token !== queryToken) {
        setTokenInvalid(true);
        setIsLoading(false);
        return;
      }

      setSurat(foundSurat);
      setNamaPenerima(existingRecord?.nama_penerima || foundSurat.tujuan || "");
      setJabatanPenerima(existingRecord?.jabatan_penerima || "");

      // Auto record open/read once
      if (!hasRecordedOpenRef.current) {
        hasRecordedOpenRef.current = true;
        try {
          const updatedRecord = await recordPublicEkspedisiOpened(id);
          if (isMounted) setEkspedisi(updatedRecord);
        } catch {
          if (isMounted && existingRecord) setEkspedisi(existingRecord);
        }
      } else if (existingRecord) {
        setEkspedisi(existingRecord);
      }

      if (isMounted) setIsLoading(false);
    }

    loadLetterAndTrack();
    return () => {
      isMounted = false;
    };
  }, [id, queryToken]);

  const handleConfirmReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaPenerima.trim()) {
      alert("Mohon isi Nama Lengkap Penerima surat.");
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await confirmPublicEkspedisiReceived(id, {
        nama_penerima: namaPenerima,
        jabatan_penerima: jabatanPenerima,
        paraf_penerima_url: parafUrl,
        catatan,
      });
      setEkspedisi(updated);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-10 h-10 border-4 border-emerald-700 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm font-bold text-slate-800">Memuat Surat Dinas Resmi...</p>
        <p className="text-xs text-slate-500 mt-1">SMK Bayt Al-Hikmah Pasuruan</p>
      </div>
    );
  }

  if (tokenInvalid || !surat) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-white max-w-md w-full rounded-2xl border border-slate-200 p-8 shadow-sm space-y-3">
          <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {tokenInvalid ? "Tautan Tanda Terima Tidak Valid" : "Dokumen Surat Tidak Ditemukan"}
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Pastikan Anda membuka tautan ekspedisi resmi yang dikirimkan oleh Tata Usaha SMK Bayt Al-Hikmah Pasuruan.
          </p>
        </div>
      </div>
    );
  }

  const isApproved = surat.status === "disetujui";
  const isApprovedOrHasTtd = surat.has_ttd !== undefined ? surat.has_ttd : isApproved;
  const isApprovedOrHasStempel = surat.has_stempel !== undefined ? surat.has_stempel : isApproved;

  const displayStamp = surat.stempel_image_url || STEMPEL_SEKOLAH_DATA_URL;
  const displayTtd = surat.ttd_image_url || TTD_KEPSEK_DATA_URL;
  const displayKepsek = surat.approver_name || "Mokhamat Ekhsan, S.Kom";
  const displayNiy = "14215094";
  const displayLogoYayasan = surat.logo_yayasan_url || LOGO_YAYASAN_DATA_URL;
  const displayLogoSmk = surat.logo_smk_url || LOGO_SMK_CIRCULAR_DATA_URL;

  const { cleanHtml, meta } = parseLetterMeta(surat.isi_surat || "");
  const isJudulTengah = meta.layout === "judul_tengah";
  const isSk = meta.tipeTabel === "sk_susunan_tim" || surat.jenis_surat === "surat_keputusan";
  const isSppd = meta.tipeTabel === "sppd_resmi";

  const syncedHtml = isSk
    ? syncSkHtmlContent(cleanHtml, {
        isApprovedOrHasTtd,
        isApprovedOrHasStempel,
        displayTtd,
        displayStamp,
        namaKepsek: displayKepsek,
        niyKepsek: displayNiy,
        logoYayasan: displayLogoYayasan,
        logoSmk: displayLogoSmk,
      })
    : cleanHtml;

  return (
    <div className="min-h-screen bg-slate-100 py-5 px-3 sm:px-6 print:bg-white print:p-0">
      {/* ================================================================= */}
      {/* 1. HEADER & FORM TANDA TERIMA EKSPEDISI DIGITAL (HIDDEN ON PRINT) */}
      {/* ================================================================= */}
      <div className="max-w-4xl mx-auto mb-6 space-y-4 print:hidden">
        {/* Institution Top Banner */}
        <div className="bg-gradient-to-r from-emerald-900 to-emerald-800 text-white rounded-2xl p-4 sm:p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5 text-emerald-200" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-300 block">
                Ekspedisi Surat Digital • Tanpa Login
              </span>
              <h1 className="text-sm sm:text-base font-bold leading-snug">
                SMK Bayt Al-Hikmah Pasuruan
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-white text-emerald-900 hover:bg-emerald-50 rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / Simpan PDF Surat</span>
          </button>
        </div>

        {/* Auto-Read Receipt Indicator + Confirmation Card */}
        {ekspedisi?.status === "diterima" ? (
          <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="flex-1 text-xs space-y-1">
                <h2 className="text-sm font-extrabold text-emerald-950">
                  Terima Kasih! Penerimaan Surat Telah Tercatat Resmi
                </h2>
                <p className="text-emerald-900">
                  Diterima oleh: <strong>{ekspedisi.nama_penerima}</strong>
                  {ekspedisi.jabatan_penerima ? ` (${ekspedisi.jabatan_penerima})` : ""} •{" "}
                  <span className="font-semibold">
                    {ekspedisi.diterima_at ? formatIndonesianDateTime(ekspedisi.diterima_at) : ""}
                  </span>
                </p>
                {ekspedisi.catatan && (
                  <p className="text-emerald-800 italic">Catatan: "{ekspedisi.catatan}"</p>
                )}
              </div>
              {ekspedisi.paraf_penerima_url && (
                <div className="bg-white border border-emerald-200 rounded-xl p-2 shrink-0 text-center">
                  <img
                    src={ekspedisi.paraf_penerima_url}
                    alt="Paraf Penerima"
                    className="h-14 w-28 object-contain"
                  />
                  <span className="text-[9px] text-slate-500 block mt-0.5">Paraf Penerima</span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleConfirmReceipt}
            className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Konfirmasi Penerimaan Surat (Buku Ekspedisi)</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Silakan baca isi surat di bawah ini, lalu isi nama &amp; paraf sebagai bukti tanda terima resmi.
                </p>
              </div>
              {ekspedisi?.dibuka_at && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200 shrink-0">
                  <Clock className="w-3 h-3" />
                  Dibuka: {formatIndonesianDateTime(ekspedisi.dibuka_at)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nama Lengkap Penerima <span className="text-rose-500">*</span>:
                </label>
                <input
                  type="text"
                  required
                  value={namaPenerima}
                  onChange={(e) => setNamaPenerima(e.target.value)}
                  placeholder="Contoh: Ust. Muhammad / Staf Lurah Pesantren"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Jabatan / Unit / Instansi (Opsional):
                </label>
                <input
                  type="text"
                  value={jabatanPenerima}
                  onChange={(e) => setJabatanPenerima(e.target.value)}
                  placeholder="Contoh: Lurah Pesantren / Staf Cabdin"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <SignaturePadCanvas
              initialDataUrl={parafUrl}
              onChange={setParafUrl}
              label="Paraf Tanda Terima (Opsional — Goreskan di layar HP):"
              height={115}
            />

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Catatan / keterangan tambahan (opsional)..."
                className="flex-1 text-xs border border-slate-300 rounded-xl px-3 py-2.5"
              />
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isSubmitting ? "Menyimpan..." : "Konfirmasi Surat Diterima"}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* ================================================================= */}
      {/* 2. DOKUMEN SURAT RESMI (TAMPIL UTUH DI LAYAR & SAAT DICETAK PDF)  */}
      {/* ================================================================= */}
      <div
        className="max-w-4xl mx-auto bg-white border border-slate-300 rounded-2xl shadow-lg p-6 sm:p-12 print:border-none print:shadow-none print:rounded-none print:p-0 text-black text-[10.5pt] sm:text-[11pt] leading-relaxed"
        style={{ fontFamily: '"Times New Roman", Times, "Nimbus Roman No9 L", Georgia, serif' }}
      >
        <OfficialKopSurat
          variant={meta.kopVariant}
          className="mb-3"
          logoYayasanOverride={displayLogoYayasan}
          logoSmkOverride={displayLogoSmk}
        />

        {isJudulTengah && !isSppd && !isSk ? (
          <div className="text-center my-4">
            <h2 className="text-[12.5pt] sm:text-[13pt] font-bold uppercase underline tracking-wider text-black">
              {meta.judul || surat.perihal}
            </h2>
            <p className="text-[10pt] font-semibold text-black mt-0.5">
              Nomor: {surat.nomor_surat}
            </p>
          </div>
        ) : isSppd || isSk ? null : (
          <>
            <div className="mb-4 text-[10.5pt] sm:text-[11pt]">
              <table className="border-collapse">
                <tbody>
                  <tr>
                    <td className="w-24 py-0.5">Nomor</td>
                    <td className="w-4 py-0.5">:</td>
                    <td className="py-0.5 font-medium">{surat.nomor_surat}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Lampiran</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{surat.lampiran || "-"}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">Perihal</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5 font-bold">{surat.perihal}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mb-4 text-[10.5pt] sm:text-[11pt] leading-snug">
              <p>Kepada Yth.</p>
              <p className="font-bold">{surat.tujuan}</p>
              <p>Di tempat</p>
            </div>
          </>
        )}

        <div
          className="mb-5 text-[10.5pt] sm:text-[11pt] leading-relaxed text-justify space-y-2.5"
          dangerouslySetInnerHTML={{
            __html: alignParagraphsWithKeyValueTables(syncedHtml, surat.nomor_surat),
          }}
        />

        {!isSppd && !isSk && (
          <SuratSignatureBlock
            modelTtd={meta.modelTtd}
            tanggalSurat={surat.tanggal_surat}
            namaKepsek={displayKepsek}
            niyKepsek={displayNiy}
            displayStamp={displayStamp}
            displayTtd={displayTtd}
            isApprovedOrHasTtd={isApprovedOrHasTtd}
            isApprovedOrHasStempel={isApprovedOrHasStempel}
            namaPenerima={surat.tujuan}
            tembusan={meta.tembusan}
            isPrint={true}
          />
        )}

        {!isSk && <OfficialFooterSurat variant={meta.kopVariant} isPrint={true} />}
      </div>
    </div>
  );
}
