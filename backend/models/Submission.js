const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema({
  fieldId: {
    type: String,
    required: true
  },
  fieldType: {
    type: String,
    required: true
  },
  value: mongoose.Schema.Types.Mixed,
  isCorrect: Boolean, // For quiz questions
  points: Number, // For quiz questions
  timeSpent: Number, // Time spent on this question in seconds
  attempts: {
    type: Number,
    default: 1
  }
});

const submissionSchema = new mongoose.Schema({
  form: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Form',
    required: true
  },
  submitter: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false // Anonymous submissions allowed
  },
  answers: [answerSchema],
  metadata: {
    ipAddress: String,
    userAgent: String,
    referrer: String,
    language: String,
    timezone: String,
    deviceType: {
      type: String,
      enum: ['desktop', 'tablet', 'mobile'],
      default: 'desktop'
    },
    browser: String,
    os: String
  },
  quiz: {
    isQuiz: {
      type: Boolean,
      default: false
    },
    totalScore: {
      type: Number,
      default: 0
    },
    maxScore: {
      type: Number,
      default: 0
    },
    percentage: {
      type: Number,
      default: 0
    },
    passed: {
      type: Boolean,
      default: false
    },
    timeTaken: Number, // Total time taken in seconds
    startTime: Date,
    endTime: Date,
    attempts: {
      type: Number,
      default: 1
    }
  },
  status: {
    type: String,
    enum: ['completed', 'incomplete', 'abandoned'],
    default: 'completed'
  },
  isAnonymous: {
    type: Boolean,
    default: false
  },
  sessionId: String, // For tracking anonymous submissions
  fingerprint: String, // Browser fingerprint for duplicate detection
  notes: String, // For admin notes
  tags: [String] // For categorization
}, {
  timestamps: true
});

// Indexes for better query performance
submissionSchema.index({ form: 1, createdAt: -1 });
submissionSchema.index({ submitter: 1, createdAt: -1 });
submissionSchema.index({ 'quiz.isQuiz': 1 });
submissionSchema.index({ status: 1 });
submissionSchema.index({ sessionId: 1 });
submissionSchema.index({ fingerprint: 1 });

// Pre-save middleware to calculate quiz results
submissionSchema.pre('save', function(next) {
  if (this.quiz.isQuiz && this.answers.length > 0) {
    this.calculateQuizResults();
  }
  next();
});

// Method to calculate quiz results
submissionSchema.methods.calculateQuizResults = function() {
  let totalScore = 0;
  let maxScore = 0;
  let totalTimeSpent = 0;

  this.answers.forEach(answer => {
    if (answer.isCorrect) {
      totalScore += answer.points || 0;
    }
    maxScore += answer.points || 0;
    totalTimeSpent += answer.timeSpent || 0;
  });

  this.quiz.totalScore = totalScore;
  this.quiz.maxScore = maxScore;
  this.quiz.percentage = maxScore > 0 ? (totalScore / maxScore * 100) : 0;
  this.quiz.timeTaken = totalTimeSpent;

  // Determine if passed (assuming 60% is passing unless specified otherwise)
  this.quiz.passed = this.quiz.percentage >= 60;
};

// Method to get submission summary
submissionSchema.methods.getSummary = function() {
  return {
    id: this._id,
    formId: this.form,
    submitterId: this.submitter,
    isAnonymous: this.isAnonymous,
    status: this.status,
    createdAt: this.createdAt,
    quiz: this.quiz.isQuiz ? {
      totalScore: this.quiz.totalScore,
      maxScore: this.quiz.maxScore,
      percentage: this.quiz.percentage,
      passed: this.quiz.passed,
      timeTaken: this.quiz.timeTaken
    } : null,
    answersCount: this.answers.length
  };
};

// Method to get detailed answers
submissionSchema.methods.getDetailedAnswers = function() {
  return this.answers.map(answer => ({
    fieldId: answer.fieldId,
    fieldType: answer.fieldType,
    value: answer.value,
    isCorrect: answer.isCorrect,
    points: answer.points,
    timeSpent: answer.timeSpent,
    attempts: answer.attempts
  }));
};

// Static method to get form statistics
submissionSchema.statics.getFormStats = async function(formId) {
  const stats = await this.aggregate([
    { $match: { form: mongoose.Types.ObjectId(formId) } },
    {
      $group: {
        _id: null,
        totalSubmissions: { $sum: 1 },
        completedSubmissions: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
        },
        avgTimeTaken: { $avg: '$quiz.timeTaken' },
        avgScore: { $avg: '$quiz.percentage' },
        passedCount: {
          $sum: { $cond: [{ $eq: ['$quiz.passed', true] }, 1, 0] }
        }
      }
    }
  ]);

  return stats[0] || {
    totalSubmissions: 0,
    completedSubmissions: 0,
    avgTimeTaken: 0,
    avgScore: 0,
    passedCount: 0
  };
};

// Static method to get user statistics
submissionSchema.statics.getUserStats = async function(userId) {
  const stats = await this.aggregate([
    { $match: { submitter: mongoose.Types.ObjectId(userId) } },
    {
      $group: {
        _id: null,
        totalSubmissions: { $sum: 1 },
        completedSubmissions: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
        },
        avgScore: { $avg: '$quiz.percentage' },
        passedCount: {
          $sum: { $cond: [{ $eq: ['$quiz.passed', true] }, 1, 0] }
        }
      }
    }
  ]);

  return stats[0] || {
    totalSubmissions: 0,
    completedSubmissions: 0,
    avgScore: 0,
    passedCount: 0
  };
};

module.exports = mongoose.model('Submission', submissionSchema);