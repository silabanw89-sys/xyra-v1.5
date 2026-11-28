#!/bin/bash
# ==========================================================
#  Xyra Bot - VPS Startup Script
#  Script ini menginstall dependencies dan menjalankan bot
#  menggunakan PM2 agar auto-restart dan auto-start saat boot
# ==========================================================

set -e

echo "=========================================="
echo "  Xyra Bot - VPS Deployment Script"
echo "=========================================="

# Cek Node.js
if ! command -v node &> /dev/null; then
    echo "[ERROR] Node.js belum terinstall!"
    echo "Install dengan: curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs"
    exit 1
fi

NODE_VERSION=$(node -v)
echo "[INFO] Node.js version: $NODE_VERSION"

# Cek npm
if ! command -v npm &> /dev/null; then
    echo "[ERROR] npm belum terinstall!"
    exit 1
fi

# Install PM2 secara global jika belum ada
if ! command -v pm2 &> /dev/null; then
    echo "[SETUP] Menginstall PM2 secara global..."
    npm install -g pm2
fi

echo "[INFO] PM2 version: $(pm2 -v)"

# Install dependencies proyek
echo "[SETUP] Menginstall dependencies..."
npm install --production

# Buat folder logs jika belum ada
mkdir -p logs

# Cek apakah .env ada
if [ ! -f .env ]; then
    echo "[WARNING] File .env belum ada!"
    echo "Salin .env.example menjadi .env dan isi konfigurasi:"
    echo "  cp .env.example .env"
    echo "  nano .env"
    exit 1
fi

# Stop bot jika sudah berjalan
pm2 delete xyra-bot 2>/dev/null || true

# Start bot dengan PM2
echo "[START] Menjalankan Xyra Bot dengan PM2..."
pm2 start ecosystem.config.js

# Simpan konfigurasi PM2 agar persist setelah reboot
pm2 save

echo ""
echo "=========================================="
echo "  ✅ Xyra Bot berhasil dijalankan!"
echo "=========================================="
echo ""
echo "Perintah berguna:"
echo "  pm2 logs xyra-bot       - Lihat log bot"
echo "  pm2 status              - Cek status bot"
echo "  pm2 restart xyra-bot    - Restart bot"
echo "  pm2 stop xyra-bot       - Stop bot"
echo "  pm2 monit               - Monitoring realtime"
echo ""
echo "Agar bot otomatis jalan saat VPS reboot, jalankan:"
echo "  pm2 startup"
echo "  (Lalu copy-paste perintah yang diberikan PM2)"
echo "  pm2 save"
echo ""

