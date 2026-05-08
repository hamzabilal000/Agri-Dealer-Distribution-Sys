import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import Login from './pages/Login.jsx'
import BranchSelector from './pages/BranchSelector.jsx'
import BranchSetup from './pages/BranchSetup.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Companies from './pages/Companies.jsx'
import Inventory from './pages/Inventory.jsx'
import AIPrediction from './pages/AIPrediction.jsx'
import Alerts from './pages/Alerts.jsx'
import StockLogs from './pages/StockLogs.jsx'
import Payables from './pages/Payables.jsx'
import Settings from './pages/Settings.jsx'
import Customers from './pages/Customers.jsx'
import Sales from './pages/Sales.jsx'
import Purchases from './pages/Purchases.jsx'
import Accounts from './pages/Accounts.jsx'
import Reports from './pages/Reports.jsx'
import BranchManagement from './pages/BranchManagement.jsx'
import Layout from './components/Layout.jsx'

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gv-bg">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-gv-primary border-t-transparent"></div>
      </div>
    )
  }
  return user ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/select-branch" element={<ProtectedRoute><BranchSelector /></ProtectedRoute>} />
      <Route path="/branch-setup" element={<ProtectedRoute><BranchSetup /></ProtectedRoute>} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="companies" element={<Companies />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="stock-logs" element={<StockLogs />} />
        <Route path="purchases" element={<Purchases />} />
        <Route path="customers" element={<Customers />} />
        <Route path="sales" element={<Sales />} />
        <Route path="accounts" element={<Accounts />} />
        <Route path="payables" element={<Payables />} />
        <Route path="reports" element={<Reports />} />
        <Route path="branches" element={<BranchManagement />} />
        <Route path="ai-prediction" element={<AIPrediction />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
