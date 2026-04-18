const express = require('express');
const Request = require('../models/Request');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

function aiCategorize(title, description) {
  const text = `${title} ${description}`.toLowerCase();

  const categories = [
    { keywords: ['javascript', 'react', 'node', 'python', 'java', 'html', 'css'], category: 'Programming' },
    { keywords: ['design', 'ui', 'ux', 'figma'], category: 'Design' },
    { keywords: ['data', 'analytics', 'sql', 'database'], category: 'Data' },
    { keywords: ['deploy', 'server', 'docker', 'aws'], category: 'DevOps' },
    { keywords: ['career', 'job', 'interview'], category: 'Career' },
  ];

  for (const { keywords, category } of categories) {
    if (keywords.some((kw) => text.includes(kw))) {
      return category;
    }
  }

  return 'General';
}

function aiGenerateTags(title, description) {
  const text = `${title} ${description}`;
  const words = text
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, '').toLowerCase())
    .filter((w) => w.length > 3);

  const unique = [...new Set(words)];
  return unique.slice(0, 5);
}

function aiSummary(description) {
  if (!description) return '';
  if (description.length <= 150) return description;
  return `${description.substring(0, 150)}...`;
}

router.get('/', async (req, res) => {
  try {
    const { category, urgency, status, search, sort, limit, author, page } = req.query;
    const filter = {};

    if (category) filter.category = category;
    if (urgency) filter.urgency = urgency;
    if (status) filter.status = status;
    if (author) filter.author = author;

    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    let sortOption = { createdAt: -1 };
    if (sort === 'oldest') sortOption = { createdAt: 1 };
    if (sort === 'newest' || sort === 'latest') sortOption = { createdAt: -1 };
    if (sort === 'urgent') sortOption = { urgency: -1, createdAt: -1 };

    const limitNum = Math.min(parseInt(limit, 10) || 100, 500);
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const skip = (pageNum - 1) * limitNum;

    const [requests, total] = await Promise.all([
      Request.find(filter)
        .populate('author', 'name avatar trustScore')
        .populate('helpers', 'name avatar trustScore')
        .sort(sortOption)
        .skip(skip)
        .limit(limitNum),
      Request.countDocuments(filter),
    ]);

    res.json({ requests, total });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const request = await Request.findByIdAndUpdate(
      req.params.id,
      { $inc: { views: 1 } },
      { new: true }
    )
      .populate('author', 'name avatar trustScore')
      .populate('helpers', 'name avatar trustScore');

    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    res.json(request);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.post('/', authMiddleware, async (req, res) => {
  try {
    const { title, description, urgency, category: bodyCategory, tags: bodyTags } = req.body;

    const category =
      (bodyCategory && String(bodyCategory).trim()) || aiCategorize(title, description);
    let tags = aiGenerateTags(title, description);
    if (Array.isArray(bodyTags) && bodyTags.length) {
      const merged = [
        ...bodyTags.map((t) => String(t).trim().toLowerCase()),
        ...tags,
      ];
      tags = [...new Set(merged)].filter(Boolean).slice(0, 8);
    }
    const aiSummaryText = aiSummary(description);

    const request = new Request({
      title,
      description,
      category,
      urgency: urgency || 'medium',
      tags,
      aiSummary: aiSummaryText,
      author: req.user.id,
    });

    await request.save();

    const matchingUsers = await User.find({
      skills: { $in: tags },
      _id: { $ne: req.user.id },
    });

    const notifications = matchingUsers.map((user) => ({
      recipient: user._id,
      type: 'match',
      title: 'Matches your skills',
      message: `A new request "${title}" matches your skills.`,
      relatedRequest: request._id,
      link: `/request/${request._id}`,
    }));

    if (notifications.length > 0) {
      await Notification.insertMany(notifications);
    }

    const populated = await Request.findById(request._id).populate(
      'author',
      'name avatar trustScore'
    );

    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.put('/:id/help', authMiddleware, async (req, res) => {
  try {
    const request = await Request.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    if (request.helpers.some((h) => String(h) === String(req.user.id))) {
      return res.status(400).json({ message: 'You have already offered help on this request' });
    }

    request.helpers.push(req.user.id);
    await request.save();

    await Notification.create({
      recipient: request.author,
      type: 'help_offered',
      title: 'Someone offered to help',
      message: `Someone offered to help with your request "${request.title}".`,
      relatedRequest: request._id,
      link: `/request/${request._id}`,
    });

    await User.findByIdAndUpdate(req.user.id, {
      $inc: { helpGiven: 1, points: 10 },
    });

    const updated = await Request.findById(req.params.id)
      .populate('author', 'name avatar trustScore')
      .populate('helpers', 'name avatar trustScore');

    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.put('/:id/solve', authMiddleware, async (req, res) => {
  try {
    const request = await Request.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    const actor = await User.findById(req.user.id).select('isAdmin');
    const isAuthor = String(request.author) === String(req.user.id);
    const isAdmin = actor && actor.isAdmin;

    if (!isAuthor && !isAdmin) {
      return res.status(403).json({
        message: 'Only the author or an admin can mark this request as solved',
      });
    }

    request.status = 'solved';
    await request.save();

    await User.findByIdAndUpdate(request.author, {
      $inc: { helpReceived: 1 },
    });

    for (const helperId of request.helpers) {
      const helper = await User.findByIdAndUpdate(
        helperId,
        { $inc: { trustScore: 5, points: 25 } },
        { new: true }
      );

      if (!helper) continue;

      const existing = helper.badges || [];
      const toAdd = [];
      if (helper.helpGiven >= 1 && !existing.includes('First Helper')) toAdd.push('First Helper');
      if (helper.helpGiven >= 10 && !existing.includes('Helpful Hand')) toAdd.push('Helpful Hand');
      if (helper.helpGiven >= 50 && !existing.includes('Community Hero')) toAdd.push('Community Hero');
      if (helper.trustScore >= 100 && !existing.includes('Trusted Member')) toAdd.push('Trusted Member');

      if (toAdd.length > 0) {
        await User.findByIdAndUpdate(helperId, {
          $addToSet: { badges: { $each: toAdd } },
        });
      }
    }

    const updated = await Request.findById(req.params.id)
      .populate('author', 'name avatar trustScore')
      .populate('helpers', 'name avatar trustScore');

    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const request = await Request.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    const user = await User.findById(req.user.id);
    const isAuthor = String(request.author) === String(req.user.id);
    const isAdmin = user && user.isAdmin;

    if (!isAuthor && !isAdmin) {
      return res.status(403).json({ message: 'Not authorized to delete this request' });
    }

    await Request.findByIdAndDelete(req.params.id);

    res.json({ message: 'Request deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
