const mongoose = require('mongoose');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');

// Guard: return 503 if DB not connected
const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected. Please try again later.' });
    return false;
  }
  return true;
};

// ─── Helper ────────────────────────────────────────────────────────────────
const userPayload = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  createdAt: user.createdAt,
});


// ─── POST /api/auth/register ───────────────────────────────────────────────
const register = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    // Validate required fields first (no DB needed)
    if (!name || !email || !phone || !password) {
      return res.status(400).json({ success: false, message: 'All fields are required.' });
    }

    if (!checkDB(res)) return;

    // Check for duplicate email
    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }

    // Create user (password hashed by pre-save hook)
    const user = await User.create({ name, email, phone, password });
    const token = generateToken(user._id);

    return res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      token,
      user: userPayload(user),
    });
  } catch (err) {
    console.error('register error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ─── POST /api/auth/login ──────────────────────────────────────────────────
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    if (!checkDB(res)) return;

    // Explicitly select password (it has select:false in schema)
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const token = generateToken(user._id);

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user: userPayload(user),
    });
  } catch (err) {
    console.error('login error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ─── GET /api/auth/me ──────────────────────────────────────────────────────
const getMe = async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      user: userPayload(req.user),
    });
  } catch (err) {
    console.error('getMe error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { register, login, getMe, userPayload };
