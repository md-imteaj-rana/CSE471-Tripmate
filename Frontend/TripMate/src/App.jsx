import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import AuthProvider from './context/AuthContext';
import HomePage from './pages/HomePage';
import HostTripPage from './pages/HostTripPage';
import LoginPage from './pages/LoginPage';
import MyRequestsPage from './pages/MyRequestsPage';
import ProfilePage from './pages/ProfilePage';
import SignupPage from './pages/SignupPage';
import TripHandoffPage from './pages/TripHandoffPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />

          <Route
            path="/"
            element={
              <ProtectedRoute allowedRoles={['student', 'admin']}>
                <HomePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/host-trip"
            element={
              <ProtectedRoute allowedRoles={['student', 'admin']}>
                <HostTripPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/trips/:tripId"
            element={
              <ProtectedRoute allowedRoles={['student', 'admin']}>
                <TripHandoffPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/my-requests"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <MyRequestsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/profile"
            element={
              <ProtectedRoute allowedRoles={['student', 'admin']}>
                <ProfilePage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
