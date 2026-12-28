import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import api from '../services/api.js'
import toast from 'react-hot-toast'
import ConfirmModal from '../components/ConfirmModal.jsx'
import { HiOutlineCog, HiOutlineUser, HiOutlineLockClosed, HiOutlineEye, HiOutlineEyeOff, HiOutlineLogout } from 'react-icons/hi'

export default function Settings() {
  const { user, checkAuth, logoutAll } = useAuth()
  const [askLogoutAll, setAskLogoutAll] = useState(false)

  // Profile form
  const [username, setUsername] = useState(user?.username || '')
  const [fullName, setFullName] = useState(user?.fullName || '')
  const [savingProfile, setSavingProfile] = useState(false)

  // Password form
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)

  const handleUpdateProfile = async (e) => {
    e.preventDefault()
    if (!username.trim()) return toast.error('Username cannot be empty')
    setSavingProfile(true)
    try {
      const { data } = await api.put('/auth/profile', { username: username.trim(), fullName: fullName.trim() })
      if (data.success) {
        toast.success(data.message || 'Profile updated!')
        await checkAuth() // refresh user in context
      } else {
        toast.error(data.message)
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    if (!currentPassword) return toast.error('Enter your current password')
    if (!newPassword) return toast.error('Enter a new password')
    if (newPassword.length < 6) return toast.error('New password must be at least 6 characters')
    if (newPassword !== confirmPassword) return toast.error('Passwords do not match')
    setSavingPassword(true)
    try {
      const { data } = await api.put('/auth/profile', { currentPassword, newPassword })
      if (data.success) {
        localStorage.setItem('token', data.token) // the old token stopped working on every device
        toast.success('Password changed successfully!')
        setCurrentPassword('')
        setNewPassword('')
        setConfirmPassword('')
      } else {
        toast.error(data.message)
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to change password')
    } finally {
      setSavingPassword(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-black text-gv-text flex items-center gap-3">
          <HiOutlineCog className="w-7 h-7 text-gv-accent" />
          Account Settings
        </h1>
        <p className="text-sm text-gv-muted mt-1">Update your admin username, name and password</p>
      </div>

      {/* Profile Section */}
      <div className="bg-white rounded-2xl border border-gv-border shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-gv-bg/50 border-b border-gv-border flex items-center gap-3">
          <HiOutlineUser className="w-5 h-5 text-gv-primary" />
          <h2 className="text-base font-bold text-gv-text">Profile Information</h2>
        </div>
        <form onSubmit={handleUpdateProfile} className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-gv-text mb-2">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent"
                placeholder="Enter new username"
              />
              <p className="text-[11px] text-gv-muted mt-1">This is used to login. Lowercase only.</p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gv-text mb-2">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent"
                placeholder="Enter full name"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="px-6 py-2.5 rounded-xl bg-gv-primary text-white font-semibold text-sm hover:bg-gv-primary-dark disabled:opacity-50 transition-colors shadow-lg shadow-gv-primary/20"
            >
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Password Section */}
      <div className="bg-white rounded-2xl border border-gv-border shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-gv-bg/50 border-b border-gv-border flex items-center gap-3">
          <HiOutlineLockClosed className="w-5 h-5 text-gv-primary" />
          <h2 className="text-base font-bold text-gv-text">Change Password</h2>
        </div>
        <form onSubmit={handleChangePassword} className="p-6 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-gv-text mb-2">Current Password</label>
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-4 py-3 pr-12 rounded-xl border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent"
                placeholder="Enter current password"
              />
              <button type="button" onClick={() => setShowCurrent(!showCurrent)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gv-muted hover:text-gv-text transition-colors">
                {showCurrent ? <HiOutlineEyeOff className="w-5 h-5" /> : <HiOutlineEye className="w-5 h-5" />}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-gv-text mb-2">New Password</label>
              <div className="relative">
                <input
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-4 py-3 pr-12 rounded-xl border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent"
                  placeholder="Min 6 characters"
                />
                <button type="button" onClick={() => setShowNew(!showNew)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gv-muted hover:text-gv-text transition-colors">
                  {showNew ? <HiOutlineEyeOff className="w-5 h-5" /> : <HiOutlineEye className="w-5 h-5" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gv-text mb-2">Confirm New Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent"
                placeholder="Re-enter new password"
              />
            </div>
          </div>
          {newPassword && confirmPassword && newPassword !== confirmPassword && (
            <p className="text-xs text-red-500 font-semibold">⚠️ Passwords do not match</p>
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPassword}
              className="px-6 py-2.5 rounded-xl bg-red-600 text-white font-semibold text-sm hover:bg-red-700 disabled:opacity-50 transition-colors shadow-lg shadow-red-600/20"
            >
              {savingPassword ? 'Changing...' : 'Change Password'}
            </button>
          </div>
        </form>
      </div>

      {/* Devices Section */}
      <div className="bg-white rounded-2xl border border-gv-border shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-gv-bg/50 border-b border-gv-border flex items-center gap-3">
          <HiOutlineLogout className="w-5 h-5 text-gv-primary" />
          <h2 className="text-base font-bold text-gv-text">Devices</h2>
        </div>
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-gv-muted">Use this if a phone is lost or someone else knows the login.</p>
          <button
            type="button"
            onClick={() => setAskLogoutAll(true)}
            className="px-6 py-2.5 rounded-xl bg-red-600 text-white font-semibold text-sm hover:bg-red-700 transition-colors shadow-lg shadow-red-600/20 flex-shrink-0"
          >
            Log out of all devices
          </button>
        </div>
      </div>

      <ConfirmModal
        open={askLogoutAll}
        onClose={() => setAskLogoutAll(false)}
        onConfirm={logoutAll}
        title="Log out of all devices?"
        message="Every phone and computer will be logged out, this one too. You will need the password to sign in again."
        confirmText="Log out"
        icon={HiOutlineLogout}
      />
    </div>
  )
}
