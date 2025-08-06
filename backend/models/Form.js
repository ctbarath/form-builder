const mongoose = require('mongoose');

const fieldSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: [
      'text', 'number', 'email', 'phone', 'password', 'textarea',
      'dropdown', 'radio', 'checkbox', 'date', 'time', 'datetime',
      'file', 'signature', 'calculated', 'conditional'
    ],
    required: true
  },
  label: {
    type: String,
    required: true,
    trim: true
  },
  placeholder: {
    type: String,
    trim: true
  },
  required: {
    type: Boolean,
    default: false
  },
  defaultValue: mongoose.Schema.Types.Mixed,
  options: [{
    label: String,
    value: mongoose.Schema.Types.Mixed,
    isCorrect: Boolean, // For quiz questions
    points: Number // For quiz questions
  }],
  validation: {
    min: Number,
    max: Number,
    minLength: Number,
    maxLength: Number,
    pattern: String, // Regex pattern
    customMessage: String
  },
  conditional: {
    fieldId: String,
    operator: {
      type: String,
      enum: ['equals', 'not_equals', 'contains', 'greater_than', 'less_than']
    },
    value: mongoose.Schema.Types.Mixed,
    action: {
      type: String,
      enum: ['show', 'hide', 'require', 'disable']
    }
  },
  settings: {
    multiline: Boolean,
    rows: Number,
    columns: Number,
    allowMultiple: Boolean,
    fileTypes: [String],
    maxFileSize: Number,
    signatureWidth: Number,
    signatureHeight: Number,
    calculation: String, // Formula for calculated fields
    randomize: Boolean, // For quiz questions
    timeLimit: Number // Time limit for individual questions
  },
  order: {
    type: Number,
    required: true
  }
});

const formSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Form title is required'],
    trim: true,
    maxlength: [100, 'Title cannot exceed 100 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  creator: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  type: {
    type: String,
    enum: ['form', 'quiz', 'survey'],
    default: 'form'
  },
  fields: [fieldSchema],
  settings: {
    theme: {
      primaryColor: {
        type: String,
        default: '#3B82F6'
      },
      secondaryColor: {
        type: String,
        default: '#6B7280'
      },
      backgroundColor: {
        type: String,
        default: '#FFFFFF'
      },
      fontFamily: {
        type: String,
        default: 'Inter'
      },
      fontSize: {
        type: String,
        default: 'medium'
      }
    },
    layout: {
      type: String,
      enum: ['single', 'multi-step', 'accordion'],
      default: 'single'
    },
    showProgressBar: {
      type: Boolean,
      default: true
    },
    allowMultipleSubmissions: {
      type: Boolean,
      default: false
    },
    requireAuthentication: {
      type: Boolean,
      default: false
    },
    password: String, // For password-protected forms
    expiryDate: Date,
    maxSubmissions: Number,
    autoClose: {
      type: Boolean,
      default: false
    },
    closeDate: Date
  },
  quiz: {
    isQuiz: {
      type: Boolean,
      default: false
    },
    timeLimit: Number, // Total time limit in minutes
    passingScore: Number, // Percentage required to pass
    showResults: {
      type: Boolean,
      default: true
    },
    showCorrectAnswers: {
      type: Boolean,
      default: false
    },
    randomizeQuestions: {
      type: Boolean,
      default: false
    },
    randomizeOptions: {
      type: Boolean,
      default: false
    },
    allowReview: {
      type: Boolean,
      default: true
    },
    disclaimer: String,
    instructions: String,
    totalPoints: {
      type: Number,
      default: 0
    }
  },
  status: {
    type: String,
    enum: ['draft', 'published', 'archived'],
    default: 'draft'
  },
  isPublic: {
    type: Boolean,
    default: false
  },
  shareUrl: {
    type: String,
    unique: true,
    sparse: true
  },
  customDomain: String,
  tags: [String],
  category: {
    type: String,
    enum: ['general', 'education', 'business', 'healthcare', 'government', 'other'],
    default: 'general'
  },
  analytics: {
    views: {
      type: Number,
      default: 0
    },
    submissions: {
      type: Number,
      default: 0
    },
    avgCompletionTime: Number,
    avgScore: Number, // For quizzes
    lastViewed: Date,
    lastSubmitted: Date
  },
  notifications: {
    emailOnSubmission: {
      type: Boolean,
      default: false
    },
    emailRecipients: [String],
    webhookUrl: String
  }
}, {
  timestamps: true
});

// Indexes for better query performance
formSchema.index({ creator: 1, createdAt: -1 });
formSchema.index({ status: 1 });
formSchema.index({ type: 1 });
formSchema.index({ shareUrl: 1 });
formSchema.index({ tags: 1 });
formSchema.index({ category: 1 });

// Pre-save middleware to generate share URL
formSchema.pre('save', function(next) {
  if (this.isNew && !this.shareUrl) {
    this.shareUrl = this._id.toString();
  }
  next();
});

// Method to calculate total points for quiz
formSchema.methods.calculateTotalPoints = function() {
  if (!this.quiz.isQuiz) return 0;
  
  return this.fields.reduce((total, field) => {
    if (field.options && field.options.length > 0) {
      return total + field.options.reduce((fieldTotal, option) => {
        return fieldTotal + (option.points || 0);
      }, 0);
    }
    return total;
  }, 0);
};

// Method to get form statistics
formSchema.methods.getStats = function() {
  const completionRate = this.analytics.views > 0 
    ? (this.analytics.submissions / this.analytics.views * 100).toFixed(2)
    : 0;
    
  return {
    views: this.analytics.views,
    submissions: this.analytics.submissions,
    completionRate: parseFloat(completionRate),
    avgCompletionTime: this.analytics.avgCompletionTime,
    avgScore: this.analytics.avgScore,
    totalPoints: this.quiz.isQuiz ? this.calculateTotalPoints() : null
  };
};

// Method to check if form is accessible
formSchema.methods.isAccessible = function() {
  if (this.status !== 'published') return false;
  if (this.settings.expiryDate && new Date() > this.settings.expiryDate) return false;
  if (this.settings.closeDate && new Date() > this.settings.closeDate) return false;
  if (this.settings.maxSubmissions && this.analytics.submissions >= this.settings.maxSubmissions) return false;
  return true;
};

module.exports = mongoose.model('Form', formSchema);