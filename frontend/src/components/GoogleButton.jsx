import { useEffect, useRef } from "react";

// "Continue with Google" button (Google Identity Services).
// Needs VITE_GOOGLE_CLIENT_ID in the frontend environment; without it, renders nothing.
// onCredential receives the Google ID token; the backend verifies it.
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

let scriptPromise;
function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

export default function GoogleButton({ onCredential, text = "continue_with" }) {
  const ref = useRef(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;

  useEffect(() => {
    if (!CLIENT_ID || !ref.current) return;
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        if (cancelled || !ref.current) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response) => callbackRef.current(response.credential),
        });
        ref.current.innerHTML = "";
        window.google.accounts.id.renderButton(ref.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text,
          shape: "rectangular",
          logo_alignment: "left",
          width: Math.min(ref.current.offsetWidth || 320, 400),
        });
      })
      .catch(() => {
        if (ref.current) ref.current.textContent = "Google sign-in could not load. Check your connection.";
      });
    return () => {
      cancelled = true;
    };
  }, [text]);

  if (!CLIENT_ID) return null;
  return <div ref={ref} style={{ display: "flex", justifyContent: "center", minHeight: 44 }} />;
}