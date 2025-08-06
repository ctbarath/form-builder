const express = require('express');
const { body, validationResult } = require('express-validator');
const Form = require('../models/Form');
const Submission = require('../models/Submission');
const { authenticateToken, requireVerified, checkFormAccess, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// Get all forms for current user
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { page = 1, limit = 10, status, type, search } = req.query;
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

    const forms = await Form.find(query)
      .sort({ updatedAt: -1 })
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

// Get public forms
router.get('/public', async (req, res) => {
  try {
    const { page = 1, limit = 10, category, search } = req.query;
    const skip = (page - 1) * limit;

    let query = { 
      status: 'published', 
      isPublic: true,
      $or: [
        { 'settings.expiryDate': { $exists: false } },
        { 'settings.expiryDate': { $gt: new Date() } }
      ]
    };
    
    if (category) query.category = category;
    if (search) {
      query.$and = [
        query,
        {
          $or: [
            { title: { $regex: search, $options: 'i' } },
            { description: { $regex: search, $options: 'i' } }
          ]
        }
      ];
    }

    const forms = await Form.find(query)
      .sort({ 'analytics.views': -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('creator', 'name')
      .select('-fields -settings.password');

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
    console.error('Get public forms error:', error);
    res.status(500).json({ message: 'Failed to fetch public forms' });
  }
});

// Get form by ID (with access control)
router.get('/:formId', optionalAuth, async (req, res) => {
  try {
    const { formId } = req.params;
    const form = await Form.findById(formId)
      .populate('creator', 'name email')
      .populate('submissions', 'createdAt');

    if (!form) {
      return res.status(404).json({ message: 'Form not found' });
    }

    // Check if form is accessible
    if (!form.isAccessible()) {
      return res.status(404).json({ message: 'Form is not available' });
    }

    // Check access permissions
    const canView = 
      form.isPublic || 
      (req.user && (req.user.role === 'admin' || form.creator._id.toString() === req.user._id.toString()));

    if (!canView) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Increment view count for public forms
    if (form.isPublic && (!req.user || req.user._id.toString() !== form.creator._id.toString())) {
      form.analytics.views += 1;
      form.analytics.lastViewed = new Date();
      await form.save();
    }

    // Remove sensitive data for non-owners
    const formData = form.toObject();
    if (!req.user || (req.user.role !== 'admin' && form.creator._id.toString() !== req.user._id.toString())) {
      delete formData.settings.password;
      delete formData.notifications;
    }

    res.json({ form: formData });
  } catch (error) {
    console.error('Get form error:', error);
    res.status(500).json({ message: 'Failed to fetch form' });
  }
});

// Get form by share URL
router.get('/share/:shareUrl', optionalAuth, async (req, res) => {
  try {
    const { shareUrl } = req.params;
    const form = await Form.findOne({ shareUrl })
      .populate('creator', 'name');

    if (!form) {
      return res.status(404).json({ message: 'Form not found' });
    }

    // Check if form is accessible
    if (!form.isAccessible()) {
      return res.status(404).json({ message: 'Form is not available' });
    }

    // Check password protection
    if (form.settings.password && !req.body.password && !req.query.password) {
      return res.status(401).json({ 
        message: 'Password required',
        requiresPassword: true 
      });
    }

    if (form.settings.password && 
        req.body.password !== form.settings.password && 
        req.query.password !== form.settings.password) {
      return res.status(401).json({ message: 'Incorrect password' });
    }

    // Increment view count
    form.analytics.views += 1;
    form.analytics.lastViewed = new Date();
    await form.save();

    // Remove sensitive data
    const formData = form.toObject();
    delete formData.settings.password;
    delete formData.notifications;

    res.json({ form: formData });
  } catch (error) {
    console.error('Get form by share URL error:', error);
    res.status(500).json({ message: 'Failed to fetch form' });
  }
});

// Create new form
router.post('/', authenticateToken, requireVerified, [
  body('title').trim().isLength({ min: 1, max: 100 }).withMessage('Title is required and must be less than 100 characters'),
  body('description').optional().trim().isLength({ max: 500 }).withMessage('Description must be less than 500 characters'),
  body('type').optional().isIn(['form', 'quiz', 'survey']).withMessage('Invalid form type'),
  body('category').optional().isIn(['general', 'education', 'business', 'healthcare', 'government', 'other']).withMessage('Invalid category')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { title, description, type, category, fields, settings, quiz } = req.body;

    const form = new Form({
      title,
      description,
      type,
      category,
      creator: req.user._id,
      fields: fields || [],
      settings: settings || {},
      quiz: quiz || { isQuiz: false }
    });

    await form.save();

    // Update user stats
    req.user.stats.formsCreated += 1;
    await req.user.save();

    res.status(201).json({
      message: 'Form created successfully',
      form
    });
  } catch (error) {
    console.error('Create form error:', error);
    res.status(500).json({ message: 'Failed to create form' });
  }
});

// Update form
router.put('/:formId', authenticateToken, requireVerified, checkFormAccess, [
  body('title').optional().trim().isLength({ min: 1, max: 100 }).withMessage('Title must be less than 100 characters'),
  body('description').optional().trim().isLength({ max: 500 }).withMessage('Description must be less than 500 characters'),
  body('type').optional().isIn(['form', 'quiz', 'survey']).withMessage('Invalid form type'),
  body('category').optional().isIn(['general', 'education', 'business', 'healthcare', 'government', 'other']).withMessage('Invalid category')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { formId } = req.params;
    const updateData = req.body;

    // Remove fields that shouldn't be updated directly
    delete updateData.creator;
    delete updateData.shareUrl;
    delete updateData.analytics;

    const form = await Form.findByIdAndUpdate(
      formId,
      updateData,
      { new: true, runValidators: true }
    ).populate('creator', 'name email');

    res.json({
      message: 'Form updated successfully',
      form
    });
  } catch (error) {
    console.error('Update form error:', error);
    res.status(500).json({ message: 'Failed to update form' });
  }
});

// Delete form
router.delete('/:formId', authenticateToken, requireVerified, checkFormAccess, async (req, res) => {
  try {
    const { formId } = req.params;

    // Delete associated submissions
    await Submission.deleteMany({ form: formId });

    // Delete form
    await Form.findByIdAndDelete(formId);

    // Update user stats
    req.user.stats.formsCreated = Math.max(0, req.user.stats.formsCreated - 1);
    await req.user.save();

    res.json({ message: 'Form deleted successfully' });
  } catch (error) {
    console.error('Delete form error:', error);
    res.status(500).json({ message: 'Failed to delete form' });
  }
});

// Duplicate form
router.post('/:formId/duplicate', authenticateToken, requireVerified, checkFormAccess, async (req, res) => {
  try {
    const { formId } = req.params;
    const originalForm = await Form.findById(formId);

    if (!originalForm) {
      return res.status(404).json({ message: 'Form not found' });
    }

    const duplicatedForm = new Form({
      title: `${originalForm.title} (Copy)`,
      description: originalForm.description,
      type: originalForm.type,
      category: originalForm.category,
      creator: req.user._id,
      fields: originalForm.fields,
      settings: {
        ...originalForm.settings,
        password: undefined // Remove password from duplicated form
      },
      quiz: originalForm.quiz,
      tags: originalForm.tags,
      status: 'draft' // Always start as draft
    });

    await duplicatedForm.save();

    // Update user stats
    req.user.stats.formsCreated += 1;
    await req.user.save();

    res.status(201).json({
      message: 'Form duplicated successfully',
      form: duplicatedForm
    });
  } catch (error) {
    console.error('Duplicate form error:', error);
    res.status(500).json({ message: 'Failed to duplicate form' });
  }
});

// Publish form
router.post('/:formId/publish', authenticateToken, requireVerified, checkFormAccess, async (req, res) => {
  try {
    const { formId } = req.params;
    const form = await Form.findById(formId);

    if (!form) {
      return res.status(404).json({ message: 'Form not found' });
    }

    // Validate form before publishing
    if (!form.fields || form.fields.length === 0) {
      return res.status(400).json({ message: 'Form must have at least one field before publishing' });
    }

    form.status = 'published';
    await form.save();

    res.json({
      message: 'Form published successfully',
      form
    });
  } catch (error) {
    console.error('Publish form error:', error);
    res.status(500).json({ message: 'Failed to publish form' });
  }
});

// Archive form
router.post('/:formId/archive', authenticateToken, requireVerified, checkFormAccess, async (req, res) => {
  try {
    const { formId } = req.params;
    const form = await Form.findByIdAndUpdate(
      formId,
      { status: 'archived' },
      { new: true }
    );

    res.json({
      message: 'Form archived successfully',
      form
    });
  } catch (error) {
    console.error('Archive form error:', error);
    res.status(500).json({ message: 'Failed to archive form' });
  }
});

// Get form statistics
router.get('/:formId/stats', authenticateToken, checkFormAccess, async (req, res) => {
  try {
    const { formId } = req.params;
    const form = req.form;

    // Get submission statistics
    const submissionStats = await Submission.getFormStats(formId);

    // Get form statistics
    const formStats = form.getStats();

    // Get recent submissions
    const recentSubmissions = await Submission.find({ form: formId })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('submitter', 'name email');

    res.json({
      formStats,
      submissionStats,
      recentSubmissions
    });
  } catch (error) {
    console.error('Get form stats error:', error);
    res.status(500).json({ message: 'Failed to fetch form statistics' });
  }
});

// Get form analytics
router.get('/:formId/analytics', authenticateToken, checkFormAccess, async (req, res) => {
  try {
    const { formId } = req.params;
    const { period = '7d' } = req.query;

    let dateFilter = {};
    const now = new Date();

    switch (period) {
      case '24h':
        dateFilter = { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) };
        break;
      case '7d':
        dateFilter = { $gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) };
        break;
      case '30d':
        dateFilter = { $gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) };
        break;
      case '90d':
        dateFilter = { $gte: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000) };
        break;
    }

    // Get submissions over time
    const submissionsOverTime = await Submission.aggregate([
      { $match: { form: require('mongoose').Types.ObjectId(formId), createdAt: dateFilter } },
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

    // Get field response statistics
    const fieldStats = await Submission.aggregate([
      { $match: { form: require('mongoose').Types.ObjectId(formId) } },
      { $unwind: '$answers' },
      {
        $group: {
          _id: '$answers.fieldId',
          responses: { $sum: 1 },
          avgTimeSpent: { $avg: '$answers.timeSpent' }
        }
      }
    ]);

    res.json({
      submissionsOverTime,
      fieldStats
    });
  } catch (error) {
    console.error('Get form analytics error:', error);
    res.status(500).json({ message: 'Failed to fetch form analytics' });
  }
});

module.exports = router;