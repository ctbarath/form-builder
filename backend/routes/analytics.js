const express = require('express');
const User = require('../models/User');
const Form = require('../models/Form');
const Submission = require('../models/Submission');
const Feedback = require('../models/Feedback');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// Apply admin middleware to all routes
router.use(authenticateToken, requireAdmin);

// Get platform overview analytics
router.get('/overview', async (req, res) => {
  try {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Total counts
    const totalUsers = await User.countDocuments();
    const totalForms = await Form.countDocuments();
    const totalSubmissions = await Submission.countDocuments();
    const totalFeedback = await Feedback.countDocuments();

    // Recent activity (last 30 days)
    const recentUsers = await User.countDocuments({ createdAt: { $gte: thirtyDaysAgo } });
    const recentForms = await Form.countDocuments({ createdAt: { $gte: thirtyDaysAgo } });
    const recentSubmissions = await Submission.countDocuments({ createdAt: { $gte: thirtyDaysAgo } });
    const recentFeedback = await Feedback.countDocuments({ createdAt: { $gte: thirtyDaysAgo } });

    // Weekly activity (last 7 days)
    const weeklyUsers = await User.countDocuments({ createdAt: { $gte: sevenDaysAgo } });
    const weeklyForms = await Form.countDocuments({ createdAt: { $gte: sevenDaysAgo } });
    const weeklySubmissions = await Submission.countDocuments({ createdAt: { $gte: sevenDaysAgo } });

    // User statistics
    const activeUsers = await User.countDocuments({ isActive: true });
    const verifiedUsers = await User.countDocuments({ isEmailVerified: true });
    const bannedUsers = await User.countDocuments({ isBanned: true });

    // Form statistics
    const publishedForms = await Form.countDocuments({ status: 'published' });
    const draftForms = await Form.countDocuments({ status: 'draft' });
    const quizForms = await Form.countDocuments({ 'quiz.isQuiz': true });
    const publicForms = await Form.countDocuments({ isPublic: true });

    // Submission statistics
    const completedSubmissions = await Submission.countDocuments({ status: 'completed' });
    const quizSubmissions = await Submission.countDocuments({ 'quiz.isQuiz': true });
    const anonymousSubmissions = await Submission.countDocuments({ isAnonymous: true });

    // Average metrics
    const avgSubmissionsPerForm = totalForms > 0 ? (totalSubmissions / totalForms).toFixed(2) : 0;
    const avgFormsPerUser = totalUsers > 0 ? (totalForms / totalUsers).toFixed(2) : 0;
    const completionRate = totalSubmissions > 0 ? ((completedSubmissions / totalSubmissions) * 100).toFixed(2) : 0;

    res.json({
      totals: {
        users: totalUsers,
        forms: totalForms,
        submissions: totalSubmissions,
        feedback: totalFeedback
      },
      recent: {
        users: recentUsers,
        forms: recentForms,
        submissions: recentSubmissions,
        feedback: recentFeedback
      },
      weekly: {
        users: weeklyUsers,
        forms: weeklyForms,
        submissions: weeklySubmissions
      },
      users: {
        active: activeUsers,
        verified: verifiedUsers,
        banned: bannedUsers,
        unverified: totalUsers - verifiedUsers
      },
      forms: {
        published: publishedForms,
        draft: draftForms,
        quiz: quizForms,
        public: publicForms
      },
      submissions: {
        completed: completedSubmissions,
        quiz: quizSubmissions,
        anonymous: anonymousSubmissions
      },
      averages: {
        submissionsPerForm: parseFloat(avgSubmissionsPerForm),
        formsPerUser: parseFloat(avgFormsPerUser),
        completionRate: parseFloat(completionRate)
      }
    });
  } catch (error) {
    console.error('Overview analytics error:', error);
    res.status(500).json({ message: 'Failed to fetch overview analytics' });
  }
});

