const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Form = require('../models/Form');
const Submission = require('../models/Submission');
const Feedback = require('../models/Feedback');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { sendEmail } = require('../utils/email');

const router = express.Router();

// Apply admin middleware to all routes
router.use(authenticateToken, requireAdmin);

// Get admin dashboard statistics
router.get('/dashboard', async (req, res) => {
  try {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Platform statistics
    const totalUsers = await User.countDocuments();
    const totalForms = await Form.countDocuments();
    const totalSubmissions = await Submission.countDocuments();
    const totalFeedback = await Feedback.countDocuments();

    // Recent activity
    const recentUsers = await User.countDocuments({ createdAt: { $gte: thirtyDaysAgo } });
    const recentForms = await Form.countDocuments({ createdAt: { $gte: thirtyDaysAgo } });
    const recentSubmissions = await Submission.countDocuments({ createdAt: { $gte: thirtyDaysAgo } });

    // User statistics
    const activeUsers = await User.countDocuments({ isActive: true });
    const verifiedUsers = await User.countDocuments({ isEmailVerified: true });
    const bannedUsers = await User.countDocuments({ isBanned: true });

    // Form statistics
    const publishedForms = await Form.countDocuments({ status: 'published' });
    const draftForms = await Form.countDocuments({ status: 'draft' });
    const quizForms = await Form.countDocuments({ 'quiz.isQuiz': true });

    // Top performing forms
    const topForms = await Form.find({ status: 'published' })
      .sort({ 'analytics.submissions': -1 })
      .limit(5)
      .populate('creator', 'name')
      .select('title analytics creator');

    // Recent submissions
    const recentSubmissionsList = await Submission.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('form', 'title')
      .populate('submitter', 'name email');

    // User growth over time
    const userGrowth = await User.aggregate([
      { $match: { createdAt: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Form submissions over time
    const submissionGrowth = await Submission.aggregate([
      { $match: { createdAt: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    res.json({
      platform: {
        totalUsers,
        totalForms,
        totalSubmissions,
        totalFeedback,
        recentUsers,
        recentForms,
        recentSubmissions
      },
      users: {
        active: activeUsers,
        verified: verifiedUsers,
        banned: bannedUsers
      },
      forms: {
        published: publishedForms,
        draft: draftForms,
        quiz: quizForms
      },
      topForms,
      recentSubmissions: recentSubmissionsList,
      analytics: {
        userGrowth,
        submissionGrowth
      }
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
    res.status(500).json({ message: 'Failed to fetch dashboard data' });
  }
});

// Get all users
router.get('/users', async (req, res) => {
  try {
    const { page = 1, limit = 20, search, role, status, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
    const skip = (page - 1) * limit;

    let query = {};
    
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }
    
    if (role) query.role = role;
    if (status) {
      if (status === 'active') query.isActive = true;
      else if (status === 'inactive') query.isActive = false;
      else if (status === 'banned') query.isBanned = true;
      else if (status === 'verified') query.isEmailVerified = true;
      else if (status === 'unverified') query.isEmailVerified = false;
    }

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const users = await User.find(query)
      .select('-password')
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit));

    const total = await User.countDocuments(query);

    res.json({
      users,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        hasNext: skip + users.length < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ message: 'Failed to fetch users' });
  }
});

// Get user by ID
router.get('/users/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Get user statistics
    const userStats = await Submission.getUserStats(userId);
    const feedbackStats = await Feedback.getUserFeedbackStats(userId);

    // Get user's forms
    const forms = await Form.find({ creator: userId })
      .sort({ createdAt: -1 })
      .limit(10);

    // Get user's recent submissions
    const submissions = await Submission.find({ submitter: userId })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('form', 'title');

    res.json({
      user,
      stats: {
        ...userStats,
        ...feedbackStats
      },
      forms,
      submissions
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ message: 'Failed to fetch user' });
  }
});

// Update user
router.put('/users/:userId', [
  body('name').optional().trim().isLength({ min: 2, max: 50 }).withMessage('Name must be between 2 and 50 characters'),
  body('role').optional().isIn(['user', 'admin']).withMessage('Invalid role'),
  body('isActive').optional().isBoolean().withMessage('Invalid active status'),
  body('isBanned').optional().isBoolean().withMessage('Invalid banned status')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { userId } = req.params;
    const updateData = req.body;

    // Prevent admin from banning themselves
    if (userId === req.user._id.toString() && updateData.isBanned) {
      return res.status(400).json({ message: 'Cannot ban your own account' });
    }

    const user = await User.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      message: 'User updated successfully',
      user
    });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ message: 'Failed to update user' });
  }
});

// Delete user
router.delete('/users/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    // Prevent admin from deleting themselves
    if (userId === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot delete your own account' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Delete user's forms and submissions
    await Form.deleteMany({ creator: userId });
    await Submission.deleteMany({ submitter: userId });
    await Feedback.deleteMany({ user: userId });

    // Delete user
    await User.findByIdAndDelete(userId);

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ message: 'Failed to delete user' });
  }
});

