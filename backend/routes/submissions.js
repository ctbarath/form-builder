const express = require('express');
const { body, validationResult } = require('express-validator');
const Form = require('../models/Form');
const Submission = require('../models/Submission');
const { authenticateToken, checkFormAccess, checkSubmissionAccess, submissionRateLimit, optionalAuth } = require('../middleware/auth');
const { sendEmail } = require('../utils/email');
const ExcelJS = require('exceljs');
const { PDFDocument, rgb } = require('pdf-lib');

const router = express.Router();

// Submit form response
router.post('/:formId', submissionRateLimit, optionalAuth, [
  body('answers').isArray().withMessage('Answers must be an array'),
  body('answers.*.fieldId').notEmpty().withMessage('Field ID is required'),
  body('answers.*.value').notEmpty().withMessage('Answer value is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { formId } = req.params;
    const { answers, metadata, sessionId, fingerprint } = req.body;

    // Get form
    const form = await Form.findById(formId);
    if (!form) {
      return res.status(404).json({ message: 'Form not found' });
    }

    // Check if form is accessible
    if (!form.isAccessible()) {
      return res.status(404).json({ message: 'Form is not available' });
    }

    // Check if multiple submissions are allowed
    if (!form.settings.allowMultipleSubmissions) {
      const existingSubmission = await Submission.findOne({
        form: formId,
        $or: [
          { submitter: req.user?._id },
          { sessionId },
          { fingerprint }
        ]
      });

      if (existingSubmission) {
        return res.status(400).json({ message: 'You have already submitted this form' });
      }
    }

    // Validate answers against form fields
    const validatedAnswers = [];
    let totalScore = 0;
    let maxScore = 0;
    let totalTimeSpent = 0;

    for (const answer of answers) {
      const field = form.fields.find(f => f.id === answer.fieldId);
      if (!field) {
        return res.status(400).json({ message: `Invalid field ID: ${answer.fieldId}` });
      }

      // Validate required fields
      if (field.required && (!answer.value || answer.value.length === 0)) {
        return res.status(400).json({ message: `Field "${field.label}" is required` });
      }

      // Validate field-specific rules
      if (answer.value) {
        if (field.validation) {
          if (field.validation.minLength && answer.value.length < field.validation.minLength) {
            return res.status(400).json({ 
              message: `Field "${field.label}" must be at least ${field.validation.minLength} characters` 
            });
          }
          if (field.validation.maxLength && answer.value.length > field.validation.maxLength) {
            return res.status(400).json({ 
              message: `Field "${field.label}" must be no more than ${field.validation.maxLength} characters` 
            });
          }
          if (field.validation.pattern) {
            const regex = new RegExp(field.validation.pattern);
            if (!regex.test(answer.value)) {
              return res.status(400).json({ 
                message: field.validation.customMessage || `Field "${field.label}" format is invalid` 
              });
            }
          }
        }

        // Check if answer is correct (for quiz questions)
        let isCorrect = false;
        let points = 0;

        if (form.quiz.isQuiz && field.options && field.options.length > 0) {
          const correctOptions = field.options.filter(opt => opt.isCorrect);
          const selectedValues = Array.isArray(answer.value) ? answer.value : [answer.value];
          
          if (field.type === 'checkbox') {
            // For checkboxes, all correct options must be selected and no incorrect ones
            const correctValues = correctOptions.map(opt => opt.value);
            isCorrect = correctValues.length === selectedValues.length && 
                       correctValues.every(val => selectedValues.includes(val));
          } else {
            // For radio/dropdown, exact match
            isCorrect = correctOptions.some(opt => opt.value === answer.value);
          }

          points = isCorrect ? (correctOptions[0]?.points || 1) : 0;
          totalScore += points;
          maxScore += correctOptions[0]?.points || 1;
        }

        validatedAnswers.push({
          fieldId: answer.fieldId,
          fieldType: field.type,
          value: answer.value,
          isCorrect,
          points,
          timeSpent: answer.timeSpent || 0
        });

        totalTimeSpent += answer.timeSpent || 0;
      }
    }

    // Create submission
    const submission = new Submission({
      form: formId,
      submitter: req.user?._id,
      answers: validatedAnswers,
      metadata: {
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        referrer: req.get('Referrer'),
        language: req.get('Accept-Language'),
        timezone: req.body.timezone,
        deviceType: req.body.deviceType || 'desktop',
        browser: req.body.browser,
        os: req.body.os,
        ...metadata
      },
      quiz: {
        isQuiz: form.quiz.isQuiz,
        totalScore,
        maxScore,
        percentage: maxScore > 0 ? (totalScore / maxScore * 100) : 0,
        passed: form.quiz.isQuiz ? (totalScore / maxScore * 100) >= (form.quiz.passingScore || 60) : false,
        timeTaken: totalTimeSpent,
        startTime: req.body.startTime ? new Date(req.body.startTime) : undefined,
        endTime: new Date()
      },
      isAnonymous: !req.user,
      sessionId,
      fingerprint
    });

    await submission.save();

    // Update form analytics
    form.analytics.submissions += 1;
    form.analytics.lastSubmitted = new Date();
    if (form.quiz.isQuiz) {
      const existingAvg = form.analytics.avgScore || 0;
      const existingCount = form.analytics.submissions - 1;
      form.analytics.avgScore = ((existingAvg * existingCount) + submission.quiz.percentage) / form.analytics.submissions;
    }
    await form.save();

    // Update user stats if authenticated
    if (req.user) {
      req.user.stats.totalSubmissions += 1;
      req.user.stats.lastActivity = new Date();
      await req.user.save();
    }

    // Send notification email if configured
    if (form.notifications.emailOnSubmission && form.notifications.emailRecipients) {
      try {
        const viewUrl = `${process.env.FRONTEND_URL}/admin/submissions/${submission._id}`;
        await sendEmail({
          to: form.notifications.emailRecipients,
          template: 'formSubmission',
          data: {
            formTitle: form.title,
            submitterName: req.user?.name || 'Anonymous',
            submissionDate: submission.createdAt.toLocaleDateString(),
            timeTaken: submission.quiz.timeTaken ? `${Math.round(submission.quiz.timeTaken / 60)} minutes` : 'N/A',
            score: form.quiz.isQuiz ? `${submission.quiz.percentage.toFixed(1)}%` : null,
            viewUrl
          }
        });
      } catch (error) {
        console.error('Failed to send submission notification email:', error);
      }
    }

    res.status(201).json({
      message: 'Form submitted successfully',
      submission: submission.getSummary(),
      quiz: form.quiz.isQuiz ? {
        totalScore: submission.quiz.totalScore,
        maxScore: submission.quiz.maxScore,
        percentage: submission.quiz.percentage,
        passed: submission.quiz.passed
      } : null
    });
  } catch (error) {
    console.error('Submit form error:', error);
    res.status(500).json({ message: 'Failed to submit form' });
  }
});

