import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

// <ProtectedRoute>               -> must be logged in
// <ProtectedRoute role="donor">  -> must be a donor
// <ProtectedRoute role="admin">  -> must be an admin
// Not logged in -> the one login page (admins log in there too)
export default function ProtectedRoute({ role, children }) {
  const { user } = useAuth();
  const location = useLocation();
  const from = location.pathname + location.search;

  if (!user) {
    return <Navigate to="/login" replace state={{ from }} />;
  }
  if (role && user.role !== role) {
    return <Navigate to={user.role === "admin" ? "/admin" : "/"} replace />;
  }
  return children;
}
