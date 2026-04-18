const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { authMiddleware, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

function toPublicUser(user) {
  if (!user) return null;
  const u = user.toObject ? user.toObject() : user;
  return {
    id: u._id,
    _id: u._id,
    name: u.name,
    email: u.email,
    role: u.role,
    onboarded: !!u.onboarded,
    isAdmin: !!u.isAdmin,
    avatar: u.avatar || '',
    bio: u.bio || '',
    skills: u.skills || [],
    needHelpWith: u.needHelpWith || [],
    location: u.location || '',
    trustScore: u.trustScore,
    points: u.points,
    helpGiven: u.helpGiven,
    helpReceived: u.helpReceived,
    badges: u.badges || [],
  };
}

const ROLE_MAP = {
  seeker: 'need-help',
  helper: 'can-help',
  both: 'both',
};

// POST /register - Register a new user
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, role: rawRole } = req.body;
    const role = ROLE_MAP[rawRole] || rawRole || 'both';

    if (!['need-help', 'can-help', 'both'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists with this email' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const adminEmail = process.env.ADMIN_EMAIL;
    const isAdmin = adminEmail && email.toLowerCase() === String(adminEmail).toLowerCase();

    const user = new User({
      name,
      email,
      password: hashedPassword,
      role,
      isAdmin: !!isAdmin,
    });

    await user.save();

    const token = jwt.sign({ id: user._id }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      token,
      user: toPublicUser(user),
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// POST /login - Login user
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign({ id: user._id }, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      token,
      user: toPublicUser(user),
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /me - Get current user
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json(toPublicUser(user));
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// PUT /onboard - Update user onboarding info
router.put('/onboard', authMiddleware, async (req, res) => {
  try {
    const {
      skills,
      needsHelp,
      needHelpWith,
      bio,
      location,
      avatar,
    } = req.body;

    const helpAreas = needHelpWith !== undefined ? needHelpWith : needsHelp;

    const update = {
      onboarded: true,
    };
    if (skills !== undefined) update.skills = skills;
    if (helpAreas !== undefined) update.needHelpWith = helpAreas;
    if (bio !== undefined) update.bio = bio;
    if (location !== undefined) update.location = location;
    if (avatar !== undefined) update.avatar = avatar;

    const user = await User.findByIdAndUpdate(req.user.id, update, {
      new: true,
    }).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ user: toPublicUser(user) });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
