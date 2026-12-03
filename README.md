# Motion Games

Game olahraga web 3D (Three.js): **badminton** dan **sepak bola**, mode **Solo vs CPU** atau **2 Pemain** layar terbagi. Layar utama (laptop/PC/TV) menjalankan simulasi; **HP dipakai sebagai controller** (joystick, tombol Aksi/Lari, dan ayunan lewat sensor gerak).

Pemenang: yang lebih dulu mencapai **5 poin / 5 gol**.

## Menjalankan

Butuh Node.js 18+.

```powershell
npm install
npm start
```

Server mencetak alamat, mis.:

```
Layar utama:  https://localhost:3443   atau   http://localhost:3000
Perangkat lain: https://192.168.1.11:3443
```

1. Buka `http://localhost:3000` (atau `https://localhost:3443`) di laptop/PC/TV. Untuk TV, buka `https://<IP-komputer>:3443` di browser TV.
2. Pilih olahraga dan mode, lalu **MULAI MAIN** — atau pilih **Hubungkan HP** dulu.

Port bisa diubah: `HTTP_PORT=8080 HTTPS_PORT=8443 npm start`. Jika QR memakai alamat yang salah (mis. banyak adapter jaringan), set `PUBLIC_URL=https://192.168.1.50:3443`.

## Deploy ke Cloudflare (gratis)

Satu Worker menyajikan file game dan memegang pemasangan HP lewat Durable Object (satu objek per kode arena), jadi HTTPS asli: tanpa peringatan sertifikat dan izin sensor langsung jalan.

```powershell
npx wrangler login      # sekali saja, buka browser untuk izin
npm run deploy          # build ke ./dist lalu wrangler deploy
```

Uji lokal tanpa login: `npm run dev:cf`, lalu buka `http://localhost:8787`. Hasil deploy: `https://motion-games.<subdomain-anda>.workers.dev`. Buka alamat itu di laptop/TV dan scan QR dengan HP. Input normal lewat WebRTC langsung HP ke layar; bila WebRTC gagal, otomatis lewat relay Worker.

Catatan kuota gratis: relay Worker hanya cadangan. Paket gratis kira-kira 100 ribu request per hari (20 pesan WebSocket dihitung 1 request), cukup untuk beberapa jam relay per hari. `bald.glb` tidak ikut di-deploy.

## Mencoba dengan dua HP

1. Laptop dan kedua HP harus satu jaringan Wi-Fi (firewall Windows mungkin meminta izin untuk Node.js — izinkan pada jaringan privat).
2. Di lobi pilih **2 Pemain**, lalu **Hubungkan HP**. Tampil dua QR: biru = **P1**, merah = **P2**, plus kode arena 4 huruf.
3. Scan QR P1 dengan HP pertama, QR P2 dengan HP kedua. Pertama kali browser HP menampilkan peringatan sertifikat (self-signed) → **Lanjutkan**. HTTPS diperlukan agar izin sensor gerak aktif (iOS Safari / Chrome Android).
4. Tanpa kamera? Buka `https://<IP>:3443/c` di HP, masukkan kode arena, pilih **Pemain 1** / **Pemain 2**.
5. Di HP: tekan **Aktifkan sensor gerak** (opsional) dan putar HP mendatar. Status "✔ Terhubung" muncul di panel QR; ikon ponsel di papan skor menyala hijau.
6. Mode **Solo**: cukup satu HP (P1); lawan adalah CPU.

Kedua HP bisa dipakai bersamaan; input P1 hanya menggerakkan P1 dan input P2 hanya P2. Keyboard tetap aktif berdampingan dengan HP.

### Jika HP terputus
Pertandingan otomatis **dijeda** dan skor dipertahankan. Buka lagi tautan/QR di HP (otomatis tersambung ulang), atau pilih **Lanjut dengan keyboard**. Setelah **Main lagi**, skor kembali 0 dan HP yang sudah terhubung tetap dipakai.

## Kontrol

**HP:** joystick kiri (atas = maju sesuai arah pandang kamera pemain, juga untuk P2 yang menghadap sebaliknya) · **AKSI** · **LARI** · ayunkan HP (setelah sensor diaktifkan). Jika izin sensor ditolak atau gyro tidak ada, joystick dan tombol sentuh tetap berfungsi penuh.

**Keyboard:**

| | P1 | P2 |
|---|---|---|
| Gerak | `W A S D` | `← ↑ ↓ →` |
| Lari | `Shift` kiri | `Shift` kanan |
| Aksi | `Spasi` (`F`) | `Enter` (`/`) |

Mode Solo: panah/WASD, `Spasi` atau `Enter` untuk aksi. Pintasan: `F` layar penuh, `M` suara, `Esc` jeda.

**Badminton:** servis dan pukulan dengan Aksi/ayunan. Dekati kok (cincin kuning di lantai = perkiraan titik jatuh) lalu ayun saat kok di jangkauan. Joystick saat memukul mengatur arah: kiri/kanan = sisi lapangan, maju = dropshot, mundur = clear dalam. **Lari + Aksi** pada kok tinggi = smash. Kok jatuh di area lawan (dalam garis) = poin pemukul dan ia servis berikutnya; kena net, jatuh di sisi sendiri, atau keluar garis = poin lawan.

**Sepak bola:** dekati bola untuk menggiring (bola menempel di kaki, bisa direbut lawan), Aksi/ayunan untuk menendang ke arah joystick/hadap dengan sedikit bantuan bidik ke gawang. Bola melewati garis di antara kedua tiang = gol, lalu kick-off ulang.

## Mode gerak (utama)

