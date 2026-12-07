-- Migrasi Tata Naskah Dinas Baru SMK Bayt Al-Hikmah
-- Menambahkan kolom kode_klasifikasi (000, 400, 800, 900) pada tabel surat_keluar
-- Aman dijalankan ulang (idempotent) dan tidak mengubah data nomor_surat lama.

ALTER TABLE surat_keluar
ADD COLUMN IF NOT EXISTS kode_klasifikasi VARCHAR(16);

-- Opsional: Catatan untuk backfill jika diperlukan (tidak mengubah nomor surat lama)
COMMENT ON COLUMN surat_keluar.kode_klasifikasi IS 'Kode klasifikasi tata naskah dinas: 000, 400, 800, 900';