// Get growth analytics
router.get('/growth', async (req, res) => {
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

    // User growth over time
    const userGrowth = await User.aggregate([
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
    const formGrowth = await Form.aggregate([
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
    const submissionGrowth = await Submission.aggregate([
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

    // Feedback growth over time
    const feedbackGrowth = await Feedback.aggregate([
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

    res.json({
      userGrowth,
      formGrowth,
      submissionGrowth,
      feedbackGrowth
    });
  } catch (error) {
    console.error('Growth analytics error:', error);
    res.status(500).json({ message: 'Failed to fetch growth analytics' });
  }
});

// Get form analytics
router.get('/forms', async (req, res) => {
  try {
    // Form categories distribution
    const formCategories = await Form.aggregate([
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // Form types distribution
    const formTypes = await Form.aggregate([
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // Form status distribution
    const formStatus = await Form.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // Top performing forms
    const topForms = await Form.find({ status: 'published' })
      .sort({ 'analytics.submissions': -1 })
      .limit(10)
      .populate('creator', 'name')
      .select('title analytics creator category type');

    // Most viewed forms
    const mostViewedForms = await Form.find({ status: 'published' })
      .sort({ 'analytics.views': -1 })
      .limit(10)
      .populate('creator', 'name')
      .select('title analytics creator category type');

    // Field type usage
    const fieldTypes = await Form.aggregate([
      { $unwind: '$fields' },
      {
        $group: {
          _id: '$fields.type',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    res.json({
      categories: formCategories,
      types: formTypes,
      status: formStatus,
      topForms,
      mostViewedForms,
      fieldTypes
    });
  } catch (error) {
    console.error('Form analytics error:', error);
    res.status(500).json({ message: 'Failed to fetch form analytics' });
  }
});

// Get user analytics
router.get('/users', async (req, res) => {
  try {
    // User registration by month
    const userRegistrations = await User.aggregate([
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    // User role distribution
    const userRoles = await User.aggregate([
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // User verification status
    const userVerification = await User.aggregate([
      {
        $group: {
          _id: '$isEmailVerified',
          count: { $sum: 1 }
        }
      }
    ]);

    // User activity status
    const userActivity = await User.aggregate([
      {
        $group: {
          _id: '$isActive',
          count: { $sum: 1 }
        }
      }
    ]);

    // Top active users
    const topActiveUsers = await User.aggregate([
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
          lastActivity: 1,
          createdAt: 1
        }
      },
      { $sort: { formsCount: -1, submissionsCount: -1 } },
      { $limit: 10 }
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
          formsCount: { $size: '$forms' },
          submissionsCount: { $size: '$submissions' }
        }
      },
      {
        $group: {
          _id: null,
          avgFormsPerUser: { $avg: '$formsCount' },
          avgSubmissionsPerUser: { $avg: '$submissionsCount' },
          maxFormsPerUser: { $max: '$formsCount' },
          maxSubmissionsPerUser: { $max: '$submissionsCount' }
        }
      }
    ]);

    res.json({
      registrations: userRegistrations,
      roles: userRoles,
      verification: userVerification,
      activity: userActivity,
      topActiveUsers,
      engagement: userEngagement[0] || {
        avgFormsPerUser: 0,
        avgSubmissionsPerUser: 0,
        maxFormsPerUser: 0,
        maxSubmissionsPerUser: 0
      }
    });
  } catch (error) {
    console.error('User analytics error:', error);
    res.status(500).json({ message: 'Failed to fetch user analytics' });
  }
});

// Get submission analytics
router.get('/submissions', async (req, res) => {
  try {
    // Submission status distribution
    const submissionStatus = await Submission.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // Quiz vs regular submissions
    const submissionTypes = await Submission.aggregate([
      {
        $group: {
          _id: '$quiz.isQuiz',
          count: { $sum: 1 }
        }
      }
    ]);

    // Anonymous vs authenticated submissions
    const submissionAuth = await Submission.aggregate([
      {
        $group: {
          _id: '$isAnonymous',
          count: { $sum: 1 }
        }
      }
    ]);

    // Quiz performance analytics
    const quizPerformance = await Submission.aggregate([
      { $match: { 'quiz.isQuiz': true } },
      {
        $group: {
          _id: null,
          totalQuizzes: { $sum: 1 },
          avgScore: { $avg: '$quiz.percentage' },
          avgTimeTaken: { $avg: '$quiz.timeTaken' },
          passedCount: {
            $sum: { $cond: [{ $eq: ['$quiz.passed', true] }, 1, 0] }
          }
        }
      }
    ]);

    // Device type distribution
    const deviceTypes = await Submission.aggregate([
      {
        $group: {
          _id: '$metadata.deviceType',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // Browser distribution
    const browsers = await Submission.aggregate([
      {
        $group: {
          _id: '$metadata.browser',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    res.json({
      status: submissionStatus,
      types: submissionTypes,
      authentication: submissionAuth,
      quizPerformance: quizPerformance[0] || {
        totalQuizzes: 0,
        avgScore: 0,
        avgTimeTaken: 0,
        passedCount: 0
      },
      deviceTypes,
      browsers
    });
  } catch (error) {
    console.error('Submission analytics error:', error);
    res.status(500).json({ message: 'Failed to fetch submission analytics' });
  }
});

// Get feedback analytics
router.get('/feedback', async (req, res) => {
  try {
    // Rating distribution
    const ratingDistribution = await Feedback.aggregate([
      {
        $group: {
          _id: '$rating',
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Feedback status distribution
    const feedbackStatus = await Feedback.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // Feedback categories
    const feedbackCategories = await Feedback.aggregate([
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // Average rating
    const avgRating = await Feedback.aggregate([
      {
        $group: {
          _id: null,
          avgRating: { $avg: '$rating' },
          totalFeedback: { $sum: 1 }
        }
      }
    ]);

    // Most helpful feedback
    const mostHelpfulFeedback = await Feedback.find()
      .sort({ 'helpful.count': -1 })
      .limit(10)
      .populate('user', 'name')
      .populate('form', 'title')
      .select('title message helpful rating category');

    res.json({
      ratingDistribution,
      status: feedbackStatus,
      categories: feedbackCategories,
      average: avgRating[0] || { avgRating: 0, totalFeedback: 0 },
      mostHelpful: mostHelpfulFeedback
    });
  } catch (error) {
    console.error('Feedback analytics error:', error);
    res.status(500).json({ message: 'Failed to fetch feedback analytics' });
  }
});

module.exports = router;