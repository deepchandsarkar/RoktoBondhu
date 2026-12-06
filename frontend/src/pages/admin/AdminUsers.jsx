import { useEffect, useState } from "react";
import { api } from "../../api.js";
import { useToast } from "../../context/ToastContext.jsx";
import Icon from "../../components/Icons.jsx";
import { ConfirmDialog } from "../../components/Modal.jsx";

export default function AdminUsers() {
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [filters, setFilters] = useState({ q: "", role: "", status: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(null); // user to delete
  const [busy, setBusy] = useState(false);

  // Debounced search: waits until you stop typing
  useEffect(() => {
    const t = setTimeout(() => {
      const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
      setLoading(true);
      api(`/api/admin/users?${q}`)
        .then((d) => { setUsers(d.users); setError(""); })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [filters]);

  async function toggleBlock(u) {
    try {
      const d = await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: { is_active: !u.is_active } });
      setUsers((list) => list.map((x) => (x.id === u.id ? { ...x, is_active: !u.is_active } : x)));
      toast(d.message);
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function remove() {
    setBusy(true);
    try {
      const d = await api(`/api/admin/users/${confirm.id}`, { method: "DELETE" });
      setUsers((list) => list.filter((x) => x.id !== confirm.id));
      toast(d.message);
      setConfirm(null);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));

  return (
    <>
      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={18} />
          <input placeholder="Search name, email or phone" value={filters.q} onChange={set("q")} />
        </div>
        <select value={filters.role} onChange={set("role")} aria-label="Role">
          <option value="">All roles</option>
          <option value="donor">Donors</option>
          <option value="seeker">Seekers</option>
          <option value="admin">Admins</option>
        </select>
        <select value={filters.status} onChange={set("status")} aria-label="Status">
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="blocked">Blocked</option>
        </select>
      </div>

      {error && <p className="alert alert-error">{error}</p>}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>User</th><th>Phone</th><th>Role</th><th>Blood / area</th><th>Requests</th><th>Status</th><th />
            </tr>
          </thead>
          <tbody>
            {loading && users.length === 0 && (
              <tr><td colSpan="7" className="center muted" style={{ padding: 40 }}><span className="spinner spinner-lg" /></td></tr>
            )}
            {!loading && users.length === 0 && (
              <tr><td colSpan="7" className="center muted" style={{ padding: 40 }}>No users match.</td></tr>
            )}
            {users.map((u, i) => (
              <tr key={u.id} className="table-row-in" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
                <td>
                  <div className="cell-user">
                    <span className="avatar avatar-sm">{u.full_name.charAt(0).toUpperCase()}</span>
                    <div><b>{u.full_name}</b><small>{u.email}</small></div>
                  </div>
                </td>
                <td>{u.phone}</td>
                <td><span className={`badge badge-${u.role}`}>{u.role}</span></td>
                <td>
                  {u.blood_group ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span className="blood-badge">{u.blood_group}</span>
                      <small className="muted">{u.city}, {u.district}</small>
                    </div>
                  ) : <span className="muted">—</span>}
                </td>
                <td>{u.request_count}</td>
                <td>
                  <span className={`badge badge-${u.is_active ? "active" : "blocked"}`}>{u.is_active ? "Active" : "Blocked"}</span>
                </td>
                <td>
                  {u.role !== "admin" && (
                    <div className="actions">
                      <button className="btn btn-outline btn-xs" onClick={() => toggleBlock(u)}>
                        <Icon name={u.is_active ? "ban" : "check"} size={14} /> {u.is_active ? "Block" : "Unblock"}
                      </button>
                      <button className="btn btn-danger btn-xs" onClick={() => setConfirm(u)} aria-label={`Delete ${u.full_name}`}>
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {confirm && (
        <ConfirmDialog
          title="Delete this user?"
          text={`${confirm.full_name} (${confirm.email}) and all their blood requests will be removed permanently. Blocking is reversible if you're unsure.`}
          busy={busy}
          onConfirm={remove}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  );
}