// Ban/Unban user
router.post('/users/:userId/ban', [
  body('reason').optional().trim().isLength({ max: 500 }).withMessage('Reason must be less than 500 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { userId } = req.params;
    const { reason } = req.body;

    // Prevent admin from banning themselves
    if (userId === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot ban your own account' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.isBanned = !user.isBanned;
    if (user.isBanned) {
      user.isActive = false; // Deactivate when banned
    }
    await user.save();

    // Send notification email
    if (user.isBanned && user.isEmailVerified) {
      try {
        await sendEmail({
          to: user.email,
          subject: 'Account Suspended',
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <div style="background: #dc3545; padding: 20px; text-align: center;">
                <h1 style="color: white; margin: 0;">Account Suspended</h1>
              </div>
              <div style="padding: 30px; background: #f9f9f9;">
                <h2 style="color: #333; margin-bottom: 20px;">Hello ${user.name}!</h2>
                <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
                  Your account has been suspended due to a violation of our terms of service.
                </p>
                ${reason ? `<p style="color: #666; line-height: 1.6; margin-bottom: 20px;"><strong>Reason:</strong> ${reason}</p>` : ''}
                <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
                  If you believe this is an error, please contact our support team.
                </p>
                <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
                <p style="color: #999; font-size: 12px; text-align: center;">
                  © 2024 Form & Quiz Builder. All rights reserved.
                </p>
              </div>
            </div>
          `
        });
      } catch (error) {
        console.error('Failed to send ban notification email:', error);
      }
    }

    res.json({
      message: `User ${user.isBanned ? 'banned' : 'unbanned'} successfully`,
      user: user.getPublicProfile()
    });
  } catch (error) {
    console.error('Ban user error:', error);
    res.status(500).json({ message: 'Failed to update user status' });
  }
});

// Get all forms (admin view)
router.get('/forms', async (req, res) => {
  try {
    const { page = 1, limit = 20, search, status, type, category, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
    const skip = (page - 1) * limit;

    let query = {};
    
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }
    
    if (status) query.status = status;
    if (type) query.type = type;
    if (category) query.category = category;

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const forms = await Form.find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit))
      .populate('creator', 'name email');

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
    console.error('Get forms error:', error);
    res.status(500).json({ message: 'Failed to fetch forms' });
  }
});

// Get all submissions (admin view)
router.get('/submissions', async (req, res) => {
  try {
    const { page = 1, limit = 20, search, status, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
    const skip = (page - 1) * limit;

    let query = {};
    
    if (search) {
      query.$or = [
        { 'submitter.name': { $regex: search, $options: 'i' } },
        { 'submitter.email': { $regex: search, $options: 'i' } },
        { 'form.title': { $regex: search, $options: 'i' } }
      ];
    }
    
    if (status) query.status = status;

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const submissions = await Submission.find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit))
      .populate('submitter', 'name email')
      .populate('form', 'title');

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
    console.error('Get submissions error:', error);
    res.status(500).json({ message: 'Failed to fetch submissions' });
  }
});

// Get platform analytics
router.get('/analytics', async (req, res) => {
  try {
    const { period = '30d' } = req.query;
    const now = new Date();
    let startDate;

    switch (period) {
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // User registration over time
    const userRegistrations = await User.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Form creation over time
    const formCreations = await Form.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Submission activity over time
    const submissionActivity = await Submission.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Top form categories
    const formCategories = await Form.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // Top field types
    const fieldTypes = await Form.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      { $unwind: '$fields' },
      {
        $group: {
          _id: '$fields.type',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // User engagement metrics
    const userEngagement = await User.aggregate([
      {
        $lookup: {
          from: 'forms',
          localField: '_id',
          foreignField: 'creator',
          as: 'forms'
        }
      },
      {
        $lookup: {
          from: 'submissions',
          localField: '_id',
          foreignField: 'submitter',
          as: 'submissions'
        }
      },
      {
        $project: {
          name: 1,
          email: 1,
          formsCount: { $size: '$forms' },
          submissionsCount: { $size: '$submissions' },
          lastActivity: 1
        }
      },
      { $sort: { formsCount: -1 } },
      { $limit: 10 }
    ]);

    res.json({
      userRegistrations,
      formCreations,
      submissionActivity,
      formCategories,
      fieldTypes,
      userEngagement
    });
  } catch (error) {
    console.error('Get analytics error:', error);
    res.status(500).json({ message: 'Failed to fetch analytics' });
  }
});

module.exports = router;