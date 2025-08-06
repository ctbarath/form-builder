const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Middleware to verify JWT token
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return res.status(401).json({ message: 'Access token required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select('-password');

    if (!user) {
      return res.status(401).json({ message: 'Invalid token' });
    }

    if (!user.isActive) {
      return res.status(401).json({ message: 'Account is deactivated' });
    }

    if (user.isBanned) {
      return res.status(401).json({ message: 'Account is banned' });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: 'Invalid token' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Token expired' });
    }
    console.error('Auth middleware error:', error);
    res.status(500).json({ message: 'Authentication error' });
  }
};

// Middleware to check if user is admin
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }

  next();
};

// Middleware to check if user is verified
const requireVerified = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  if (!req.user.isEmailVerified) {
    return res.status(403).json({ message: 'Email verification required' });
  }

  next();
};

// Middleware to check form ownership or admin access
const checkFormAccess = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const Form = require('../models/Form');
    
    const form = await Form.findById(formId);
    if (!form) {
      return res.status(404).json({ message: 'Form not found' });
    }

    // Admin can access any form
    if (req.user.role === 'admin') {
      req.form = form;
      return next();
    }

    // Check if user owns the form
    if (form.creator.toString() === req.user._id.toString()) {
      req.form = form;
      return next();
    }

    res.status(403).json({ message: 'Access denied' });
  } catch (error) {
    console.error('Form access check error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Middleware to check submission access
const checkSubmissionAccess = async (req, res, next) => {
  try {
    const { submissionId } = req.params;
    const Submission = require('../models/Submission');
    
    const submission = await Submission.findById(submissionId)
      .populate('form', 'creator title')
      .populate('submitter', 'name email');

    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    // Admin can access any submission
    if (req.user.role === 'admin') {
      req.submission = submission;
      return next();
    }

    // Check if user owns the form
    if (submission.form.creator.toString() === req.user._id.toString()) {
      req.submission = submission;
      return next();
    }

    // Check if user is the submitter (for their own submissions)
    if (submission.submitter && submission.submitter._id.toString() === req.user._id.toString()) {
      req.submission = submission;
      return next();
    }

    res.status(403).json({ message: 'Access denied' });
  } catch (error) {
    console.error('Submission access check error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Optional authentication middleware (doesn't fail if no token)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.userId).select('-password');
      
      if (user && user.isActive && !user.isBanned) {
        req.user = user;
      }
    }

    next();
  } catch (error) {
    // Continue without authentication if token is invalid
    next();
  }
};

// Rate limiting for form submissions
const submissionRateLimit = require('express-rate-limit')({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // limit each IP to 10 submissions per windowMs
  message: 'Too many form submissions, please try again later.',
  keyGenerator: (req) => {
    // Use user ID if authenticated, otherwise use IP
    return req.user ? req.user._id.toString() : req.ip;
  }
});

module.exports = {
  authenticateToken,
  requireAdmin,
  requireVerified,
  checkFormAccess,
  checkSubmissionAccess,
  optionalAuth,
  submissionRateLimit
};