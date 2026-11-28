/**
 * PM2 Ecosystem Configuration
 * 
 * Konfigurasi ini memastikan bot:
 * - Auto-restart jika crash
 * - Auto-start saat VPS reboot
 * - Log terkelola dengan rotasi
 * - Monitoring memory & CPU
 * 
 * Penggunaan:
 *   pm2 start ecosystem.config.js
 *   pm2 save
 *   pm2 startup    (agar otomatis jalan saat VPS boot)
 */
module.exports = {
  apps: [
    {
      name: 'xyra-bot',
      script: 'index.js',
      cwd: __dirname,

      // === Auto-Restart ===
      autorestart: true,             // Restart otomatis jika crash
      max_restarts: 15,              // Maks restart dalam window
      min_uptime: '10s',             // Jika mati < 10 detik, dianggap crash loop
      restart_delay: 5000,           // Tunggu 5 detik sebelum restart
      exp_backoff_restart_delay: 100,// Exponential backoff saat crash berulang

      // === Resource Limits ===
      max_memory_restart: '512M',    // Restart jika memory melebihi 512MB

      // === Logging ===
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      error_file: 'logs/xyra-error.log',
      out_file: 'logs/xyra-out.log',
      merge_logs: true,
      log_type: 'json',

      // === Environment ===
      env: {
        NODE_ENV: 'production'
      },

      // === Watch (disabled di production) ===
      watch: false
    }
  ]
};

