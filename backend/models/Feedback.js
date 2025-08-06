const mongoose = require('mongoose');

const feedbackSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  form: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Form',
    required: true
  },
  rating: {
    type: Number,
    min: 1,
    max: 5,
    required: true
  },
  title: {
    type: String,
    trim: true,
    maxlength: [100, 'Title cannot exceed 100 characters']
  },
  message: {
    type: String,
    trim: true,
    maxlength: [1000, 'Message cannot exceed 1000 characters'],
    required: true
  },
  category: {
    type: String,
    enum: ['general', 'bug', 'feature', 'usability', 'performance', 'other'],
    default: 'general'
  },
  status: {
    type: String,
    enum: ['pending', 'reviewed', 'resolved', 'closed'],
    default: 'pending'
  },
  adminReply: {
    message: {
      type: String,
      trim: true,
      maxlength: [1000, 'Reply cannot exceed 1000 characters']
    },
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    repliedAt: Date
  },
  tags: [String],
  isAnonymous: {
    type: Boolean,
    default: false
  },
  helpful: {
    count: {
      type: Number,
      default: 0
    },
    users: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }]
  },
  metadata: {
    userAgent: String,
    ipAddress: String,
    submissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Submission'
    }
  }
}, {
  timestamps: true
});

// Indexes for better query performance
feedbackSchema.index({ user: 1, createdAt: -1 });
feedbackSchema.index({ form: 1, createdAt: -1 });
feedbackSchema.index({ status: 1 });
feedbackSchema.index({ rating: 1 });
feedbackSchema.index({ category: 1 });
feedbackSchema.index({ 'adminReply.admin': 1 });

// Method to get feedback summary
feedbackSchema.methods.getSummary = function() {
  return {
    id: this._id,
    userId: this.user,
    formId: this.form,
    rating: this.rating,
    title: this.title,
    message: this.message,
    category: this.category,
    status: this.status,
    isAnonymous: this.isAnonymous,
    helpfulCount: this.helpful.count,
    createdAt: this.createdAt,
    hasAdminReply: !!this.adminReply.message
  };
};

// Method to mark as helpful
feedbackSchema.methods.markHelpful = function(userId) {
  if (!this.helpful.users.includes(userId)) {
    this.helpful.users.push(userId);
    this.helpful.count += 1;
    return this.save();
  }
  return Promise.resolve(this);
};

// Method to unmark as helpful
feedbackSchema.methods.unmarkHelpful = function(userId) {
  const index = this.helpful.users.indexOf(userId);
  if (index > -1) {
    this.helpful.users.splice(index, 1);
    this.helpful.count = Math.max(0, this.helpful.count - 1);
    return this.save();
  }
  return Promise.resolve(this);
};

// Static method to get form feedback statistics
feedbackSchema.statics.getFormFeedbackStats = async function(formId) {
  const stats = await this.aggregate([
    { $match: { form: mongoose.Types.ObjectId(formId) } },
    {
      $group: {
        _id: null,
        totalFeedback: { $sum: 1 },
        avgRating: { $avg: '$rating' },
        ratingDistribution: {
          $push: '$rating'
        },
        pendingCount: {
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
        },
        resolvedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] }
        }
      }
    }
  ]);

  if (stats.length === 0) {
    return {
      totalFeedback: 0,
      avgRating: 0,
      ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      pendingCount: 0,
      resolvedCount: 0
    };
  }

  const stat = stats[0];
  const ratingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  
  stat.ratingDistribution.forEach(rating => {
    ratingDistribution[rating] = (ratingDistribution[rating] || 0) + 1;
  });

  return {
    totalFeedback: stat.totalFeedback,
    avgRating: Math.round(stat.avgRating * 10) / 10,
    ratingDistribution,
    pendingCount: stat.pendingCount,
    resolvedCount: stat.resolvedCount
  };
};

// Static method to get user feedback statistics
feedbackSchema.statics.getUserFeedbackStats = async function(userId) {
  const stats = await this.aggregate([
    { $match: { user: mongoose.Types.ObjectId(userId) } },
    {
      $group: {
        _id: null,
        totalFeedback: { $sum: 1 },
        avgRating: { $avg: '$rating' },
        pendingCount: {
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
        },
        resolvedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] }
        }
      }
    }
  ]);

  return stats[0] || {
    totalFeedback: 0,
    avgRating: 0,
    pendingCount: 0,
    resolvedCount: 0
  };
};

module.exports = mongoose.model('Feedback', feedbackSchema);