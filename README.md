# Form & Quiz Builder

A full-featured, production-grade No-Code Drag-and-Drop Form & Quiz Builder built with the MERN stack. Create beautiful forms and quizzes with an intuitive drag-and-drop interface, advanced analytics, and comprehensive user management.

## 🚀 Features

### 👥 User & Admin Roles
- **User Features:**
  - Register/Login with email verification
  - Create forms/quizzes using drag-and-drop builder
  - Customize fields, validation, and logic
  - Preview and share forms
  - View submissions/results of own forms
  - Submit feedback with optional rating

- **Admin Features:**
  - Full access to platform-wide data
  - Manage users, feedback, and analytics
  - Moderate and monitor usage
  - Reply to user feedback

### 🧩 Drag-and-Drop Form & Quiz Builder
- **Field Types:** Text, Number, Email, Phone, Dropdown, Radio, Checkbox, Date & Time, Password, Digital Signature, Calculated Fields, Conditional Fields
- **Field Configuration:** Label, Placeholder, Required Toggle, Default Value, Regex/Min/Max Validation, Conditional Logic
- **UI & UX:** Intuitive drag-and-drop interface, Sortable form fields, Real-time form preview, Theme customization, Mobile responsive

### 🔐 Security Features
- JWT-based authentication with role protection
- OTP Email Verification
- Password-protected forms
- Rate-limiting on login and form submissions
- Form expiry date
- Prevent multiple submissions

### 📝 Quiz/Test Mode
- **Question Types:** MCQs (Single/Multiple), True/False, Essay, Short Answer, Match-the-Column, Fill-in-the-Blank, Ranking/Ordering
- **Quiz Features:** Timer, Disclaimer modal, Auto-submit, Mark allocation, Randomize questions/options, Pass/fail threshold, Anti-cheating measures

### 📊 Results & Analytics
- Per-user breakdown with correct/incorrect questions
- Total score and time taken
- Visual stats with Bar/Pie charts
- Leaderboards
- Export responses (CSV, XLSX, PDF, JSON)

### 👑 Admin Panel
- **User Management:** View, search, suspend, delete users
- **Platform Analytics:** Dashboard with total users, forms, submissions
- **Feedback Management:** View, filter, reply to feedback
- **Data Export:** Multiple formats with email sharing

## 🛠️ Tech Stack

### Frontend
- **React 19** (JSX only, no TypeScript)
- **Tailwind CSS v4.1** (custom themes supported)
- **shadcn/ui** components
- **lucide-react** icons
- **React Hook Form** for form handling
- **React Query** for data fetching
- **React Router** for routing
- **Zustand** for state management
- **Framer Motion** for animations

### Backend
- **Node.js** with Express.js
- **MongoDB** with Mongoose
- **JWT** for authentication
- **Nodemailer** for email service
- **express-rate-limit** for rate limiting
- **bcryptjs** for password hashing
- **multer** for file uploads
- **ExcelJS** for Excel export
- **pdf-lib** for PDF generation

## 📦 Installation

### Prerequisites
- Node.js (v18 or higher)
- MongoDB (v5 or higher)
- npm or yarn

### 1. Clone the repository
```bash
git clone <repository-url>
cd form-quiz-builder
```

### 2. Install dependencies
```bash
# Install root dependencies
npm install

# Install all dependencies (frontend + backend)
npm run install-all
```

### 3. Environment Setup

#### Backend (.env)
Create `backend/.env` file:
```env
# Server Configuration
PORT=5000
NODE_ENV=development

# Database Configuration
MONGODB_URI=mongodb://localhost:27017/form-quiz-builder

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production

# Frontend URL
FRONTEND_URL=http://localhost:3000

# Email Configuration (SMTP)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Security
CORS_ORIGIN=http://localhost:3000
SESSION_SECRET=your-session-secret-key
```

#### Frontend (.env)
Create `frontend/.env` file:
```env
VITE_API_URL=http://localhost:5000/api
```

### 4. Start the development servers

```bash
# Start both frontend and backend
npm run dev

# Or start them separately
npm run server  # Backend only
npm run client  # Frontend only
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000

## 🏗️ Project Structure

```
form-quiz-builder/
├── backend/
│   ├── models/           # MongoDB schemas
│   ├── routes/           # API routes
│   ├── middleware/       # Custom middleware
│   ├── utils/            # Utility functions
│   ├── server.js         # Express server
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/   # React components
│   │   ├── pages/        # Page components
│   │   ├── hooks/        # Custom hooks
│   │   ├── services/     # API services
│   │   ├── store/        # State management
│   │   ├── utils/        # Utility functions
│   │   ├── styles/       # CSS files
│   │   ├── App.jsx       # Main app component
│   │   └── main.jsx      # Entry point
│   ├── public/           # Static assets
│   └── package.json
├── package.json          # Root package.json
└── README.md
```

## 🚀 Usage

### 1. Create an Account
- Visit http://localhost:3000
- Click "Get started" to register
- Verify your email address

### 2. Create Your First Form
- Navigate to "Create Form" in the dashboard
- Use the drag-and-drop interface to add fields
- Configure field properties and validation
- Preview your form
- Publish when ready

### 3. Share Your Form
- Copy the share URL
- Send it to your audience
- Monitor submissions in real-time

### 4. Analyze Results
- View detailed analytics
- Export data in multiple formats
- Generate reports

## 🔧 API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/verify-email` - Email verification
- `POST /api/auth/forgot-password` - Password reset request
- `POST /api/auth/reset-password` - Password reset

### Forms
- `GET /api/forms` - Get user's forms
- `POST /api/forms` - Create new form
- `PUT /api/forms/:id` - Update form
- `DELETE /api/forms/:id` - Delete form
- `GET /api/forms/public` - Get public forms

### Submissions
- `POST /api/submissions/:formId` - Submit form response
- `GET /api/submissions/form/:formId` - Get form submissions
- `GET /api/submissions/export/csv` - Export to CSV
- `GET /api/submissions/export/excel` - Export to Excel

### Admin (Admin only)
- `GET /api/admin/dashboard` - Admin dashboard stats
- `GET /api/admin/users` - Manage users
- `GET /api/admin/analytics` - Platform analytics
- `GET /api/admin/feedback` - Manage feedback

## 🧪 Testing

```bash
# Run backend tests
cd backend
npm test

# Run frontend tests
cd frontend
npm test
```

## 📦 Deployment

### Backend Deployment
1. Set up MongoDB Atlas or your preferred MongoDB hosting
2. Deploy to Heroku, Vercel, or your preferred platform
3. Set environment variables
4. Update CORS settings for production

### Frontend Deployment
1. Build the project: `npm run build`
2. Deploy to Vercel, Netlify, or your preferred platform
3. Set environment variables for production API URL

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Commit your changes: `git commit -am 'Add feature'`
4. Push to the branch: `git push origin feature-name`
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

If you encounter any issues or have questions:

1. Check the [Issues](https://github.com/your-repo/issues) page
2. Create a new issue with detailed information
3. Contact the development team

## 🙏 Acknowledgments

- [React](https://reactjs.org/) - Frontend framework
- [Express.js](https://expressjs.com/) - Backend framework
- [MongoDB](https://www.mongodb.com/) - Database
- [Tailwind CSS](https://tailwindcss.com/) - Styling
- [Lucide React](https://lucide.dev/) - Icons
- [React Hook Form](https://react-hook-form.com/) - Form handling
- [React Query](https://tanstack.com/query) - Data fetching

---

**Built with ❤️ by the Form & Quiz Builder Team**