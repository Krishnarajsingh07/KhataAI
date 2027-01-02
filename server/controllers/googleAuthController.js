'use strict';

const mongoose = require('mongoose');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const { generateRandomPassword } = require('../services/authHelpers');

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const checkDbReady = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected. Please try again later.' });
    return false;
  }
  return true;
};

const userPayload = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  createdAt: user.createdAt,
});

const googleLogin = async (req, res) => {
  console.log('[GoogleAuth] POST /api/auth/google reached');
  try {
    const credential = String((req.body && req.body.credential) || '').trim();
    if (!credential) {
      return res.status(400).json({ success: false, code: 'MISSING_CREDENTIAL', message: 'Google credential (ID token) is required.' });
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return res.status(501).json({ success: false, code: 'GOOGLE_NOT_CONFIGURED', message: 'Google sign-in is not configured on the server yet.' });
    }

    if (!checkDbReady(res)) return;

    // Verify Google ID token
    let ticket;
    try {
      console.log('[GoogleAuth] verifying token with clientID:', clientId);
      ticket = await client.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      console.log('[GoogleAuth] token verified successfully');
    } catch (err) {
      console.error('Google token verification failed:', err && err.message);
      return res.status(401).json({ success: false, code: 'INVALID_GOOGLE_TOKEN', message: 'Invalid or expired Google ID token.' });
    }

    const payload = ticket.getPayload();
    if (!payload || !payload.email || payload.email_verified !== true) {
      return res.status(400).json({ success: false, code: 'EMAIL_NOT_VERIFIED', message: 'Google email is not verified or missing.' });
    }

    const email = payload.email.trim().toLowerCase();
    const googleId = payload.sub;
    const name = payload.name || email.split('@')[0];
    const picture = payload.picture || '';

    // Find existing user by googleId or email
    let user = await User.findOne({
      $or: [{ googleId }, { email }],
    });

    if (user) {
      // Attach googleId and profilePhoto if missing
      let modified = false;
      if (!user.googleId) {
        user.googleId = googleId;
        modified = true;
      }
      if (!user.profilePhoto && picture) {
        user.profilePhoto = picture;
        modified = true;
      }
      if (modified) {
        await user.save();
      }
    } else {
      user = await User.create({
        name,
        email,
        googleId,
        profilePhoto: picture,
        authProvider: 'google',
        phone: '',
        password: generateRandomPassword(),
      });
    }

    const token = generateToken(user._id);

    return res.status(200).json({
      success: true,
      message: 'Google login successful.',
      token,
      user: userPayload(user),
    });
  } catch (err) {
    console.error('googleLogin error:', err && err.message);
    return res.status(500).json({ success: false, code: 'GOOGLE_LOGIN_ERROR', message: 'Unable to process Google sign-in right now.' });
  }
};

module.exports = {
  googleLogin,
};
