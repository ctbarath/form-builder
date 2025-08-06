import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { useAuth } from './hooks/useAuth'
import { useTheme } from './hooks/useTheme'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import LoadingSpinner from './components/ui/LoadingSpinner'

// Public pages
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import VerifyEmailPage from './pages/auth/VerifyEmailPage'

// Protected pages
import DashboardPage from './pages/DashboardPage'
import FormBuilderPage from './pages/FormBuilderPage'
import FormPreviewPage from './pages/FormPreviewPage'
import FormSubmissionsPage from './pages/FormSubmissionsPage'
import FormAnalyticsPage from './pages/FormAnalyticsPage'
import ProfilePage from './pages/ProfilePage'
import MyFormsPage from './pages/MyFormsPage'
import MySubmissionsPage from './pages/MySubmissionsPage'

// Admin pages
import AdminDashboardPage from './pages/admin/AdminDashboardPage'
import AdminUsersPage from './pages/admin/AdminUsersPage'
import AdminFormsPage from './pages/admin/AdminFormsPage'
import AdminSubmissionsPage from './pages/admin/AdminSubmissionsPage'
import AdminAnalyticsPage from './pages/admin/AdminAnalyticsPage'
import AdminFeedbackPage from './pages/admin/AdminFeedbackPage'

// Public form submission
import PublicFormPage from './pages/PublicFormPage'

function App() {
  const { user, loading } = useAuth()
  const { theme } = useTheme()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <>
      <Helmet>
        <title>Form & Quiz Builder - Create Amazing Forms and Quizzes</title>
        <meta name="description" content="Build beautiful forms and quizzes with our drag-and-drop builder. No coding required!" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" type="image/svg+xml" href="/vite.svg" />
        <html className={theme} />
      </Helmet>

      <Routes>
        {/* Public routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
        <Route path="/register" element={user ? <Navigate to="/dashboard" replace /> : <RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        
        {/* Public form submission */}
        <Route path="/form/:formId" element={<PublicFormPage />} />
        <Route path="/share/:shareUrl" element={<PublicFormPage />} />

        {/* Protected routes */}
        <Route path="/dashboard" element={
          <ProtectedRoute>
            <Layout>
              <DashboardPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/forms" element={
          <ProtectedRoute>
            <Layout>
              <MyFormsPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/forms/new" element={
          <ProtectedRoute>
            <Layout>
              <FormBuilderPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/forms/:formId/edit" element={
          <ProtectedRoute>
            <Layout>
              <FormBuilderPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/forms/:formId/preview" element={
          <ProtectedRoute>
            <Layout>
              <FormPreviewPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/forms/:formId/submissions" element={
          <ProtectedRoute>
            <Layout>
              <FormSubmissionsPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/forms/:formId/analytics" element={
          <ProtectedRoute>
            <Layout>
              <FormAnalyticsPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/submissions" element={
          <ProtectedRoute>
            <Layout>
              <MySubmissionsPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/profile" element={
          <ProtectedRoute>
            <Layout>
              <ProfilePage />
            </Layout>
          </ProtectedRoute>
        } />

        {/* Admin routes */}
        <Route path="/admin" element={
          <ProtectedRoute requireAdmin>
            <Layout>
              <AdminDashboardPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/admin/users" element={
          <ProtectedRoute requireAdmin>
            <Layout>
              <AdminUsersPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/admin/forms" element={
          <ProtectedRoute requireAdmin>
            <Layout>
              <AdminFormsPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/admin/submissions" element={
          <ProtectedRoute requireAdmin>
            <Layout>
              <AdminSubmissionsPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/admin/analytics" element={
          <ProtectedRoute requireAdmin>
            <Layout>
              <AdminAnalyticsPage />
            </Layout>
          </ProtectedRoute>
        } />
        
        <Route path="/admin/feedback" element={
          <ProtectedRoute requireAdmin>
            <Layout>
              <AdminFeedbackPage />
            </Layout>
          </ProtectedRoute>
        } />

        {/* Catch all route */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}

export default App