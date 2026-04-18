const express = require('express');
const User = require('../models/User');
const Request = require('../models/Request');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.get('/leaderboard', async (req, res) => {
  try {
    const users = await User.find()
      .sort({ points: -1 })
      .limit(20)
      .select('name avatar points helpGiven trustScore badges createdAt email role isAdmin');

    res.json({ users });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.get('/stats', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select(
      'helpGiven trustScore points'
    );
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const myRequests = await Request.countDocuments({ author: req.user.id });

    const totalUsers = await User.countDocuments();
    const totalRequests = await Request.countDocuments();
    const solvedRequests = await Request.countDocuments({ status: 'solved' });

    res.json({
      myRequests,
      helpGiven: user.helpGiven,
      trustScore: user.trustScore,
      points: user.points,
      totalUsers,
      totalRequests,
      solvedRequests,
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.get('/', authMiddleware, async (req, res) => {
  try {
    const me = await User.findById(req.user.id).select('isAdmin');
    if (!me || !me.isAdmin) {
      return res.status(403).json({ message: 'Admin access required' });
    }

    const users = await User.find()
      .select('-password')
      .sort({ createdAt: -1 });

    res.json({ users });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const { name, bio, skills, needHelpWith, location, avatar } = req.body;

    const updateFields = {};
    if (name !== undefined) updateFields.name = name;
    if (bio !== undefined) updateFields.bio = bio;
    if (skills !== undefined) updateFields.skills = skills;
    if (needHelpWith !== undefined) updateFields.needHelpWith = needHelpWith;
    if (location !== undefined) updateFields.location = location;
    if (avatar !== undefined) updateFields.avatar = avatar;

    const user = await User.findByIdAndUpdate(req.user.id, updateFields, {
      new: true,
    }).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json(user);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
