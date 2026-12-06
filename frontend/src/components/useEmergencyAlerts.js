import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";

const POLL_MS = 30000;

// For logged-in donors: checks every 30 s for emergency requests sent to them or open for their blood group.
// New one -> toast + browser notification (if allowed). Returns the number of open emergencies.
export default function useEmergencyAlerts() {
  const { user } = useAuth();
  const toast = useToast();
  const [count, setCount] = useState(0);
  const lastSeen = useRef(Number(localStorage.getItem("lastEmergencyId") || 0));

  useEffect(() => {
    if (user?.role !== "donor") {
      setCount(0);
      return;
    }
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }

    let timer;
    let alive = true;
    async function check() {
      try {
        const d = await api("/api/blood-requests/emergency/alerts");
        if (!alive) return;
        setCount(d.count);
        const e = d.latest;
        if (e && e.id > lastSeen.current) {
          lastSeen.current = e.id;
          localStorage.setItem("lastEmergencyId", String(e.id));
          const text = e.direct
            ? `${e.requester_name} needs ${e.blood_group} at ${e.hospital_name}. Call ${e.contact_number}`
            : `Emergency: ${e.blood_group} needed at ${e.hospital_name}, ${e.city}`;
          toast(text, "error");
          if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
            const n = new Notification("RoktoBondhu emergency", { body: text, icon: "/favicon-32.png", tag: `em-${e.id}` });
            n.onclick = () => {
              window.focus();
              window.location.assign("/donor-requests");
            };
          }
        }
      } catch {
        // offline or logged out: try again next round
      }
      if (alive) timer = setTimeout(check, POLL_MS);
    }
    check();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [user?.role, user?.id, toast]);

  return count;
}
