const express = require('express');
const mongoose = require('mongoose');
const Message = require('../models/Message');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.get('/conversations', authMiddleware, async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user.id);

    const messages = await Message.aggregate([
      {
        $match: {
          $or: [{ from: userId }, { to: userId }],
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: {
            $cond: [{ $eq: ['$from', userId] }, '$to', '$from'],
          },
          lastMessage: { $first: '$$ROOT' },
        },
      },
      { $sort: { 'lastMessage.createdAt': -1 } },
    ]);

    const partnerIds = messages.map((m) => m._id);
    const partners = await User.find({ _id: { $in: partnerIds } }).select('name avatar');

    const conversations = messages.map((m) => {
      const partner = partners.find((p) => p._id.toString() === m._id.toString());
      return {
        partner,
        lastMessage: m.lastMessage,
      };
    });

    res.json(conversations);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.get('/:userId', authMiddleware, async (req, res) => {
  try {
    const currentUserId = req.user.id;
    const otherUserId = req.params.userId;

    const messages = await Message.find({
      $or: [
        { from: currentUserId, to: otherUserId },
        { from: otherUserId, to: currentUserId },
      ],
    })
      .sort({ createdAt: 1 })
      .populate('from', 'name avatar')
      .populate('to', 'name avatar');

    await Message.updateMany(
      { from: otherUserId, to: currentUserId, read: false },
      { read: true }
    );

    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.post('/', authMiddleware, async (req, res) => {
  try {
    const { to, content, requestId } = req.body;

    const message = new Message({
      from: req.user.id,
      to,
      content,
      requestId: requestId || undefined,
    });

    await message.save();

    const sender = await User.findById(req.user.id).select('name');
    await Notification.create({
      recipient: to,
      type: 'message',
      title: 'New message',
      message: `${sender.name} sent you a message`,
      relatedUser: req.user.id,
      link: '/messages',
    });

    const populated = await Message.findById(message._id)
      .populate('from', 'name avatar')
      .populate('to', 'name avatar');

    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
