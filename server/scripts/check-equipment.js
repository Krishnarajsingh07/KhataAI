/**
 * Script to check equipment records for all businesses of the current user
 * Run with: node scripts/check-equipment.js
 */
require('dotenv').config({ path: 'c:/Users/Lenovo/OneDrive/Desktop/MLOP/khataai/server/.env' });
const mongoose = require('mongoose');
const Equipment = require('../models/Equipment');
const Business = require('../models/Business');
const User = require('../models/User');

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI not found in .env');
    process.exit(1);
  }

  try {
    await mongoose.connect(uri);
    console.log('Connected to MongoDB');

    // Find the user (Krishna Raj Singh Sisodiya - assuming email or name)
    const user = await User.findOne({ name: { $regex: 'Krishna', $options: 'i' } });
    if (!user) {
      console.error('User not found');
      process.exit(1);
    }
    console.log(`\nUser: ${user.name} (${user._id})`);

    // Find all businesses for this owner
    const businesses = await Business.find({ owner: user._id });
    console.log(`\nFound ${businesses.length} businesses:`);
    for (const biz of businesses) {
      console.log(`  - ${biz.name} (${biz._id}) [isActive: ${biz.isActive}, isDefault: ${biz.isDefault}]`);
    }

    // For each business, find equipment
    for (const biz of businesses) {
      console.log(`\n=== Equipment for "${biz.name}" (${biz._id}) ===`);
      const equipment = await Equipment.find({ owner: user._id, business: biz._id })
        .sort({ createdAt: 1 })
        .lean();

      if (equipment.length === 0) {
        console.log('  No equipment records');
        continue;
      }

      console.log(`  Total records: ${equipment.length}`);
      for (const eq of equipment) {
        console.log(`  - _id: ${eq._id}`);
        console.log(`    name: "${eq.name}"`);
        console.log(`    type: "${eq.type}"`);
        console.log(`    registrationNumber: "${eq.registrationNumber}"`);
        console.log(`    hourlyRate: ${eq.hourlyRate}`);
        console.log(`    fixedServiceRate: ${eq.fixedServiceRate}`);
        console.log(`    status: ${eq.status}`);
        console.log(`    isActive: ${eq.isActive}`);
        console.log(`    deletedAt: ${eq.deletedAt || 'null'}`);
        console.log(`    createdAt: ${eq.createdAt}`);
        console.log(`    updatedAt: ${eq.updatedAt}`);
        console.log('');
      }
    }

    // Also check Service records for comparison
    const Service = require('../models/Service');
    for (const biz of businesses) {
      console.log(`\n=== Services for "${biz.name}" (${biz._id}) ===`);
      const services = await Service.find({ owner: user._id, business: biz._id })
        .sort({ createdAt: 1 })
        .lean();

      if (services.length === 0) {
        console.log('  No service records');
        continue;
      }

      console.log(`  Total records: ${services.length}`);
      for (const svc of services) {
        console.log(`  - _id: ${svc._id}`);
        console.log(`    name: "${svc.name}"`);
        console.log(`    rate: ${svc.rate}`);
        console.log(`    unit: ${svc.unit}`);
        console.log(`    isEquipment: ${svc.isEquipment}`);
        console.log(`    isActive: ${svc.isActive}`);
        console.log(`    createdAt: ${svc.createdAt}`);
        console.log('');
      }
    }

    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
}

main();