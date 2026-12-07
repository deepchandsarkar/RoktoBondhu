import { useState } from "react";
import Icon from "./Icons.jsx";

// A password box with a show / hide button. Use it exactly like <input>:
//   <PasswordInput id="password" name="password" value={...} onChange={...} required />
export default function PasswordInput({ className = "", ...props }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="password-field">
      <input
        {...props}
        type={visible ? "text" : "password"}
        className={className}
        autoCapitalize="off"
        spellCheck={false}
      />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        title={visible ? "Hide password" : "Show password"}
      >
        <Icon name={visible ? "eye-off" : "eye"} size={19} />
      </button>
    </div>
  );
}