import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || '/api'

// Create axios instance
const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('auth-storage')
    if (token) {
      try {
        const authData = JSON.parse(token)
        if (authData.state?.token) {
          config.headers.Authorization = `Bearer ${authData.state.token}`
        }
      } catch (error) {
        console.error('Error parsing auth token:', error)
      }
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// Response interceptor to handle auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Clear auth data on 401
      localStorage.removeItem('auth-storage')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export const authService = {
  // Set auth token manually
  setAuthToken: (token) => {
    if (token) {
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`
    } else {
      delete api.defaults.headers.common['Authorization']
    }
  },

  // Remove auth token
  removeAuthToken: () => {
    delete api.defaults.headers.common['Authorization']
  },

  // Login
  login: (credentials) => {
    return api.post('/auth/login', credentials)
  },

  // Register
  register: (userData) => {
    return api.post('/auth/register', userData)
  },

  // Get current user
  getCurrentUser: () => {
    return api.get('/auth/me')
  },

  // Update profile
  updateProfile: (profileData) => {
    return api.put('/auth/profile', profileData)
  },

  // Change password
  changePassword: (passwordData) => {
    return api.put('/auth/change-password', passwordData)
  },

  // Forgot password
  forgotPassword: (email) => {
    return api.post('/auth/forgot-password', { email })
  },

  // Reset password
  resetPassword: (resetData) => {
    return api.post('/auth/reset-password', resetData)
  },

  // Verify email
  verifyEmail: (token) => {
    return api.post('/auth/verify-email', { token })
  },

  // Resend verification email
  resendVerification: (email) => {
    return api.post('/auth/resend-verification', { email })
  },

  // Logout
  logout: () => {
    return api.post('/auth/logout')
  }
}

export default authService