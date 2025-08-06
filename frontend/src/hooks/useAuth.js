import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { authService } from '../services/authService'
import toast from 'react-hot-toast'

const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      loading: false,
      isAuthenticated: false,

      // Login
      login: async (credentials) => {
        set({ loading: true })
        try {
          const response = await authService.login(credentials)
          const { user, token } = response.data
          
          set({
            user,
            token,
            isAuthenticated: true,
            loading: false
          })
          
          // Set token in axios headers
          authService.setAuthToken(token)
          
          toast.success('Login successful!')
          return { success: true }
        } catch (error) {
          set({ loading: false })
          const message = error.response?.data?.message || 'Login failed'
          toast.error(message)
          return { success: false, error: message }
        }
      },

      // Register
      register: async (userData) => {
        set({ loading: true })
        try {
          const response = await authService.register(userData)
          const { user, token } = response.data
          
          set({
            user,
            token,
            isAuthenticated: true,
            loading: false
          })
          
          // Set token in axios headers
          authService.setAuthToken(token)
          
          toast.success('Registration successful! Please check your email to verify your account.')
          return { success: true }
        } catch (error) {
          set({ loading: false })
          const message = error.response?.data?.message || 'Registration failed'
          toast.error(message)
          return { success: false, error: message }
        }
      },

      // Logout
      logout: () => {
        set({
          user: null,
          token: null,
          isAuthenticated: false,
          loading: false
        })
        
        // Remove token from axios headers
        authService.removeAuthToken()
        
        toast.success('Logged out successfully')
      },

      // Get current user
      getCurrentUser: async () => {
        const { token } = get()
        if (!token) {
          set({ loading: false })
          return
        }

        set({ loading: true })
        try {
          authService.setAuthToken(token)
          const response = await authService.getCurrentUser()
          const { user } = response.data
          
          set({
            user,
            isAuthenticated: true,
            loading: false
          })
        } catch (error) {
          // Token is invalid, clear auth state
          set({
            user: null,
            token: null,
            isAuthenticated: false,
            loading: false
          })
          authService.removeAuthToken()
        }
      },

      // Update user profile
      updateProfile: async (profileData) => {
        try {
          const response = await authService.updateProfile(profileData)
          const { user } = response.data
          
          set({ user })
          toast.success('Profile updated successfully!')
          return { success: true }
        } catch (error) {
          const message = error.response?.data?.message || 'Failed to update profile'
          toast.error(message)
          return { success: false, error: message }
        }
      },

      // Change password
      changePassword: async (passwordData) => {
        try {
          await authService.changePassword(passwordData)
          toast.success('Password changed successfully!')
          return { success: true }
        } catch (error) {
          const message = error.response?.data?.message || 'Failed to change password'
          toast.error(message)
          return { success: false, error: message }
        }
      },

      // Forgot password
      forgotPassword: async (email) => {
        try {
          await authService.forgotPassword(email)
          toast.success('Password reset email sent!')
          return { success: true }
        } catch (error) {
          const message = error.response?.data?.message || 'Failed to send reset email'
          toast.error(message)
          return { success: false, error: message }
        }
      },

      // Reset password
      resetPassword: async (resetData) => {
        try {
          await authService.resetPassword(resetData)
          toast.success('Password reset successfully!')
          return { success: true }
        } catch (error) {
          const message = error.response?.data?.message || 'Failed to reset password'
          toast.error(message)
          return { success: false, error: message }
        }
      },

      // Verify email
      verifyEmail: async (token) => {
        try {
          await authService.verifyEmail(token)
          toast.success('Email verified successfully!')
          return { success: true }
        } catch (error) {
          const message = error.response?.data?.message || 'Failed to verify email'
          toast.error(message)
          return { success: false, error: message }
        }
      },

      // Resend verification email
      resendVerification: async (email) => {
        try {
          await authService.resendVerification(email)
          toast.success('Verification email sent!')
          return { success: true }
        } catch (error) {
          const message = error.response?.data?.message || 'Failed to send verification email'
          toast.error(message)
          return { success: false, error: message }
        }
      },

      // Initialize auth state
      init: () => {
        const { token } = get()
        if (token) {
          get().getCurrentUser()
        } else {
          set({ loading: false })
        }
      }
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({ 
        user: state.user, 
        token: state.token,
        isAuthenticated: state.isAuthenticated 
      }),
    }
  )
)

export const useAuth = () => {
  const store = useAuthStore()
  
  return {
    user: store.user,
    token: store.token,
    loading: store.loading,
    isAuthenticated: store.isAuthenticated,
    login: store.login,
    register: store.register,
    logout: store.logout,
    updateProfile: store.updateProfile,
    changePassword: store.changePassword,
    forgotPassword: store.forgotPassword,
    resetPassword: store.resetPassword,
    verifyEmail: store.verifyEmail,
    resendVerification: store.resendVerification,
    init: store.init
  }
}