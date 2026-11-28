# Xyra Bot - Permanent Voice Lock Feature

Source code Discord Bot dengan fitur Permanent Voice Lock, pemutar musik YouTube, dan integrasi database MySQL.

## Cara Install & Setup

1. **Install Dependencies**
   Di Windows PowerShell, jalankan perintah ini dari folder proyek agar PowerShell menggunakan executable npm, bukan `npm.ps1`:
   ```powershell
   & "C:\Program Files\nodejs\npm.cmd" install
   ```
   Jangan jalankan `npm install npm.cmd`; itu akan mencoba mengunduh paket bernama `npm.cmd`.
   Di Command Prompt, macOS, atau Linux, gunakan `npm install`.

2. **Konfigurasi Database MySQL (opsional)**
   - Tanpa database, biarkan `DB_ENABLED=false`. Bot dan fitur musik tetap berjalan; `/join` bersifat sementara dan `/247` serta pemulihan Voice Lock setelah restart tidak tersedia.
   - Untuk Permanent Voice, buat database di panel hosting, import `database.sql`, lalu atur `DB_ENABLED=true`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, dan `DB_NAME` dari detail database tersebut.
   - Di hosting container seperti Pterodactyl, `DB_HOST=localhost` menunjuk ke container bot itu sendiri. Gunakan hostname database dari halaman **Databases** panel (bukan alamat localhost); masukkan port terpisah di `DB_PORT`.
   - Jika database aktif tetapi tidak dapat dijangkau saat startup, bot tetap online dan menampilkan petunjuk koneksi di log; Voice Lock tidak dipulihkan.

3. **Konfigurasi File Environment**
   - Salin file `.env.example` menjadi `.env`.
   - Isi `DISCORD_TOKEN` dengan token bot dari Discord Developer Portal, `CLIENT_ID` dengan Application ID, `GUILD_ID` dengan ID server Discord tempat bot digunakan, dan `WELCOME_CHANNEL_ID` dengan ID channel untuk pesan sambutan.
   - Untuk fitur Permanent Voice, aktifkan database dan isi kredensial MySQL. Tanpa database, gunakan `DB_ENABLED=false`.
   - Untuk checker FiveM, isi `FIVEM_SERVERS` dengan daftar endpoint server yang ingin dicari dan yang dapat Anda akses, format `NamaKota|http://HOST:30120`. Pisahkan setiap kota/server dengan titik koma, misalnya `KotaA|http://HOST_A:30120;KotaB|http://HOST_B:30120`. Bot meminta `/players.json` ke semua endpoint tersebut setiap command dijalankan, sehingga hasilnya live dan pencarian nama bersifat sebagian/tidak peka huruf besar-kecil. VPS harus dapat mengakses endpoint `/players.json` setiap server. Fitur ini tidak mencari otomatis ke semua server FiveM di seluruh dunia; server harus ditambahkan ke daftar.
   - Pastikan bot sudah diundang ke server dengan scope `bot` dan `applications.commands`. Dengan `GUILD_ID` valid, slash command didaftarkan langsung ke server tersebut agar segera muncul.
   - Untuk mengaktifkan welcome/goodbye, isi `WELCOME_CHANNEL_ID` di `.env`, lalu aktifkan **Server Members Intent** di Discord Developer Portal → **Bot** → **Privileged Gateway Intents**. Bot memerlukan izin **View Channel** dan **Send Messages** di channel tersebut. Jika fitur ini tidak dipakai, biarkan `WELCOME_CHANNEL_ID` kosong; bot tidak akan meminta intent anggota.
   - Gunakan Node.js 22.12 atau lebih baru untuk kompatibilitas voice Discord terbaru.
   - Jangan membagikan atau mengunggah `.env`. Jika token pernah terpublikasi, reset token bot di Discord Developer Portal lalu perbarui `.env`.

4. **Jalankan Bot**
   Di Windows PowerShell:
   ```powershell
   & "C:\Program Files\nodejs\npm.cmd" start
   ```
   Di Command Prompt, macOS, atau Linux, gunakan `npm start`.

## Struktur File
- `database.sql` - Skema tabel & penyesuaian MySQL.
- `db.js` - Modul koneksi & helper kueri MySQL.
- `voiceManager.js` - Logika penanganan Voice Connection & Auto-Reconnect.
- `index.js` - Entry point bot & auto-restore saat startup.
- `ecosystem.config.js` - Konfigurasi PM2 untuk deployment VPS.
- `start.sh` - Script otomatis untuk deploy di VPS Linux.
- `commands/join.js` - Perintah Slash `/join`.
- `commands/leave.js` - Perintah Slash `/leave`.
- `commands/twentyfour-seven.js` - Perintah Slash `/247`.
- `commands/help.js` - Panduan penggunaan semua command melalui `/help`.
- `musicManager.js` - Pencarian dan stream YouTube dengan `@distube/ytdl-core`, antrean per server, serta status playback.
- `musicControls.js` - Tombol Play, Pause, dan Skip pada balasan `/play`.
- `assets/welcome.png` - Banner untuk pesan sambutan.
- `assets/goodbye.png` - Banner untuk pesan perpisahan.
- `assets/help.png` - Banner untuk panduan `/help`.
- Perintah musik: `/play` (judul atau tautan YouTube), `/queue`, `/skip`, dan `/stop`. Balasan `/play` memiliki tombol **Play** untuk melanjutkan lagu yang dijeda, **Pause** untuk menjeda lagu, dan **Skip** untuk melewati lagu. Kontrol tombol hanya dapat digunakan oleh pengguna yang berada di voice channel yang sama dengan bot.
- `/cek-player nama:<nama>` - Mencari nama atau bagian nama pemain secara live pada semua server yang terdaftar di `FIVEM_SERVERS`. Command dibatasi untuk Administrator/Manage Server dan hanya mengembalikan nama serta ID pemain yang ditemukan. Server publik FiveM lain harus dikonfigurasi terlebih dahulu dan menyediakan endpoint `/players.json` yang dapat dijangkau bot.
- `/help` - Menampilkan panduan command dan fitur bot.
- Pesan sambutan dan perpisahan otomatis dikirim ke channel pada `WELCOME_CHANNEL_ID`.

