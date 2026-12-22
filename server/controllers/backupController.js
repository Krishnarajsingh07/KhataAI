const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const BACKUP_DIR = path.join(__dirname, '..', 'backups');
const Settings = require('../models/Settings');

const exportData = require('./settingsController').exportData;

// Ensure backup directory exists
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

/**
 * POST /api/settings/backup — Create a manual backup
 */
const createBackup = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: 'Database not connected. Please try again later.',
      });
    }

    // Import backup script functions inline
    const { createBackup } = require('../scripts/backup');

    // This won't work directly - need to call the function differently
    // Let's use a simpler approach: just export current state to JSON
    const collections = {};

    // Get all collections from mongoose
    const modelNames = Object.keys(mongoose.models);
    for (const name of modelNames) {
      try {
        const Model = mongoose.model(name);
        const docs = await Model.find({ owner: req.user._id }).lean();
        collections[name] = docs;
      } catch (e) {
        collections[name] = [];
      }
    }

    const timestamp = new Date();
    const backupName = `khataai-backup-${timestamp.toISOString().slice(0, 10)}-${timestamp.toTimeString().slice(0, 8).replace(/:/g, '-')}.json`;
    const backupPath = path.join(BACKUP_DIR, backupName);

    // Add last backup timestamp to settings
    await Settings.findOneAndUpdate(
      { owner: req.user._id },
      { lastBackup: timestamp },
      { upsert: true, new: true }
    );

    fs.writeFileSync(backupPath, JSON.stringify({ timestamp, collections }, null, 2));

    res.status(200).json({
      success: true,
      message: 'Backup created successfully',
      backupName,
    });
  } catch (err) {
    console.error('Backup error:', err.message);
    res.status(500).json({
      success: false,
      message: 'Backup failed. Please try again.',
    });
  }
};

/**
 * GET /api/settings/backups — List all available backups
 */
const listBackups = async (req, res) => {
  try {
    const files = fs.readdirSync(BACKUP_DIR)
      .filter(f => f.startsWith('khataai-backup-'))
      .sort();

    const backups = files.map(f => {
      const stat = fs.statSync(path.join(BACKUP_DIR, f));
      return {
        filename: f,
        size: stat.size,
        date: f.replace('khataai-backup-', '').replace('.json', ''),
      };
    });

    res.status(200).json({
      success: true,
      backups,
    });
  } catch (err) {
    console.error('List backups error:', err.message);
    res.status(500).json({
      success: false,
      message: 'Could not list backups.',
    });
  }
};

/**
 * POST /api/settings/restore — Restore from a backup file
 */
const restoreBackup = async (req, res) => {
  try {
    const { filename } = req.body;
    if (!filename) {
      return res.status(400).json({
        success: false,
        message: 'Backup filename is required.',
      });
    }

    const backupPath = path.join(BACKUP_DIR, filename);
    if (!fs.existsSync(backupPath)) {
      return res.status(404).json({
        success: false,
        message: 'Backup file not found.',
      });
    }

    const backupData = JSON.parse(fs.readFileSync(backupPath, 'utf-8'));

    try {
      // Clear existing data and restore
      const modelNames = Object.keys(backupData.collections);
      for (const name of modelNames) {
        if (mongoose.models[name]) {
          await mongoose.models[name].deleteMany({ owner: req.user._id });
          await mongoose.models[name].insertMany(backupData.collections[name]);
        }
      }

      res.status(200).json({
        success: true,
        message: `Restored ${backupData.collections ? Object.keys(backupData.collections).length : 0} collections from backup.`,
      });
    } catch (err) {
      console.error('Restore error:', err.message);
      return res.status(500).json({
        success: false,
        message: 'Restore failed. Please try again.',
      });
    }
  } catch (err) {
    console.error('Restore controller error:', err.message);
    res.status(500).json({
      success: false,
      message: 'Restore failed.',
    });
  }
};

module.exports = { createBackup, listBackups, restoreBackup, exportData };
