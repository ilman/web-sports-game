# ASSETS — Motion Games

Anggaran aset versi pertama: **Rp0**. Tidak ada aset berbayar, tidak ada unduhan Poly Haven, dan tidak ada berkas audio/gambar eksternal.

## Aset eksternal / bawaan pengguna

| Aset | Berkas di proyek | Sumber | Lisensi | Perubahan |
|---|---|---|---|---|
| 3 karakter berrig (Boy, Girl, Bald) | `public/models/boy.glb`, `girl.glb`, `bald.glb` | `D:\Claude\blender\char\playground_trio_rigged.blend` (milik pengguna; mesh bertekstur dari "Pastel Playground Trio", dibuat dengan Meshy AI lalu di-rig ala Mixamo di Blender) | **Perlu dicek pengguna.** Lisensi keluaran Meshy bergantung pada paket akun saat generate (paket gratis umumnya mensyaratkan atribusi CC BY 4.0; paket berbayar memberi hak pakai komersial). Tidak ada yang diverifikasi dari sini. | Dipangkas dengan Decimate (±340k → 14k segitiga per karakter), tekstur diperkecil ke 1024 px (JPEG), animasi dibuang, diekspor sebagai GLB (`tools/export_chars.py`). Di game: rona baju/sepatu digeser ke warna tim lewat shader (`teamRecolor` di `athlete.js`), ditambah ikat kepala, gelang, garis punggung, raket. |

Game memakai **Boy** (P1) dan **Girl** (P2). **Bald** ikut diekspor tetapi belum dipakai (cadangan varian atlet).
Ketiganya berbagi satu atlas tekstur dan satu rig, sehingga satu set animasi prosedural dipakai bersama.

## Dibuat sendiri (geometri prosedural Three.js, tanpa lisensi pihak ketiga)

Raket, kok, bola, gawang, jaring, tiang net kuning, bangku bersudut membulat, hall stadion indoor (dinding, plafon, rangka baja, panel lampu), papan skor 3D (kanvas), lapangan badminton & lapangan sepak bola (tekstur kanvas), bayangan lembut di bawah atlet/bola (blob shadow), seluruh efek suara (WebAudio sintetis di `public/js/audio.js`).

## Pustaka (kode)

| Pustaka | Versi | Lisensi | Dipakai untuk |
|---|---|---|---|
| three | 0.170.0 | MIT | render 3D, GLTFLoader, SkeletonUtils, RoundedBoxGeometry |
| ws | 8.x | MIT | WebSocket signaling / relay |
| qrcode | 1.x | MIT | kode QR (server) |
| selfsigned | 2.x | MIT | sertifikat HTTPS lokal |

## Rencana opsional (belum dipakai)

Jika nanti perlu, kandidat gratis dari Poly Haven (CC0): HDRI langit cerah untuk pencahayaan dan tekstur rumput halus. Catat nama aset, URL, lisensi, dan modifikasi di tabel atas sebelum memakainya. Aset berbayar atau generator berbayar baru dipakai setelah persetujuan (nama aset, harga, manfaat, alternatif gratis).
