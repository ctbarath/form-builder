const express = require('express');
const { body, validationResult } = require('express-validator');
const Feedback = require('../models/Feedback');
const Form = require('../models/Form');
const { authenticateToken, requireVerified } = require('../middleware/auth');
const { sendEmail } = require('../utils/email');

const router = express.Router();

// Get feedback for a form
router.get('/form/:formId', authenticateToken, async (req, res) => {
  try {
    const { formId } = req.params;
    const { page = 1, limit = 10, rating, status, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
    const skip = (page - 1) * limit;

    // Check if user owns the form or is admin
    const form = await Form.findById(formId);
    if (!form) {
      return res.status(404).json({ message: 'Form not found' });
    }

    const canView = 
      req.user.role === 'admin' || 
      form.creator.toString() === req.user._id.toString();

    if (!canView) {
      return res.status(403).json({ message: 'Access denied' });
    }

    let query = { form: formId };
    
    if (rating) query.rating = parseInt(rating);
    if (status) query.status = status;

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const feedback = await Feedback.find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit))
      .populate('user', 'name')
      .populate('adminReply.admin', 'name');

    const total = await Feedback.countDocuments(query);

    // Get feedback statistics
    const stats = await Feedback.getFormFeedbackStats(formId);

    res.json({
      feedback,
      stats,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        hasNext: skip + feedback.length < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get feedback error:', error);
    res.status(500).json({ message: 'Failed to fetch feedback' });
  }
});

// Get user's feedback
router.get('/user/me', authenticateToken, async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;

    const feedback = await Feedback.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('form', 'title')
      .populate('adminReply.admin', 'name');

    const total = await Feedback.countDocuments({ user: req.user._id });

    res.json({
      feedback,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        hasNext: skip + feedback.length < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get user feedback error:', error);
    res.status(500).json({ message: 'Failed to fetch feedback' });
  }
});

// Submit feedback
router.post('/', authenticateToken, requireVerified, [
  body('formId').isMongoId().withMessage('Valid form ID is required'),
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('message').trim().isLength({ min: 1, max: 1000 }).withMessage('Message is required and must be less than 1000 characters'),
  body('title').optional().trim().isLength({ max: 100 }).withMessage('Title must be less than 100 characters'),
  body('category').optional().isIn(['general', 'bug', 'feature', 'usability', 'performance', 'other']).withMessage('Invalid category'),
  body('isAnonymous').optional().isBoolean().withMessage('Invalid anonymous setting')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { formId, rating, message, title, category, isAnonymous } = req.body;

    // Check if form exists and is published
    const form = await Form.findById(formId);
    if (!form) {
      return res.status(404).json({ message: 'Form not found' });
    }

    if (form.status !== 'published') {
      return res.status(400).json({ message: 'Cannot submit feedback for unpublished forms' });
    }

    // Check if user has already submitted feedback for this form
    const existingFeedback = await Feedback.findOne({
      user: req.user._id,
      form: formId
    });

    if (existingFeedback) {
      return res.status(400).json({ message: 'You have already submitted feedback for this form' });
    }

    const feedback = new Feedback({
      user: req.user._id,
      form: formId,
      rating,
      message,
      title,
      category: category || 'general',
      isAnonymous: isAnonymous || false,
      metadata: {
        userAgent: req.get('User-Agent'),
        ipAddress: req.ip
      }
    });

    await feedback.save();

    res.status(201).json({
      message: 'Feedback submitted successfully',
      feedback: feedback.getSummary()
    });
  } catch (error) {
    console.error('Submit feedback error:', error);
    res.status(500).json({ message: 'Failed to submit feedback' });
  }
});

// Update feedback
router.put('/:feedbackId', authenticateToken, requireVerified, [
  body('rating').optional().isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('message').optional().trim().isLength({ min: 1, max: 1000 }).withMessage('Message must be less than 1000 characters'),
  body('title').optional().trim().isLength({ max: 100 }).withMessage('Title must be less than 100 characters'),
  body('category').optional().isIn(['general', 'bug', 'feature', 'usability', 'performance', 'other']).withMessage('Invalid category')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { feedbackId } = req.params;
    const updateData = req.body;

    const feedback = await Feedback.findById(feedbackId);
    if (!feedback) {
      return res.status(404).json({ message: 'Feedback not found' });
    }

    // Check if user owns the feedback or is admin
    if (feedback.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Only allow updates if feedback is pending
    if (feedback.status !== 'pending') {
      return res.status(400).json({ message: 'Cannot update feedback that has been reviewed' });
    }

    const updatedFeedback = await Feedback.findByIdAndUpdate(
      feedbackId,
      updateData,
      { new: true, runValidators: true }
    ).populate('user', 'name');

    res.json({
      message: 'Feedback updated successfully',
      feedback: updatedFeedback
    });
  } catch (error) {
    console.error('Update feedback error:', error);
    res.status(500).json({ message: 'Failed to update feedback' });
  }
});

