const mongoose = require('mongoose');
const URI = 'mongodb+srv://krishnarajsinghsisodiya00_db_user:krishnaraj07@khataai.ax8yzvs.mongodb.net/?retryWrites=true&w=majority';

async function main() {
  await mongoose.connect(URI, { serverSelectionTimeoutMS: 15000, connectTimeoutMS: 10000 });
  console.log('Connected to MongoDB Atlas');

  const db = mongoose.connection.db;

  const collections = await db.listCollections().toArray();
  console.log('\nCollections:', collections.map(c => c.name));

  const users = await db.collection('users').find({}).toArray();
  console.log('\n=== USERS ===');
  users.forEach(u => {
    console.log(`  _id: ${u._id}, name: ${u.name || u.fullName || '—'}, email: ${u.email || '—'}`);
  });

  const businesses = await db.collection('businesses').find({}).toArray();
  console.log('\n=== ALL BUSINESSES ===');
  businesses.forEach(b => {
    // We'll count below after grouping
    console.log(`  _id: ${b._id}, owner: ${b.owner}, name: "${b.name}", isDefault: ${b.isDefault}, isActive: ${b.isActive}, createdAt: ${b.createdAt}`);
  });

  // Group by owner
  console.log('\n=== BUSINESSES BY OWNER ===');
  const byOwner = {};
  businesses.forEach(b => {
    if (!byOwner[String(b.owner)]) byOwner[String(b.owner)] = [];
    byOwner[String(b.owner)].push(b);
  });

  for (const [ownerId, bizs] of Object.entries(byOwner)) {
    console.log(`\nOwner ${ownerId}: ${bizs.length} businesses`);
    for (const b of bizs) {
      // Count customers, transactions, bills per business
      const custCount = await db.collection('customers').countDocuments({ business: b._id });
      const txCount = await db.collection('transactions').countDocuments({ business: b._id });
      const billCount = await db.collection('bills').countDocuments({ business: b._id });
      console.log(`  - _id: ${b._id}, name: "${b.name}", isDefault: ${b.isDefault}, isActive: ${b.isActive}, createdAt: ${b.createdAt}`);
      console.log(`    customers: ${custCount}, transactions: ${txCount}, bills: ${billCount}`);
    }
  }

  // Count total per owner across all customers (including null business)
  console.log('\n=== TOTAL CUSTOMERS PER OWNER ===');
  for (const ownerId of Object.keys(byOwner)) {
    const total = await db.collection('customers').countDocuments({ owner: ownerId });
    console.log(`  owner ${ownerId}: ${total} total customers`);
  }

  await mongoose.disconnect();
  console.log('\nDone.');
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
