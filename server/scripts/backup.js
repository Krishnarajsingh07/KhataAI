/**
 * Database backup utility for KhataAI.
 *
 * - Creates daily JSON backups of all MongoDB collections
 * - Stores backups in server/backups/ directory with timestamp
 * - Keeps last 30 days of backups (auto-cleans old ones)
 * - Exports a "Last backed up" timestamp to settings
 *
 * Usage (run manually or schedule with cron):
 *   node scripts/backup.js       # Create backup
 *   node scripts/restore.js      # List and restore from backups
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Customer = require('./server/models/Customer');
const Transaction = require('./server/models/Transaction');
const Reminder = require('./server/models/Reminder');
const Business = require('./server/models/Business');
const Bill = require('./server/models/Bill');
const Equipment = require('./server/models/Equipment');
const EquipmentUsage = require('./server/models/EquipmentUsage');
const Expense = require('./server/models/Expense');
const PaymentPromise = require('./server/models/PaymentPromise');
const CallbackSchedule = require('./server/models/CallbackSchedule');
const ChatMessage = require('./server/models/ChatMessage');
const StockMovement = require('./server/models/StockMovement');
const Notification = require('./server/models/Notification');
const CallLog = require('./server/models/CallLog');

const BACKUP_DIR = path.join(__dirname, 'backups');
const MAX_BACKUPS = 30; // Keep last 30 days

// Ensure backup directory exists
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

/**
 * Get all mongoose models that should be backed up.
 */
const getModels = () => [
  { name: 'Customer', model: Customer },
  { name: 'Transaction', model: Transaction },
  { name: 'Reminder', model: Reminder },
  { name: 'Business', model: Business },
  { name: 'Bill', model: Bill },
  { name: 'Equipment', model: Equipment },
  { name: 'EquipmentUsage', model: EquipmentUsage },
  { name: 'Expense', model: Expense },
  { name: 'PaymentPromise', model: PaymentPromise },
  { name: 'CallbackSchedule', model: CallbackSchedule },
  { name: 'ChatMessage', model: ChatMessage },
  { name: 'StockMovement', model: StockMovement },
  { name: 'Notification', model: Notification },
  { name: 'CallLog', model: CallLog },
];

/**
 * Export a single model's data to JSON.
 */
const exportModel = async (model) => {
  try {
    const docs = await model.find({}).lean();
    return docs;
  } catch (err) {
    console.error(`Backup error for ${model.collection.name}:`, err.message);
    return [];
  }
};

/**
 * Create a backup snapshot.
 */
const createBackup = async () => {
  const timestamp = new Date();
  const dateStr = timestamp.toISOString().slice(0, 10).replace(/-/g, '');
  const timeStr = timestamp.toTimeString().slice(0, 8).replace(/:/g, '-');
  const backupName = `khataai-backup-${dateStr}-${timeStr}.json`;

  try {
    // Connect to MongoDB
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/khataai';
    await mongoose.connect(uri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    const backupData = {
      timestamp: timestamp.toISOString(),
      database: 'khataai',
      collections: {},
    };

    // Export each model
    for (const { name, model } of getModels()) {
      const docs = await exportModel(model);
      backupData.collections[name] = docs;
    }

    // Write backup file
    const backupPath = path.join(BACKUP_DIR, backupName);
    fs.writeFileSync(backupPath, JSON.stringify(backupData, null, 2));

    console.log(`✅ Backup created: ${backupName}`);

    // Clean old backups (keep MAX_BACKUPS)
    const files = fs.readdirSync(BACKUP_DIR)
      .filter(f => f.startsWith('khataai-backup-'))
      .sort();
    while (files.length > MAX_BACKUPS) {
      const oldFile = path.join(BACKUP_DIR, files.shift());
      fs.unlinkSync(oldFile);
      console.log(`🗑️ Removed old backup: ${path.basename(oldFile)}`);
    }

    // Update "last backed up" in settings (if settings model exists)
    try {
      const Settings = require('./server/models/Settings');
      await Settings.findOneAndUpdate(
        { owner: null }, // settings doc with no owner
        { lastBackup: timestamp },
        { upsert: true, new: true }
      );
      console.log('📅 Updated lastBackup timestamp in settings');
    } catch (e) {
      console.log('⚠️ Could not update settings (Settings model may not exist yet)');
    }

    await mongoose.disconnect();
    return backupPath;
  } catch (err) {
    console.error('❌ Backup failed:', err.message);
    await mongoose.disconnect();
    throw err;
  }
};

/**
 * List available backups.
 */
const listBackups = () => {
  try {
    const files = fs.readdirSync(BACKUP_DIR)
      .filter(f => f.startsWith('khataai-backup-'))
      .sort();
    return files.map(f => ({
      filename: f,
      size: fs.statSync(path.join(BACKUP_DIR, f)).size,
      date: f.replace('khataai-backup-', '').replace('.json', '').replace(/-/g, ' '),
    }));
  } catch (err) {
    console.error('❌ Could not list backups:', err.message);
    return [];
  }
};

/**
 * Restore from a backup file.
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
      const Model = mongoose.model(name);
      // Clear existing data first
      await Model.deleteMany({});
      // Insert restored data
      if (docs && docs.length > 0) {
        await Model.insertMany(docs);
        console.log(`🔄 Restored ${docs.length} ${name} records`);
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

module.exports = { createBackup, listBackups, restoreBackup };