Tekan **Aktifkan sensor gerak** di HP. Setelah aktif:
- Karakter **mengejar kok/bola sendiri** (badminton: ke titik pukul yang diprediksi; sepak bola: ke bola, lalu menggiring ke gawang dan berhenti di jarak tembak). Joystick tetap bisa dipakai kapan saja dan menimpa gerak otomatis.
- Pemain cukup **mengayunkan tangan** (HP) untuk melakukan aksi:
  - **Kecepatan ayunan = kekuatan.** Badminton: pelan = dropshot pendek, sedang = tengah, kencang = clear dalam; ayunan kencang ke bawah pada kok tinggi = smash. Sepak bola: pelan = umpan/tembakan lemah, kencang = tembakan keras.
  - **Arah ayunan = arah aksi.** Kiri/kanan menentukan sisi lapangan (badminton) atau membelokkan tendangan dari garis ke gawang (sepak bola); ayunan ke atas mengangkat bola.
- Toleransi jangkauan pukulan badminton dilonggarkan 20% pada mode ini.

Detail teknis: percepatan linear dibaca di bingkai layar (mengikuti orientasi HP), dikirim dua kali — segera saat ayunan terdeteksi (animasi mulai) dan 125 ms kemudian dengan puncak ayunan (menyempurnakan arah/kekuatan sebelum titik kontak).

## Pengaturan tambahan

- **Tingkat CPU** (Mudah / Normal / Sulit) di lobi untuk mode Solo: mengubah kecepatan CPU, peluang gagal mengembalikan kok, dan waktu reaksi saat kick-off.
- **Efek:** partikel benturan raket/kaki, jejak kok & bola cepat, debu pendaratan, konfeti poin/gol, hentakan FOV kamera saat smash/tendangan, panah arah tendangan di lantai.
- **Visual karakter:** ikat kepala dibentuk dari kontur mesh kepala, motif jersey (selempang kuning P1, dua garis putih P2) dicat di shader, rim light lembut, kepala menoleh ke kok/bola, badan condong saat sprint/berbelok, pantulan lutut saat siaga, pose dihaluskan per tulang, kok dipegang di tangan kiri saat servis.
- **Visual arena:** pencahayaan lingkungan (`RoomEnvironment`) + lampu isi, penonton yang bergoyang dan mengangkat tangan saat ada poin/gol (animasi di shader, tanpa biaya CPU).
- **Performa:** objek arena statis dibekukan matriksnya, shader dikompilasi saat memuat (`compileAsync`), partikel memakai satu `Points` berpool, material atlet dibuang saat kembali ke lobi.

## Struktur

```
server/index.js          static + HTTPS self-signed + WebSocket (signaling & relay) + QR
public/index.html        layar utama (lobi, HUD, hasil)
public/controller.html   controller HP
public/js/main.js        alur aplikasi (lobi → main → hasil), pemasangan HP, jeda
public/js/net.js         sisi host: signaling WebRTC + fallback relay
public/js/controller.js  joystick, tombol, sensor gerak, WebRTC jawaban
public/js/fx.js          partikel (benturan, jejak, konfeti)
public/js/stage.js       renderer, 1/2 kamera orang ketiga, layar terbagi
public/js/athlete.js     atlet berrig + animasi prosedural bersama (siap, lari, langkah samping, servis, ayunan, tendangan, selebrasi)
public/js/arenas.js      stadion indoor: lapangan badminton & lapangan mini sepak bola, lantai parket, tribun + penonton berinstans, papan iklan, banner
public/js/props.js       raket, kok, bola, gawang, bangku, papan skor (+ pohon/penonton/langit tak terpakai)
public/js/games/*.js     aturan & fisika badminton / sepak bola + CPU
public/models/*.glb      karakter (lihat ASSETS.md)
tools/export_chars.py    ekspor ulang karakter dari Blender (npm run export:characters)
```

## Cara kerja jaringan

Controller dan host bertukar sinyal lewat WebSocket, lalu membuka **data channel WebRTC** (tanpa server STUN; cukup di LAN yang sama). Bila WebRTC gagal (mis. isolasi klien Wi-Fi atau mDNS tidak teratasi), input otomatis lewat **relay WebSocket** yang sama — tetap berfungsi. Transport aktif tampil di HP dan panel QR ("WebRTC" / "relay"). Simulasi pertandingan 100% di layar utama; HP hanya mengirim input.

## Animasi & kontak

Setiap aksi punya tiga fase — ancang-ancang, kontak, gerak lanjut (`ACTIONS` di `athlete.js`). Fisika kok/bola berubah tepat pada callback kontak raket/kaki, dan lengan raket diarahkan ke posisi kok yang diprediksi saat kontak.

## Catatan & batasan

- Karakter berasal dari model pengguna (lihat `ASSETS.md` untuk catatan lisensi). Jaket P1 pada model asli berupa polo; warna kobalt, ikat kepala, gelang, dan garis kuning diagonal ditambahkan lewat shader/properti.
- Sertifikat HTTPS bersifat self-signed (dibuat otomatis di `.certs/`, tidak di-commit). Untuk menghilangkan peringatan gunakan `mkcert` dan ganti `.certs/key.pem` + `cert.pem`.
- Diuji di Chromium (pane bawaan) dengan simulasi input/sensor; belum diuji di perangkat HP fisik, iOS Safari, ataupun TV.
- Performa split-screen: ±216 draw call dan ±200k segitiga per frame. Pada pane uji bawaan ±29 fps (renderer perangkat lunak); pada GPU sungguhan seharusnya jauh lebih tinggi. Jika berat, kurangi `shadowMap` di `arenas.js` atau `pixelRatio` di `stage.js`.
