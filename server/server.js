require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  if (process.env.MONGODB_URI) {
    // Wait for MongoDB to be ready before accepting any requests
    await connectDB();
  } else {
    console.warn('Warning: MONGODB_URI not set. Database features will not work.');
  }

  app.listen(PORT, () => {
    console.log(`KhataAI server running on port ${PORT}`);
  });
};

startServer();
