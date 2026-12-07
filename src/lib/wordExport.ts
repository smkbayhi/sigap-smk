import { SuratKeluar, SchoolSettings } from "./database.types";
import { parseLetterMeta } from "./letterTemplates";
import { alignParagraphsWithKeyValueTables, syncSkHtmlContent } from "./tableGenerators";
import { formatIndonesianDate } from "./utils";
import {
  LOGO_YAYASAN_DATA_URL,
  LOGO_SMK_CIRCULAR_DATA_URL,
  STEMPEL_SEKOLAH_DATA_URL,
  TTD_KEPSEK_DATA_URL,
} from "./seedData";

/**
 * Mengekspor dokumen Surat Keluar ke format Microsoft Word (.doc)
 * dengan menjaga nomor surat resmi (baik format baru [Kode]/[Urut]/SMK-BAYHI/... maupun format lama).
 */
export function exportSuratKeluarToWord(surat: SuratKeluar, schoolSettings?: SchoolSettings) {
  if (typeof window === "undefined") return;

  const { cleanHtml, meta } = parseLetterMeta(surat.isi_surat || "");
  const isJudulTengah = meta.layout === "judul_tengah";
  const isSk = meta.tipeTabel === "sk_susunan_tim" || surat.jenis_surat === "surat_keputusan";
  const isSppd = meta.tipeTabel === "sppd_resmi";

  const isApproved = surat.status === "disetujui";
  const isApprovedOrHasTtd = surat.has_ttd !== undefined ? surat.has_ttd : isApproved;
  const isApprovedOrHasStempel = surat.has_stempel !== undefined ? surat.has_stempel : isApproved;

  const displayStamp =
    surat.stempel_image_url && surat.stempel_image_url !== STEMPEL_SEKOLAH_DATA_URL
      ? surat.stempel_image_url
      : schoolSettings?.stempelUrl || surat.stempel_image_url || STEMPEL_SEKOLAH_DATA_URL;

  const displayTtd =
    surat.ttd_image_url && surat.ttd_image_url !== TTD_KEPSEK_DATA_URL
      ? surat.ttd_image_url
      : schoolSettings?.ttdKepsekUrl || surat.ttd_image_url || TTD_KEPSEK_DATA_URL;

  const displayKepsek =
    surat.approver_name && surat.approver_name !== "Mokhamat Ekhsan, S.Kom"
      ? surat.approver_name
      : schoolSettings?.namaKepsek || surat.approver_name || "Mokhamat Ekhsan, S.Kom";

  const displayNiy = schoolSettings?.niyKepsek || "14215094";
  const logoYayasan = surat.logo_yayasan_url || schoolSettings?.logoYayasanUrl || LOGO_YAYASAN_DATA_URL;
  const logoSmk = surat.logo_smk_url || schoolSettings?.logoSmkUrl || LOGO_SMK_CIRCULAR_DATA_URL;

  const syncedHtml = isSk
    ? syncSkHtmlContent(cleanHtml, {
        isApprovedOrHasTtd,
        isApprovedOrHasStempel,
        displayTtd,
        displayStamp,
        namaKepsek: displayKepsek,
        niyKepsek: displayNiy,
        logoYayasan,
        logoSmk,
      })
    : cleanHtml;

  const bodyContentHtml = alignParagraphsWithKeyValueTables(syncedHtml, surat.nomor_surat);

  const kopSuratHtml = `
    <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px;">
      <tr>
        <td style="width: 85px; text-align: center; vertical-align: middle;">
          <img src="${logoYayasan}" width="72" height="72" style="object-fit: contain;" />
        </td>
        <td style="text-align: center; vertical-align: middle; font-family: 'Times New Roman', serif;">
          <div style="font-size: 12pt; font-weight: bold; letter-spacing: 0.5px;">YAYASAN PONDOK PESANTREN BAYT AL-HIKMAH</div>
          <div style="font-size: 16pt; font-weight: bold; letter-spacing: 0.5px; margin-top: 2px;">SMK BAYT AL-HIKMAH</div>
          <div style="font-size: 9.5pt; margin-top: 2px;">Jalan Patiunus No. 25 Krampyangan Bugul Kidul Telp : (0343) 428544, Fax : (0343) 413549</div>
          <div style="font-size: 9pt;">Website : http://smk.baytalhikmah.sch.id, E-mail : smkbayhi@gmail.com Kode Pos. 67127</div>
          <div style="font-size: 11pt; font-weight: bold; letter-spacing: 5px; margin-top: 2px;">PASURUAN</div>
        </td>
        <td style="width: 85px; text-align: center; vertical-align: middle;">
          <img src="${logoSmk}" width="72" height="72" style="object-fit: contain;" />
        </td>
      </tr>
    </table>
    <div style="border-top: 3px solid #000; border-bottom: 1px solid #000; height: 2px; margin-bottom: 14px;"></div>
  `;

  let headerBlockHtml = "";
  if (isJudulTengah && !isSppd && !isSk) {
    headerBlockHtml = `
      <div style="text-align: center; margin: 14px 0 16px 0;">
        <div style="font-size: 13pt; font-weight: bold; text-decoration: underline; text-transform: uppercase;">
          ${meta.judul || surat.perihal}
        </div>
        <div style="font-size: 11pt; font-weight: bold; margin-top: 3px;">
          Nomor: ${surat.nomor_surat}
        </div>
      </div>
    `;
  } else if (!isSppd && !isSk) {
    headerBlockHtml = `
      <table style="border-collapse: collapse; margin-bottom: 14px; font-size: 11pt;">
        <tr>
          <td style="width: 90px; padding: 2px 0;">Nomor</td>
          <td style="width: 14px; padding: 2px 0;">:</td>
          <td style="padding: 2px 0; font-weight: bold;">${surat.nomor_surat}</td>
        </tr>
        <tr>
          <td style="padding: 2px 0;">Lampiran</td>
          <td style="padding: 2px 0;">:</td>
          <td style="padding: 2px 0;">${surat.lampiran || "-"}</td>
        </tr>
        <tr>
          <td style="padding: 2px 0; vertical-align: top;">Perihal</td>
          <td style="padding: 2px 0; vertical-align: top;">:</td>
          <td style="padding: 2px 0; font-weight: bold;">${surat.perihal}</td>
        </tr>
      </table>
      <div style="margin-bottom: 14px; font-size: 11pt; line-height: 1.4;">
        <div>Kepada Yth.</div>
        <div style="font-weight: bold;">${surat.tujuan}</div>
        <div>Di tempat</div>
      </div>
    `;
  }

  const tembusanHtml =
    meta.tembusan && meta.tembusan.length > 0
      ? `<div style="margin-top: 18px; font-size: 10pt;">
          <div style="font-weight: bold; text-decoration: underline;">Tembusan:</div>
          ${meta.tembusan.map((t) => `<div>${t}</div>`).join("")}
        </div>`
      : "";

  const signatureHtml =
    !isSppd && !isSk
      ? `
      <table style="width: 100%; border-collapse: collapse; margin-top: 24px; font-size: 11pt;">
        <tr>
          <td style="width: 55%;"></td>
          <td style="width: 45%; text-align: left; vertical-align: top;">
            <div>Pasuruan, ${formatIndonesianDate(surat.tanggal_surat)}</div>
            <div style="font-weight: bold;">Kepala SMK Bayt Al-Hikmah,</div>
            <div style="height: 64px; margin: 4px 0;">
              ${isApprovedOrHasTtd && displayTtd ? `<img src="${displayTtd}" height="60" style="object-fit: contain;" />` : ""}
            </div>
            <div style="font-weight: bold; text-decoration: underline;">${displayKepsek}</div>
            <div style="font-size: 10pt;">NIY. ${displayNiy}</div>
          </td>
        </tr>
      </table>
      ${tembusanHtml}
    `
      : "";

  const fullWordHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${surat.nomor_surat} - ${surat.perihal}</title>
  <style>
    @page {
      size: 215mm 330mm;
      margin: 15mm 20mm 15mm 20mm;
    }
    body {
      font-family: "Times New Roman", Times, serif;
      font-size: 11pt;
      line-height: 1.45;
      color: #000000;
    }
    p { margin: 6px 0; }
    table { border-collapse: collapse; }
  </style>
</head>
<body>
  ${kopSuratHtml}
  ${headerBlockHtml}
  <div>${bodyContentHtml}</div>
  ${signatureHtml}
</body>
</html>`;

  const blob = new Blob(["\ufeff", fullWordHtml], { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const safeFilename = `${surat.nomor_surat.replace(/[\/\\:*?"<>|]/g, "_")}_${surat.perihal.slice(0, 40).replace(/[\/\\:*?"<>|]/g, "_")}.doc`;

  const a = document.createElement("a");
  a.href = url;
  a.download = safeFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
