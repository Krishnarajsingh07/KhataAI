/**
 * Restore utility for KhataAI database backups.
 *
 * Usage:
 *   node scripts/restore.js              # List available backups
 *   node scripts/restore.js <filename>  # Restore from specific backup
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const BACKUP_DIR = path.join(__dirname, '..', 'backups');

/**
 * List all available backups with details.
 */
const listBackups = () => {
  try {
    const files = fs.readdirSync(BACKUP_DIR)
      .filter(f => f.startsWith('khataai-backup-'))
      .sort();
    return files.map(f => ({
      filename: f,
      size: fs.statSync(path.join(BACKUP_DIR, f)).size,
      dateStr: f.replace('khataai-backup-', '').replace('.json', ''),
    }));
  } catch (err) {
    console.error('❌ Could not list backups:', err.message);
    return [];
  }
};

/**
 * Restore a specific backup file.
 * @param {string} filename - The backup filename (e.g. khataai-backup-2024-01-15-14-30-00.json)
 */
const restoreBackup = async (filename) => {
  const backupPath = path.join(BACKUP_DIR, filename);
  if (!fs.existsSync(backupPath)) {
    throw new Error(`Backup file not found: ${filename}`);
  }

  const backupData = JSON.parse(fs.readFileSync(backupPath, 'utf-8'));

  try {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/khataai';
    await mongoose.connect(uri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    // Restore each collection
    for (const [name, docs] of Object.entries(backupData.collections)) {
      if (!mongoose.models[name]) {
        console.warn(`⚠️ Model "${name}" not found in current DB — skipping`);
        continue;
      }
      const Model = mongoose.model(name);
      // Clear existing data first
      await Model.deleteMany({});
      // Insert restored data
      if (docs && docs.length > 0) {
        await Model.insertMany(docs);
        console.log(`🔄 Restored ${docs.length} ${name} records`);
      } else {
        console.log(`ℹ️ No ${name} records to restore`);
      }
    }

    console.log('✅ Restore complete!');
    await mongoose.disconnect();
    return true;
  } catch (err) {
    console.error('❌ Restore failed:', err.message);
    await mongoose.disconnect();
    throw err;
  }
};

/**
 * Manual CLI entry point.
 */
const main = async () => {
  const args = process.argv.slice(2);

  if (args.includes('--list') || args.length === 0) {
    const backups = listBackups();
    if (backups.length === 0) {
      console.log('📦 No backups found in', BACKUP_DIR);
    } else {
      console.log(`📦 Found ${backups.length} backup(s):`);
      backups.forEach(b => {
        const sizeKB = (b.size / 1024).toFixed(1);
        console.log(`  - ${b.filename} (${sizeKB} KB)`);
      });
    }
  } else {
    const filename = args[0];
    console.log(`🔄 Restoring backup: ${filename}`);
    await restoreBackup(filename);
  }
};

main();