// Get submissions for a form
router.get('/form/:formId', authenticateToken, checkFormAccess, async (req, res) => {
  try {
    const { formId } = req.params;
    const { page = 1, limit = 20, status, search, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
    const skip = (page - 1) * limit;

    let query = { form: formId };
    if (status) query.status = status;
    if (search) {
      query.$or = [
        { 'submitter.name': { $regex: search, $options: 'i' } },
        { 'submitter.email': { $regex: search, $options: 'i' } }
      ];
    }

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

// Get submission by ID
router.get('/:submissionId', authenticateToken, checkSubmissionAccess, async (req, res) => {
  try {
    const submission = req.submission;
    res.json({ submission });
  } catch (error) {
    console.error('Get submission error:', error);
    res.status(500).json({ message: 'Failed to fetch submission' });
  }
});

// Get user's own submissions
router.get('/user/me', authenticateToken, async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;

    const submissions = await Submission.find({ submitter: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('form', 'title type');

    const total = await Submission.countDocuments({ submitter: req.user._id });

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

// Export submissions to CSV
router.get('/form/:formId/export/csv', authenticateToken, checkFormAccess, async (req, res) => {
  try {
    const { formId } = req.params;
    const { includeAnswers = true } = req.query;

    const form = await Form.findById(formId);
    const submissions = await Submission.find({ form: formId })
      .populate('submitter', 'name email')
      .sort({ createdAt: -1 });

    let csvContent = '';

    // Headers
    const headers = ['Submission ID', 'Submitter', 'Email', 'Status', 'Submitted At'];
    if (form.quiz.isQuiz) {
      headers.push('Score', 'Percentage', 'Passed', 'Time Taken (seconds)');
    }
    if (includeAnswers === 'true') {
      form.fields.forEach(field => {
        headers.push(field.label);
      });
    }
    csvContent += headers.join(',') + '\n';

    // Data rows
    submissions.forEach(submission => {
      const row = [
        submission._id,
        submission.submitter?.name || 'Anonymous',
        submission.submitter?.email || '',
        submission.status,
        submission.createdAt.toISOString()
      ];

      if (form.quiz.isQuiz) {
        row.push(
          submission.quiz.totalScore,
          submission.quiz.percentage.toFixed(2),
          submission.quiz.passed ? 'Yes' : 'No',
          submission.quiz.timeTaken || 0
        );
      }

      if (includeAnswers === 'true') {
        form.fields.forEach(field => {
          const answer = submission.answers.find(a => a.fieldId === field.id);
          let value = answer?.value || '';
          if (Array.isArray(value)) {
            value = value.join('; ');
          }
          // Escape commas and quotes
          value = value.toString().replace(/"/g, '""');
          row.push(`"${value}"`);
        });
      }

      csvContent += row.join(',') + '\n';
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="submissions-${formId}-${Date.now()}.csv"`);
    res.send(csvContent);
  } catch (error) {
    console.error('Export CSV error:', error);
    res.status(500).json({ message: 'Failed to export submissions' });
  }
});

// Export submissions to Excel
router.get('/form/:formId/export/excel', authenticateToken, checkFormAccess, async (req, res) => {
  try {
    const { formId } = req.params;
    const { includeAnswers = true } = req.query;

    const form = await Form.findById(formId);
    const submissions = await Submission.find({ form: formId })
      .populate('submitter', 'name email')
      .sort({ createdAt: -1 });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Submissions');

    // Headers
    const headers = ['Submission ID', 'Submitter', 'Email', 'Status', 'Submitted At'];
    if (form.quiz.isQuiz) {
      headers.push('Score', 'Percentage', 'Passed', 'Time Taken (seconds)');
    }
    if (includeAnswers === 'true') {
      form.fields.forEach(field => {
        headers.push(field.label);
      });
    }

    worksheet.addRow(headers);

    // Style headers
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0E0E0' }
    };

    // Data rows
    submissions.forEach(submission => {
      const row = [
        submission._id.toString(),
        submission.submitter?.name || 'Anonymous',
        submission.submitter?.email || '',
        submission.status,
        submission.createdAt.toISOString()
      ];

      if (form.quiz.isQuiz) {
        row.push(
          submission.quiz.totalScore,
          submission.quiz.percentage.toFixed(2),
          submission.quiz.passed ? 'Yes' : 'No',
          submission.quiz.timeTaken || 0
        );
      }

      if (includeAnswers === 'true') {
        form.fields.forEach(field => {
          const answer = submission.answers.find(a => a.fieldId === field.id);
          let value = answer?.value || '';
          if (Array.isArray(value)) {
            value = value.join('; ');
          }
          row.push(value);
        });
      }

      worksheet.addRow(row);
    });

    // Auto-fit columns
    worksheet.columns.forEach(column => {
      column.width = Math.max(
        column.header.length,
        ...column.values.slice(1).map(v => v ? v.toString().length : 0)
      ) + 2;
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="submissions-${formId}-${Date.now()}.xlsx"`);
    
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Export Excel error:', error);
    res.status(500).json({ message: 'Failed to export submissions' });
  }
});

// Delete submission
router.delete('/:submissionId', authenticateToken, checkSubmissionAccess, async (req, res) => {
  try {
    const { submissionId } = req.params;
    await Submission.findByIdAndDelete(submissionId);

    res.json({ message: 'Submission deleted successfully' });
  } catch (error) {
    console.error('Delete submission error:', error);
    res.status(500).json({ message: 'Failed to delete submission' });
  }
});

module.exports = router;