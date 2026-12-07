import { Navigate, Outlet, Route, Routes, useLocation, Link } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import Footer from "./components/Footer.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import RevealObserver from "./components/RevealObserver.jsx";
import RouteEffects from "./components/RouteEffects.jsx";

import Home from "./pages/Home.jsx";
import About from "./pages/About.jsx";
import HowItWorks from "./pages/HowItWorks.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import VerifyEmail from "./pages/VerifyEmail.jsx";
import FindDonors from "./pages/FindDonors.jsx";
import DonorDetails from "./pages/DonorDetails.jsx";
import DonorProfile from "./pages/DonorProfile.jsx";
import CreateBloodRequest from "./pages/CreateBloodRequest.jsx";
import MyRequests from "./pages/MyRequests.jsx";
import DonorRequests from "./pages/DonorRequests.jsx";
import Events from "./pages/Events.jsx";
import EventDetails from "./pages/EventDetails.jsx";
import MyEvents from "./pages/MyEvents.jsx";
import Emergency from "./pages/Emergency.jsx";
import TrackRequest from "./pages/TrackRequest.jsx";

import AdminLayout from "./pages/admin/AdminLayout.jsx";
import AdminDashboard from "./pages/admin/AdminDashboard.jsx";
import AdminUsers from "./pages/admin/AdminUsers.jsx";
import AdminEvents from "./pages/admin/AdminEvents.jsx";
import AdminRequests from "./pages/admin/AdminRequests.jsx";

// Public pages share the navbar + footer. The key makes each page play its enter animation.
function PublicLayout() {
  const { pathname } = useLocation();
  return (
    <>
      <Navbar />
      <main key={pathname} className="route-view">
        <Outlet />
      </main>
      <Footer />
    </>
  );
}

function NotFound() {
  return (
    <div className="container page center">
      <p className="eyebrow center">404</p>
      <h1>Page not found</h1>
      <p className="muted">The page you're looking for doesn't exist.</p>
      <Link to="/" className="btn btn-primary" style={{ marginTop: 12 }}>Back home</Link>
    </div>
  );
}

export default function App() {
  return (
    <>
      <RouteEffects />
      <RevealObserver />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="/verify-email/:token" element={<VerifyEmail />} />

          <Route path="/find-donors" element={<FindDonors />} />
          <Route path="/donors/:id" element={<DonorDetails />} />
          <Route path="/events" element={<Events />} />
          <Route path="/events/:id" element={<EventDetails />} />
          <Route path="/emergency" element={<Emergency />} />
          <Route path="/track/:code" element={<TrackRequest />} />

          <Route path="/profile" element={<ProtectedRoute role="donor"><DonorProfile /></ProtectedRoute>} />
          <Route path="/donor-requests" element={<ProtectedRoute role="donor"><DonorRequests /></ProtectedRoute>} />
          <Route path="/create-request" element={<ProtectedRoute><CreateBloodRequest /></ProtectedRoute>} />
          <Route path="/my-requests" element={<ProtectedRoute><MyRequests /></ProtectedRoute>} />
          <Route path="/my-events" element={<ProtectedRoute><MyEvents /></ProtectedRoute>} />

          <Route path="*" element={<NotFound />} />
        </Route>

        {/* Admin panel: admins log in on the normal /login page and land here automatically */}
        <Route path="/admin/login" element={<Navigate to="/login" replace />} />
        <Route path="/admin" element={<ProtectedRoute role="admin"><AdminLayout /></ProtectedRoute>}>
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="events" element={<AdminEvents />} />
          <Route path="requests" element={<AdminRequests />} />
        </Route>
      </Routes>
    </>
  );
}
