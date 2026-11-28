-- Database Schema untuk Xyra Bot Permanent Voice Lock

CREATE TABLE IF NOT EXISTS `guild_settings` (
  `guild_id` VARCHAR(32) NOT NULL,
  `voice_channel_id` VARCHAR(32) DEFAULT NULL,
  `voice_lock_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `twentyfour_seven` TINYINT(1) NOT NULL DEFAULT 0,
  `joined_by` VARCHAR(32) DEFAULT NULL,
  `last_voice_joined_at` DATETIME DEFAULT NULL,
  PRIMARY KEY (`guild_id`),
  INDEX `idx_voice_lock` (`voice_lock_enabled`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Penyesuaian Kolom Tambahan Jika Tabel Sudah Ada
SET @migration_sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'guild_settings'
     AND COLUMN_NAME = 'voice_channel_id') = 0,
  'ALTER TABLE `guild_settings` ADD COLUMN `voice_channel_id` VARCHAR(32) DEFAULT NULL',
  'SELECT 1'
);
PREPARE migration_stmt FROM @migration_sql;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @migration_sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'guild_settings'
     AND COLUMN_NAME = 'voice_lock_enabled') = 0,
  'ALTER TABLE `guild_settings` ADD COLUMN `voice_lock_enabled` TINYINT(1) NOT NULL DEFAULT 0',
  'SELECT 1'
);
PREPARE migration_stmt FROM @migration_sql;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @migration_sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'guild_settings'
     AND COLUMN_NAME = 'twentyfour_seven') = 0,
  'ALTER TABLE `guild_settings` ADD COLUMN `twentyfour_seven` TINYINT(1) NOT NULL DEFAULT 0',
  'SELECT 1'
);
PREPARE migration_stmt FROM @migration_sql;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @migration_sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'guild_settings'
     AND COLUMN_NAME = 'joined_by') = 0,
  'ALTER TABLE `guild_settings` ADD COLUMN `joined_by` VARCHAR(32) DEFAULT NULL',
  'SELECT 1'
);
PREPARE migration_stmt FROM @migration_sql;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @migration_sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'guild_settings'
     AND COLUMN_NAME = 'last_voice_joined_at') = 0,
  'ALTER TABLE `guild_settings` ADD COLUMN `last_voice_joined_at` DATETIME DEFAULT NULL',
  'SELECT 1'
);
PREPARE migration_stmt FROM @migration_sql;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;
