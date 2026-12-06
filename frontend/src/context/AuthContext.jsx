import { createContext, useCallback, useContext, useEffect, useState } from "react";

const AuthContext = createContext(null);

function readUser() {
  try {
    return JSON.parse(localStorage.getItem("user"));
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readUser);

  const login = useCallback((token, userData) => {
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(userData));
    setUser(userData);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
  }, []);

  useEffect(() => {
    // Keep every open tab in sync: log in / out in one tab, the others follow
    const onStorage = (e) => {
      if (e.key === "user" || e.key === "token" || e.key === null) setUser(readUser());
    };
    // api.js fires this when the server says the session is dead (expired or blocked)
    const onExpired = () => setUser(null);

    window.addEventListener("storage", onStorage);
    window.addEventListener("auth:expired", onExpired);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("auth:expired", onExpired);
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, isAdmin: user?.role === "admin" }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
