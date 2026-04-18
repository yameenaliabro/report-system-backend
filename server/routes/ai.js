const express = require('express');
const Request = require('../models/Request');
const User = require('../models/User');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.get('/insights', authMiddleware, async (req, res) => {
  try {
    const trendingCategoriesRaw = await Request.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    const trendingCategories = trendingCategoriesRaw.map((c) => ({
      name: c._id || 'Unknown',
      category: c._id,
      count: c.count,
    }));

    const busiestTimes = await Request.aggregate([
      { $group: { _id: { $hour: '$createdAt' }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 7 },
    ]);

    const mostNeededSkillsRaw = await Request.aggregate([
      { $match: { status: 'open' } },
      { $unwind: '$tags' },
      { $group: { _id: '$tags', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 12 },
    ]);

    const mostNeededSkills = mostNeededSkillsRaw.map((s) => ({
      name: s._id,
      skill: s._id,
      count: s.count,
    }));

    const activeRequests = await Request.countDocuments({ status: 'open' });
    const total = await Request.countDocuments();
    const solved = await Request.countDocuments({ status: 'solved' });
    const communityHealthScore =
      total > 0 ? Math.round((solved / total) * 100) : 72;

    const dayActivity = await Request.aggregate([
      {
        $group: {
          _id: { $dayOfWeek: '$createdAt' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const communityTrends = dayActivity.map((d) => ({
      day: dayNames[((d._id - 1 + 7) % 7)],
      label: dayNames[((d._id - 1 + 7) % 7)],
      count: d.count,
      value: d.count,
    }));

    const currentUser = await User.findById(req.user.id);

    const openRequests = await Request.find({
      status: 'open',
      author: { $ne: req.user.id },
    })
      .populate('author', 'name avatar trustScore')
      .limit(80);

    let suggestedMatches = openRequests;
    if (currentUser && currentUser.skills && currentUser.skills.length > 0) {
      const skillsLower = currentUser.skills.map((s) => s.toLowerCase());
      suggestedMatches = openRequests.filter((r) => {
        const blob = `${r.title} ${r.description} ${(r.tags || []).join(' ')}`.toLowerCase();
        return skillsLower.some((sk) => blob.includes(sk));
      });
    }
    suggestedMatches = suggestedMatches.slice(0, 10);

    const trendingCategory = trendingCategories[0]?.name || 'N/A';
    const mostNeededSkill = mostNeededSkills[0]?.name || 'N/A';

    const tips = [
      'Listing more skills on your profile improves AI match suggestions for open requests.',
      busiestTimes[0]
        ? `Peak request hour: ${busiestTimes[0]._id}:00 — helpers who are online then close tickets faster.`
        : 'Helping others increases your trust score and leaderboard rank.',
      solved < total
        ? `${communityHealthScore}% of requests are resolved — every solved thread strengthens the community.`
        : 'Thanks for being part of the community.',
    ];

    const tip = tips[0];

    const personalizedSuggestions = suggestedMatches.map((r) => ({
      _id: r._id,
      title: r.title,
      description: r.description,
      category: r.category,
      reason: 'Matches your listed skills',
      createdAt: r.createdAt,
    }));

    res.json({
      trendingCategories,
      busiestTimes,
      mostNeededSkills,
      neededSkills: mostNeededSkills,
      suggestedMatches,
      suggestions: personalizedSuggestions,
      personalizedSuggestions,
      communityTrends,
      activityTrends: communityTrends,
      trendingCategory,
      mostNeededSkill,
      activeRequests,
      communityHealthScore,
      tips,
      tip,
      quickTips: tips,
      matchScore:
        currentUser && currentUser.skills && currentUser.skills.length > 0
          ? Math.min(95, 40 + currentUser.skills.length * 8)
          : undefined,
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.get('/suggestions/:requestId', async (req, res) => {
  try {
    const request = await Request.findById(req.params.requestId);
    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    const similarRequests = await Request.find({
      _id: { $ne: request._id },
      $or: [{ category: request.category }, { tags: { $in: request.tags } }],
    })
      .populate('author', 'name avatar trustScore')
      .limit(5);

    const candidates = await User.find({
      _id: { $ne: request.author },
    })
      .select('name avatar skills trustScore points helpGiven')
      .limit(100);

    const tagParts = (request.tags || []).map((t) => String(t).toLowerCase());

    const suggestedHelpers = candidates
      .filter((u) =>
        (u.skills || []).some((s) => {
          const sl = s.toLowerCase();
          return tagParts.some((t) => sl.includes(t) || t.includes(sl.slice(0, Math.min(4, sl.length))));
        })
      )
      .slice(0, 10);

    res.json({
      similarRequests,
      suggestedHelpers,
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.post('/rewrite', authMiddleware, async (req, res) => {
  try {
    const { text } = req.body;

    if (!text) {
      return res.status(400).json({ message: 'Text is required' });
    }

    let improved = text.replace(/(^\s*\w|[.!?]\s*\w)/g, (match) => match.toUpperCase());

    const sentences = improved.split(/(?<=[.!?])\s+/);
    if (sentences.length > 3) {
      const problemSection = sentences.slice(0, Math.ceil(sentences.length / 2)).join(' ');
      const detailSection = sentences.slice(Math.ceil(sentences.length / 2)).join(' ');
      improved = `**Problem:**\n${problemSection}\n\n**Details:**\n${detailSection}`;
    }

    if (!/[.!?]$/.test(improved.trim())) {
      improved = `${improved.trim()}.`;
    }

    res.json({
      original: text,
      improved,
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
