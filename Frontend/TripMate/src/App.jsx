import { useLayoutEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import AuthProvider from './context/AuthContext';
import ChatsPage from './pages/ChatsPage';
import HomePage from './pages/HomePage';
import HostRequestsPage from './pages/HostRequestsPage';
import HostTripPage from './pages/HostTripPage';
import LoginPage from './pages/LoginPage';
import MyRequestsPage from './pages/MyRequestsPage';
import MyTripDetailsPage from './pages/MyTripDetailsPage';
import MyTripsPage from './pages/MyTripsPage';
import ProfilePage from './pages/ProfilePage';
import SignupPage from './pages/SignupPage';
import TripDetailsPage from './pages/TripDetailsPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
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
                <TripDetailsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/my-trips"
            element={
              <ProtectedRoute allowedRoles={['student', 'admin']}>
                <MyTripsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/my-trips/:tripId"
            element={
              <ProtectedRoute allowedRoles={['student', 'admin']}>
                <MyTripDetailsPage />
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
            path="/host-requests"
            element={
              <ProtectedRoute allowedRoles={['student', 'admin']}>
                <HostRequestsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/chats"
            element={
              <ProtectedRoute allowedRoles={['student', 'admin']}>
                <ChatsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/chats/:tripId"
            element={
              <ProtectedRoute allowedRoles={['student', 'admin']}>
                <ChatsPage />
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
