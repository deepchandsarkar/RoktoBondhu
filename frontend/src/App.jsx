import { Routes, Route } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";

import Home from "./pages/Home.jsx";
import About from "./pages/About.jsx";
import HowItWorks from "./pages/HowItWorks.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import FindDonors from "./pages/FindDonors.jsx";
import DonorDetails from "./pages/DonorDetails.jsx";
import DonorProfile from "./pages/DonorProfile.jsx";
import CreateBloodRequest from "./pages/CreateBloodRequest.jsx";
import MyRequests from "./pages/MyRequests.jsx";
import DonorRequests from "./pages/DonorRequests.jsx";

export default function App() {
  return (
    <>
      <Navbar />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />

          <Route path="/find-donors" element={<FindDonors />} />
          <Route path="/donors/:id" element={<DonorDetails />} />

          <Route path="/profile" element={<ProtectedRoute role="donor"><DonorProfile /></ProtectedRoute>} />
          <Route path="/donor-requests" element={<ProtectedRoute role="donor"><DonorRequests /></ProtectedRoute>} />
          <Route path="/create-request" element={<ProtectedRoute><CreateBloodRequest /></ProtectedRoute>} />
          <Route path="/my-requests" element={<ProtectedRoute><MyRequests /></ProtectedRoute>} />

          <Route path="*" element={<div className="container page"><h1>Page not found</h1></div>} />
        </Routes>
      </main>
    </>
  );
}
