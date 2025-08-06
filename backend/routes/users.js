const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Form = require('../models/Form');
const Submission = require('../models/Submission');
const { authenticateToken, requireVerified } = require('../middleware/auth');

const router = express.Router();

// Get user profile
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    
    // Get user statistics
    const userStats = await Submission.getUserStats(req.user._id);
    
    // Get recent forms
    const recentForms = await Form.find({ creator: req.user._id })
      .sort({ updatedAt: -1 })
      .limit(5)
      .select('title status type analytics');

    // Get recent submissions
    const recentSubmissions = await Submission.find({ submitter: req.user._id })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('form', 'title type')
      .select('status createdAt quiz');

    res.json({
      user: user.getPublicProfile(),
      stats: userStats,
      recentForms,
      recentSubmissions
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ message: 'Failed to fetch profile' });
  }
});

// Update user profile
router.put('/profile', authenticateToken, [
  body('name').optional().trim().isLength({ min: 2, max: 50 }).withMessage('Name must be between 2 and 50 characters'),
  body('preferences.theme').optional().isIn(['light', 'dark', 'auto']).withMessage('Invalid theme'),
  body('preferences.notifications.email').optional().isBoolean().withMessage('Invalid email notification setting'),
  body('preferences.notifications.push').optional().isBoolean().withMessage('Invalid push notification setting')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, preferences } = req.body;
    const user = await User.findById(req.user._id);

    if (name) user.name = name;
    if (preferences) {
      if (preferences.theme) user.preferences.theme = preferences.theme;
      if (preferences.notifications) {
        if (preferences.notifications.email !== undefined) {
          user.preferences.notifications.email = preferences.notifications.email;
        }
        if (preferences.notifications.push !== undefined) {
          user.preferences.notifications.push = preferences.notifications.push;
        }
      }
    }

    await user.save();

    res.json({
      message: 'Profile updated successfully',
      user: user.getPublicProfile()
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ message: 'Failed to update profile' });
  }
});

// Get user's forms
router.get('/forms', authenticateToken, async (req, res) => {
  try {
    const { page = 1, limit = 10, status, type, search, sortBy = 'updatedAt', sortOrder = 'desc' } = req.query;
    const skip = (page - 1) * limit;

    let query = { creator: req.user._id };
    
    if (status) query.status = status;
    if (type) query.type = type;
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const forms = await Form.find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Form.countDocuments(query);

    res.json({
      forms,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        hasNext: skip + forms.length < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get user forms error:', error);
    res.status(500).json({ message: 'Failed to fetch forms' });
  }
});

// Get user's submissions
router.get('/submissions', authenticateToken, async (req, res) => {
  try {
    const { page = 1, limit = 10, status, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
    const skip = (page - 1) * limit;

    let query = { submitter: req.user._id };
    if (status) query.status = status;

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const submissions = await Submission.find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit))
      .populate('form', 'title type');

    const total = await Submission.countDocuments(query);

    res.json({
      submissions,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        hasNext: skip + submissions.length < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get user submissions error:', error);
    res.status(500).json({ message: 'Failed to fetch submissions' });
  }
});

// Get user statistics
router.get('/stats', authenticateToken, async (req, res) => {
  try {
    // Get submission statistics
    const submissionStats = await Submission.getUserStats(req.user._id);

    // Get form statistics
    const formStats = await Form.aggregate([
      { $match: { creator: req.user._id } },
      {
        $group: {
          _id: null,
          totalForms: { $sum: 1 },
          publishedForms: {
            $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] }
          },
          draftForms: {
            $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 1, 0] }
          },
          quizForms: {
            $sum: { $cond: [{ $eq: ['$quiz.isQuiz', true] }, 1, 0] }
          },
          totalViews: { $sum: '$analytics.views' },
          totalSubmissions: { $sum: '$analytics.submissions' }
        }
      }
    ]);

    // Get recent activity
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const recentForms = await Form.countDocuments({
      creator: req.user._id,
      createdAt: { $gte: thirtyDaysAgo }
    });
    const recentSubmissions = await Submission.countDocuments({
      submitter: req.user._id,
      createdAt: { $gte: thirtyDaysAgo }
    });

    // Get top performing forms
    const topForms = await Form.find({ creator: req.user._id, status: 'published' })
      .sort({ 'analytics.submissions': -1 })
      .limit(5)
      .select('title analytics type');

    res.json({
      submissions: submissionStats,
      forms: formStats[0] || {
        totalForms: 0,
        publishedForms: 0,
        draftForms: 0,
        quizForms: 0,
        totalViews: 0,
        totalSubmissions: 0
      },
      recent: {
        forms: recentForms,
        submissions: recentSubmissions
      },
      topForms
    });
  } catch (error) {
    console.error('Get user stats error:', error);
    res.status(500).json({ message: 'Failed to fetch user statistics' });
  }
});

// Delete user account
router.delete('/account', authenticateToken, [
  body('password').notEmpty().withMessage('Password is required for account deletion')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { password } = req.body;
    const user = await User.findById(req.user._id).select('+password');

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(400).json({ message: 'Incorrect password' });
    }

    // Delete user's forms and submissions
    await Form.deleteMany({ creator: req.user._id });
    await Submission.deleteMany({ submitter: req.user._id });

    // Delete user
    await User.findByIdAndDelete(req.user._id);

    res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({ message: 'Failed to delete account' });
  }
});

// Get user by ID (public profile)
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId).select('-password -email');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Get public forms
    const publicForms = await Form.find({
      creator: userId,
      status: 'published',
      isPublic: true
    })
      .sort({ 'analytics.submissions': -1 })
      .limit(10)
      .select('title description category analytics');

    res.json({
      user: user.getPublicProfile(),
      publicForms
    });
  } catch (error) {
    console.error('Get user by ID error:', error);
    res.status(500).json({ message: 'Failed to fetch user' });
  }
});

module.exports = router;