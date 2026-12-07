"use client";

import React, { useState, useRef } from "react";
import {
  SuratKeluar,
  EkspedisiSuratKeluar,
  MetodeEkspedisiSurat,
  StatusEkspedisiSurat,
} from "@/lib/database.types";
import {
  generateEkspedisiPublicUrl,
  generateEkspedisiToken,
  getStatusEkspedisiBadge,
} from "@/lib/ekspedisiService";
import { formatIndonesianDateTime } from "@/lib/utils";
import { SignaturePadCanvas } from "./SignaturePadCanvas";
import {
  X,
  Send,
  Copy,
  CheckCircle2,
  Eye,
  Clock,
  Camera,
  Save,
  ExternalLink,
  Truck,
  Sparkles,
} from "lucide-react";

interface EkspedisiModalProps {
  surat: SuratKeluar;
  existingEkspedisi?: EkspedisiSuratKeluar;
  senderName: string;
  onClose: () => void;
  onSave: (suratId: string, record: EkspedisiSuratKeluar) => Promise<void>;
}

async function compressProofImage(file: File, maxDim = 800, quality = 0.65): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => reject(new Error("Gagal membaca foto bukti"));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error("Gagal memproses file"));
    reader.readAsDataURL(file);
  });
}

export const EkspedisiModal: React.FC<EkspedisiModalProps> = ({
  surat,
  existingEkspedisi,
  senderName,
  onClose,
  onSave,
}) => {
  const initialToken = existingEkspedisi?.token || generateEkspedisiToken();
  const [token] = useState<string>(initialToken);
  const [status, setStatus] = useState<StatusEkspedisiSurat>(
    existingEkspedisi?.status || "belum_dikirim"
  );
  const [metode, setMetode] = useState<MetodeEkspedisiSurat>(
    existingEkspedisi?.metode || "whatsapp_link"
  );
  const [namaPenerima, setNamaPenerima] = useState<string>(
    existingEkspedisi?.nama_penerima || surat.tujuan || ""
  );
  const [jabatanPenerima, setJabatanPenerima] = useState<string>(
    existingEkspedisi?.jabatan_penerima || ""
  );
  const [parafUrl, setParafUrl] = useState<string | undefined>(
    existingEkspedisi?.paraf_penerima_url
  );
  const [fotoBuktiUrl, setFotoBuktiUrl] = useState<string | undefined>(
    existingEkspedisi?.foto_bukti_url
  );
  const [catatan, setCatatan] = useState<string>(existingEkspedisi?.catatan || "");
  const [waPhone, setWaPhone] = useState<string>("628");
  const [copiedLink, setCopiedLink] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const publicUrl = generateEkspedisiPublicUrl(surat.id, token);
  const statusBadge = getStatusEkspedisiBadge(existingEkspedisi?.status);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      alert("Tautan Ekspedisi: " + publicUrl);
    }
  };

  const handleUploadProof = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    setIsCompressing(true);
    try {
      const compressed = await compressProofImage(files[0]);
      setFotoBuktiUrl(compressed);
    } catch {
      alert("Gagal memproses foto bukti penerimaan.");
    } finally {
      setIsCompressing(false);
    }
  };

  const handleSendWaWithTracer = async () => {
    const cleanPhone = waPhone.replace(/\D/g, "");
    if (!cleanPhone || cleanPhone.length < 8) {
      alert("Masukkan nomor WhatsApp penerima yang valid (awali kode 62).");
      return;
    }

    setIsSaving(true);
    const nowIso = new Date().toISOString();
    const nextStatus: StatusEkspedisiSurat =
      existingEkspedisi?.status === "diterima" || existingEkspedisi?.status === "dibaca"
        ? existingEkspedisi.status
        : "dikirim";

    await onSave(surat.id, {
      ...existingEkspedisi,
      token,
      status: nextStatus,
      metode: "whatsapp_link",
      dikirim_at: existingEkspedisi?.dikirim_at || nowIso,
      dikirim_oleh: existingEkspedisi?.dikirim_oleh || senderName,
      nama_penerima: namaPenerima.trim() || surat.tujuan,
    });
    setIsSaving(false);

    const msg = `Kepada Yth.\n*${surat.tujuan}*\nDi tempat\n\nAssalamu’alaikum wr. wb.\nBerikut kami sampaikan Surat Resmi dari *SMK Bayt Al-Hikmah Pasuruan*:\n\n• *Nomor Surat:* ${surat.nomor_surat}\n• *Perihal:* ${surat.perihal}\n• *Tanggal:* ${surat.tanggal_surat}\n\nSilakan buka surat resmi sekaligus konfirmasi penerimaan pada tautan ekspedisi digital berikut (tanpa perlu login):\n🔗 ${publicUrl}\n\nTerima kasih.\nWassalamu’alaikum wr. wb.`;

    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, "_blank");
    onClose();
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    const nowIso = new Date().toISOString();
    try {
      await onSave(surat.id, {
        ...existingEkspedisi,
        token,
        status,
        metode,
        dikirim_at: existingEkspedisi?.dikirim_at || nowIso,
        dikirim_oleh: existingEkspedisi?.dikirim_oleh || senderName,
        dibuka_at:
          status === "dibaca" || status === "diterima"
            ? existingEkspedisi?.dibuka_at || nowIso
            : existingEkspedisi?.dibuka_at,
        diterima_at:
          status === "diterima" ? existingEkspedisi?.diterima_at || nowIso : undefined,
        nama_penerima: namaPenerima.trim() || undefined,
        jabatan_penerima: jabatanPenerima.trim() || undefined,
        paraf_penerima_url: parafUrl,
        foto_bukti_url: fotoBuktiUrl,
        catatan: catatan.trim() || undefined,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-900 to-emerald-800 text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <Truck className="w-5 h-5 text-emerald-200" />
            </div>
            <div>
              <h3 className="text-sm font-bold">Ekspedisi & Bukti Penerimaan Surat Keluar</h3>
              <p className="text-[11px] text-emerald-200 font-mono">
                {surat.nomor_surat} • {surat.tujuan}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-emerald-200 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* Live Tracer Status Summary */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-bold text-slate-700">Status Tracer Saat Ini:</span>
              <span className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] border ${statusBadge.color}`}>
                {statusBadge.label}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] pt-1 border-t border-slate-200/70 text-slate-600">
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>
                  Dikirim:{" "}
                  <strong className="text-slate-800">
                    {existingEkspedisi?.dikirim_at
                      ? formatIndonesianDateTime(existingEkspedisi.dikirim_at)
                      : "-"}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                <span>
                  Dibuka:{" "}
                  <strong className="text-slate-800">
                    {existingEkspedisi?.dibuka_at
                      ? formatIndonesianDateTime(existingEkspedisi.dibuka_at)
                      : "Belum dibuka"}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  Diterima:{" "}
                  <strong className="text-slate-800">
                    {existingEkspedisi?.diterima_at
                      ? formatIndonesianDateTime(existingEkspedisi.diterima_at)
                      : "-"}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* JALUR 1: Tautan Publik Tanda Terima Digital (Penerima Luar Tanpa Login) */}
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/60 space-y-3">
            <div>
              <h4 className="font-bold text-emerald-950 text-xs flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-emerald-700" />
                1. Kirim Tautan Tanda Terima Publik (Tanpa Login)
              </h4>
              <p className="text-[11px] text-emerald-800 mt-0.5 leading-relaxed">
                Cocok untuk penerima eksternal (Lurah Pesantren, Yayasan, Cabdin, DUDI). Begitu tautan dibuka, jam baca langsung tercatat dan penerima dapat membubuhkan paraf dari HP.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={publicUrl}
                className="flex-1 text-[11px] font-mono bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-slate-700"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-3 py-1.5 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedLink ? "Tersalin!" : "Salin Link"}</span>
              </button>
              <a
                href={publicUrl}
                target="_blank"
                rel="noreferrer"
                className="p-1.5 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg"
                title="Buka Halaman Penerima"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value.replace(/\D/g, ""))}
                placeholder="No. WA Tujuan (Contoh: 6281234567890)"
                className="flex-1 text-xs font-mono bg-white border border-emerald-300 rounded-lg px-3 py-2"
              />
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSendWaWithTracer}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Kirim ke WA &amp; Aktifkan Tracer</span>
              </button>
            </div>
          </div>

          {/* JALUR 2: Catat Serah Terima Fisik / Konfirmasi Manual */}
          <form onSubmit={handleSaveManual} className="p-4 rounded-xl border border-slate-200 bg-white space-y-3.5">
            <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5 border-b border-slate-100 pb-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-brand-700" />
              2. Catat Ekspedisi Fisik / Konfirmasi Terima Manual
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Metode Pengiriman:
                </label>
                <select
                  value={metode}
                  onChange={(e) => setMetode(e.target.value as MetodeEkspedisiSurat)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
                >
                  <option value="whatsapp_link">WhatsApp &amp; Tautan Ekspedisi</option>
                  <option value="antar_fisik">Antar Langsung / Kurir Fisik</option>
                  <option value="email">Email / Surat Elektronik</option>
                  <option value="pos_kurir">Pos / Ekspedisi Luar</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Status Penerimaan:
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as StatusEkspedisiSurat)}
                  className="w-full text-xs font-semibold border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
                >
                  <option value="belum_dikirim">Belum Dikirim</option>
                  <option value="dikirim">Dikirim (Menunggu Dibaca)</option>
                  <option value="dibaca">Sudah Dibaca Penerima</option>
                  <option value="diterima">✓ Diterima &amp; Terkonfirmasi</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Nama Penerima Surat:
                </label>
                <input
                  type="text"
                  value={namaPenerima}
                  onChange={(e) => setNamaPenerima(e.target.value)}
                  placeholder="Contoh: Ust. Ahmad / Staf TU Cabdin"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Jabatan / Instansi Penerima:
                </label>
                <input
                  type="text"
                  value={jabatanPenerima}
                  onChange={(e) => setJabatanPenerima(e.target.value)}
                  placeholder="Contoh: Lurah Pesantren Putra"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            {/* Canvas Paraf Digital */}
            <SignaturePadCanvas
              initialDataUrl={parafUrl}
              onChange={setParafUrl}
              label="Paraf Digital Penerima (Opsional / Minta Paraf di Layar HP):"
              height={120}
            />

            {/* Foto Bukti Terima / Screenshot WA */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-700">
                Foto Bukti Tanda Terima / Screenshot Balasan WA (Opsional):
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleUploadProof(e.target.files)}
              />
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={isCompressing}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isCompressing ? (
                    <Sparkles className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                  ) : (
                    <Camera className="w-3.5 h-3.5 text-slate-600" />
                  )}
                  <span>{fotoBuktiUrl ? "Ganti Foto Bukti" : "Unggah Foto Bukti"}</span>
                </button>
                {fotoBuktiUrl && (
                  <button
                    type="button"
                    onClick={() => setFotoBuktiUrl(undefined)}
                    className="text-[11px] text-rose-600 font-semibold hover:underline cursor-pointer"
                  >
                    Hapus Foto
                  </button>
                )}
              </div>
              {fotoBuktiUrl && (
                <img
                  src={fotoBuktiUrl}
                  alt="Bukti Terima Surat"
                  className="mt-1.5 max-h-32 rounded-lg border border-slate-200 object-contain bg-slate-50"
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Catatan Ekspedisi (Opsional):
              </label>
              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Contoh: Diterima langsung di kantor kepesantrenan / dikonfirmasi via WA"
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={isSaving || isCompressing}
                className="px-5 py-2 bg-brand-700 hover:bg-brand-800 text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? "Menyimpan..." : "Simpan Catatan Ekspedisi"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