// Delete feedback
router.delete('/:feedbackId', authenticateToken, async (req, res) => {
  try {
    const { feedbackId } = req.params;

    const feedback = await Feedback.findById(feedbackId);
    if (!feedback) {
      return res.status(404).json({ message: 'Feedback not found' });
    }

    // Check if user owns the feedback or is admin
    if (feedback.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied' });
    }

    await Feedback.findByIdAndDelete(feedbackId);

    res.json({ message: 'Feedback deleted successfully' });
  } catch (error) {
    console.error('Delete feedback error:', error);
    res.status(500).json({ message: 'Failed to delete feedback' });
  }
});

// Mark feedback as helpful
router.post('/:feedbackId/helpful', authenticateToken, async (req, res) => {
  try {
    const { feedbackId } = req.params;

    const feedback = await Feedback.findById(feedbackId);
    if (!feedback) {
      return res.status(404).json({ message: 'Feedback not found' });
    }

    await feedback.markHelpful(req.user._id);

    res.json({
      message: 'Feedback marked as helpful',
      helpfulCount: feedback.helpful.count
    });
  } catch (error) {
    console.error('Mark helpful error:', error);
    res.status(500).json({ message: 'Failed to mark feedback as helpful' });
  }
});

// Unmark feedback as helpful
router.delete('/:feedbackId/helpful', authenticateToken, async (req, res) => {
  try {
    const { feedbackId } = req.params;

    const feedback = await Feedback.findById(feedbackId);
    if (!feedback) {
      return res.status(404).json({ message: 'Feedback not found' });
    }

    await feedback.unmarkHelpful(req.user._id);

    res.json({
      message: 'Feedback unmarked as helpful',
      helpfulCount: feedback.helpful.count
    });
  } catch (error) {
    console.error('Unmark helpful error:', error);
    res.status(500).json({ message: 'Failed to unmark feedback as helpful' });
  }
});

// Admin: Get all feedback
router.get('/admin/all', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }

    const { page = 1, limit = 20, status, rating, category, search, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
    const skip = (page - 1) * limit;

    let query = {};
    
    if (status) query.status = status;
    if (rating) query.rating = parseInt(rating);
    if (category) query.category = category;
    if (search) {
      query.$or = [
        { message: { $regex: search, $options: 'i' } },
        { title: { $regex: search, $options: 'i' } },
        { 'user.name': { $regex: search, $options: 'i' } },
        { 'form.title': { $regex: search, $options: 'i' } }
      ];
    }

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const feedback = await Feedback.find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit))
      .populate('user', 'name email')
      .populate('form', 'title')
      .populate('adminReply.admin', 'name');

    const total = await Feedback.countDocuments(query);

    res.json({
      feedback,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        hasNext: skip + feedback.length < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get all feedback error:', error);
    res.status(500).json({ message: 'Failed to fetch feedback' });
  }
});

// Admin: Reply to feedback
router.post('/:feedbackId/reply', authenticateToken, [
  body('message').trim().isLength({ min: 1, max: 1000 }).withMessage('Reply message is required and must be less than 1000 characters')
], async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { feedbackId } = req.params;
    const { message } = req.body;

    const feedback = await Feedback.findById(feedbackId)
      .populate('user', 'name email')
      .populate('form', 'title');

    if (!feedback) {
      return res.status(404).json({ message: 'Feedback not found' });
    }

    feedback.adminReply = {
      message,
      admin: req.user._id,
      repliedAt: new Date()
    };
    feedback.status = 'resolved';

    await feedback.save();

    // Send email notification to user
    if (feedback.user.isEmailVerified) {
      try {
        const viewUrl = `${process.env.FRONTEND_URL}/feedback/${feedbackId}`;
        await sendEmail({
          to: feedback.user.email,
          template: 'adminReply',
          data: {
            userName: feedback.user.name,
            formTitle: feedback.form.title,
            replyMessage: message,
            viewUrl
          }
        });
      } catch (error) {
        console.error('Failed to send admin reply notification email:', error);
      }
    }

    res.json({
      message: 'Reply sent successfully',
      feedback: feedback.getSummary()
    });
  } catch (error) {
    console.error('Reply to feedback error:', error);
    res.status(500).json({ message: 'Failed to send reply' });
  }
});

// Admin: Update feedback status
router.put('/:feedbackId/status', authenticateToken, [
  body('status').isIn(['pending', 'reviewed', 'resolved', 'closed']).withMessage('Invalid status')
], async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { feedbackId } = req.params;
    const { status } = req.body;

    const feedback = await Feedback.findByIdAndUpdate(
      feedbackId,
      { status },
      { new: true, runValidators: true }
    ).populate('user', 'name');

    if (!feedback) {
      return res.status(404).json({ message: 'Feedback not found' });
    }

    res.json({
      message: 'Feedback status updated successfully',
      feedback: feedback.getSummary()
    });
  } catch (error) {
    console.error('Update feedback status error:', error);
    res.status(500).json({ message: 'Failed to update feedback status' });
  }
});

module.exports = router;