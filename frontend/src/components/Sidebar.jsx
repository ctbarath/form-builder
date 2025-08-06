import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { 
  X,
  LayoutDashboard,
  FileText,
  Plus,
  BarChart3,
  Users,
  Settings,
  Shield,
  MessageSquare,
  ClipboardList,
  Send,
  Home
} from 'lucide-react'

const Sidebar = ({ onClose }) => {
  const { user } = useAuth()
  const location = useLocation()

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'My Forms', href: '/forms', icon: FileText },
    { name: 'Create Form', href: '/forms/new', icon: Plus },
    { name: 'My Submissions', href: '/submissions', icon: ClipboardList },
  ]

  const adminNavigation = [
    { name: 'Admin Dashboard', href: '/admin', icon: Shield },
    { name: 'Users', href: '/admin/users', icon: Users },
    { name: 'All Forms', href: '/admin/forms', icon: FileText },
    { name: 'Submissions', href: '/admin/submissions', icon: ClipboardList },
    { name: 'Analytics', href: '/admin/analytics', icon: BarChart3 },
    { name: 'Feedback', href: '/admin/feedback', icon: MessageSquare },
  ]

  const isActive = (href) => {
    if (href === '/dashboard') {
      return location.pathname === '/dashboard'
    }
    if (href === '/forms') {
      return location.pathname === '/forms' || location.pathname.startsWith('/forms/')
    }
    if (href === '/submissions') {
      return location.pathname === '/submissions'
    }
    if (href === '/admin') {
      return location.pathname.startsWith('/admin')
    }
    return location.pathname === href
  }

  return (
    <div className="flex grow flex-col gap-y-5 overflow-y-auto bg-white dark:bg-gray-800 px-6 pb-4 border-r border-gray-200 dark:border-gray-700">
      {/* Close button for mobile */}
      {onClose && (
        <div className="flex h-16 shrink-0 items-center justify-between">
          <div className="flex items-center">
            <Home className="h-8 w-8 text-blue-600" />
            <span className="ml-2 text-xl font-bold text-gray-900 dark:text-white">
              Form Builder
            </span>
          </div>
          <button
            type="button"
            className="-m-2.5 p-2.5 text-gray-700 dark:text-gray-300 lg:hidden"
            onClick={onClose}
          >
            <span className="sr-only">Close sidebar</span>
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Logo for desktop */}
      {!onClose && (
        <div className="flex h-16 shrink-0 items-center">
          <Home className="h-8 w-8 text-blue-600" />
          <span className="ml-2 text-xl font-bold text-gray-900 dark:text-white">
            Form Builder
          </span>
        </div>
      )}

      {/* User info */}
      <div className="flex items-center gap-x-4 px-6 py-3 text-sm font-semibold leading-6 text-gray-900 dark:text-white">
        <div className="h-8 w-8 rounded-full bg-gray-800 dark:bg-gray-200 flex items-center justify-center">
          <span className="text-sm font-medium text-white dark:text-gray-800">
            {user?.name?.charAt(0)?.toUpperCase() || 'U'}
          </span>
        </div>
        <span className="sr-only">Your profile</span>
        <span aria-hidden="true">{user?.name}</span>
      </div>

      {/* Navigation */}
      <nav className="flex flex-1 flex-col">
        <ul role="list" className="flex flex-1 flex-col gap-y-7">
          <li>
            <ul role="list" className="-mx-2 space-y-1">
              {navigation.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.name}>
                    <Link
                      to={item.href}
                      className={`
                        group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold
                        ${isActive(item.href)
                          ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400'
                          : 'text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20'
                        }
                      `}
                    >
                      <Icon className="h-6 w-6 shrink-0" aria-hidden="true" />
                      {item.name}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </li>

          {/* Admin navigation */}
          {user?.role === 'admin' && (
            <li>
              <div className="text-xs font-semibold leading-6 text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                Admin
              </div>
              <ul role="list" className="-mx-2 mt-2 space-y-1">
                {adminNavigation.map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={item.name}>
                      <Link
                        to={item.href}
                        className={`
                          group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold
                          ${isActive(item.href)
                            ? 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400'
                            : 'text-gray-700 dark:text-gray-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20'
                          }
                        `}
                      >
                        <Icon className="h-6 w-6 shrink-0" aria-hidden="true" />
                        {item.name}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </li>
          )}

          {/* Settings */}
          <li className="mt-auto">
            <Link
              to="/profile"
              className={`
                group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold
                ${location.pathname === '/profile'
                  ? 'bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white'
                  : 'text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-gray-700'
                }
              `}
            >
              <Settings className="h-6 w-6 shrink-0" aria-hidden="true" />
              Settings
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  )
}

export default Sidebar