## Jalankan lewat GitHub Actions (sementara)

GitHub Actions dapat menjalankan bot dari repository tanpa VPS, tetapi runner bersifat sementara dan job ini dihentikan otomatis setelah 350 menit. Untuk bot yang harus online 24/7, gunakan VPS dengan PM2 atau layanan hosting bot.

1. Push repository beserta file `.github/workflows/run-bot.yml` ke GitHub.
2. Buka **Settings → Secrets and variables → Actions → New repository secret**. Tambahkan `DISCORD_TOKEN` dengan token bot dari Discord Developer Portal. Jangan simpan token langsung di file atau commit ke repository.
3. Tambahkan secret opsional `GUILD_ID`, `WELCOME_CHANNEL_ID`, dan `FIVEM_SERVERS` jika menggunakan fitur terkait.
4. Untuk Permanent Voice, tambahkan secret `DB_ENABLED` bernilai `true` dan secret `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, serta `DB_NAME`. Jika tidak memakai database, biarkan `DB_ENABLED` kosong; workflow menggunakan `false`.
5. Buka tab **Actions → Run Xyra Bot → Run workflow**. Bot berjalan selama job aktif; pilih job untuk melihat log. Untuk menghentikannya, pilih **Cancel workflow**.

## Deploy di VPS (Linux)

### Cara Cepat (Otomatis)
```bash
# Upload project ke VPS, lalu jalankan:
chmod +x start.sh
./start.sh
```

### Cara Manual

1. **Install Node.js 22+ di VPS**
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

2. **Install PM2 secara global**
   ```bash
   npm install -g pm2
   ```

3. **Upload project dan install dependencies**
   ```bash
   cd /home/xyra-bot    # atau path project kamu
   npm install --production
   ```

4. **Konfigurasi `.env`**
   ```bash
   cp .env.example .env
   nano .env             # Isi semua konfigurasi
   ```

5. **Jalankan bot dengan PM2**
   ```bash
   pm2 start ecosystem.config.js
   pm2 save
   ```

6. **Aktifkan auto-start saat VPS reboot**
   ```bash
   pm2 startup
   # PM2 akan menampilkan perintah sudo — salin dan jalankan perintah tersebut
   pm2 save
   ```

### Perintah PM2 yang Berguna
| Perintah | Fungsi |
|---|---|
| `pm2 logs xyra-bot` | Lihat log bot realtime |
| `pm2 status` | Cek status bot |
| `pm2 restart xyra-bot` | Restart bot |
| `pm2 stop xyra-bot` | Stop bot |
| `pm2 monit` | Monitoring CPU & Memory |
| `pm2 flush xyra-bot` | Hapus log lama |

### Fitur Auto-Reconnect
Bot memiliki sistem auto-reconnect berlapis:
- **Level 1 — Discord.js Internal**: Discord.js otomatis reconnect saat WebSocket terputus.
- **Level 2 — Session Recovery**: Jika session invalidated, bot akan login ulang dengan exponential backoff (5s → 10s → 30s → 1m → 2m).
- **Level 3 — Voice Reconnect**: Koneksi voice channel otomatis dipulihkan setelah reconnect.
- **Level 4 — PM2 Process Manager**: Jika bot crash total, PM2 restart proses secara otomatis.
- **Level 5 — VPS Reboot**: PM2 startup memastikan bot berjalan otomatis saat VPS reboot.

Untuk auto-connect setelah VPS reboot, aktifkan dan isi MySQL (`DB_ENABLED=true`), lalu gunakan `/247` saat berada di voice channel tujuan. `/join` juga menyimpan Voice Lock secara otomatis saat database aktif. Setelah bot menyala kembali, Voice Lock akan membuat bot mencoba masuk ke channel tersimpan; bot tentu tidak dapat terhubung selama VPS benar-benar mati. Jalankan `pm2 startup`, ikuti perintah systemd yang ditampilkan, lalu `pm2 save` agar PM2 hidup saat VPS boot. Beri bot izin **Connect** dan **Speak** di channel tersebut.
#   x y r a - v 1 . 5  
 #   x y r a - v 1 . 5  
 