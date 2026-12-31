'use strict';

/**
 * Shared user lookup/creation helpers used by all three login paths:
 *   - password login (existing)
 *   - email OTP (new)
 *   - WhatsApp OTP (new)
 *
 * Centralizing these guarantees that every path ends up with a real User
 * document and issues the same JWT via generateToken(user._id).
 */

const crypto = require('crypto');
const User = require('../models/User');

const generateRandomPassword = () => crypto.randomBytes(24).toString('hex');

/**
 * Find a user by email, or create one if none exists.
 * Email-only OTP users get phone: '' and a random placeholder password.
 */
const findOrCreateUserByEmail = async (email) => {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) {
    throw new Error('Email is required');
  }

  let user = await User.findOne({ email: normalized });
  if (user) return user;

  user = await User.create({
    name: normalized.split('@')[0],
    email: normalized,
    phone: '',
    password: generateRandomPassword(),
  });
  return user;
};

/**
 * Find a user by phone, or create one if none exists.
 * Phone-only OTP users get a derived email, a name from the last 4 digits,
 * and a random placeholder password.
 */
const findOrCreateUserByPhone = async (phone) => {
  const normalized = String(phone || '').trim();
  if (!normalized) {
    throw new Error('Phone is required');
  }

  let user = await User.findOne({ phone: normalized });
  if (user) return user;

  const last4 = normalized.slice(-4);
  user = await User.create({
    name: `WhatsApp User ${last4}`,
    email: `${normalized}@khataai.local`,
    phone: normalized,
    password: generateRandomPassword(),
  });
  return user;
};

module.exports = {
  findOrCreateUserByEmail,
  findOrCreateUserByPhone,
  generateRandomPassword,
};
