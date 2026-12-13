import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../../api.js";
import { useToast } from "../../context/ToastContext.jsx";
import Icon from "../../components/Icons.jsx";
import Modal, { ConfirmDialog } from "../../components/Modal.jsx";
import DatePicker from "../../components/DatePicker.jsx";
import { DISTRICTS } from "../../data/districts.js";
import { EVENT_TYPES, isPast, splitDate, timeRange, typeInfo } from "../../data/events.js";

const EMPTY = {
  title: "", type: "medical_checkup", description: "", venue: "", district: "", city: "",
  event_date: "", start_time: "", end_time: "", capacity: "", image_url: "", contact: "", status: "upcoming",
};

const toForm = (e) => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, e[k] ?? ""]));

/* ---------- Create / edit form ---------- */
function EventForm({ initial, onSaved, onClose }) {
  const toast = useToast();
  const editing = Boolean(initial?.id);
  const [form, setForm] = useState(editing ? toForm(initial) : EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const body = { ...form, capacity: form.capacity === "" ? null : Number(form.capacity) };
      const d = editing
        ? await api(`/api/events/${initial.id}`, { method: "PUT", body })
        : await api("/api/events", { method: "POST", body });
      toast(d.message);
      onSaved(d.event, editing);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={editing ? "Edit event" : "Launch a new event"} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {error && <p className="alert alert-error">{error}</p>}

        <div className="form-grid">
          <div className="field span-2">
            <label htmlFor="ev-title">Title</label>
            <input id="ev-title" value={form.title} onChange={set("title")} maxLength={150}
              placeholder="e.g. Free Blood Group Test at Mirpur" required />
          </div>

          <div className="field">
            <label htmlFor="ev-type">Event type</label>
            <select id="ev-type" value={form.type} onChange={set("type")}>
              {Object.entries(EVENT_TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
            </select>
          </div>

          <div className="field">
            <label htmlFor="ev-status">Status</label>
            <select id="ev-status" value={form.status} onChange={set("status")}>
              <option value="upcoming">Upcoming (open)</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="field span-2">
            <label htmlFor="ev-desc">Description</label>
            <textarea id="ev-desc" rows="4" value={form.description} onChange={set("description")}
              placeholder="What's offered, who should come, what to bring..." required />
          </div>

          <div className="field">
            <label htmlFor="ev-date">Date</label>
            <DatePicker id="ev-date" name="event_date" value={form.event_date} onChange={set("event_date")} required />
          </div>

          <div className="field">
            <label htmlFor="ev-cap">Capacity</label>
            <input id="ev-cap" type="number" min="1" value={form.capacity} onChange={set("capacity")} placeholder="Empty = no limit" />
          </div>

          <div className="field">
            <label htmlFor="ev-start">Start time</label>
            <input id="ev-start" type="time" value={form.start_time} onChange={set("start_time")} />
          </div>

          <div className="field">
            <label htmlFor="ev-end">End time</label>
            <input id="ev-end" type="time" value={form.end_time} onChange={set("end_time")} />
          </div>

          <div className="field span-2">
            <label htmlFor="ev-venue">Venue</label>
            <input id="ev-venue" value={form.venue} onChange={set("venue")} placeholder="e.g. Mirpur Community Hall" required />
          </div>

          <div className="field">
            <label htmlFor="ev-district">District</label>
            <input id="ev-district" value={form.district} onChange={set("district")} list="bd-districts" autoComplete="off" required />
            <datalist id="bd-districts">{DISTRICTS.map((d) => <option key={d} value={d} />)}</datalist>
          </div>

          <div className="field">
            <label htmlFor="ev-city">City / area</label>
            <input id="ev-city" value={form.city} onChange={set("city")} required />
          </div>

          <div className="field">
            <label htmlFor="ev-contact">Contact (optional)</label>
            <input id="ev-contact" value={form.contact} onChange={set("contact")} placeholder="Phone or email" />
          </div>

          <div className="field">
            <label htmlFor="ev-img">Cover image link (optional)</label>
            <input id="ev-img" value={form.image_url} onChange={set("image_url")} placeholder="https://… or /gallery/photo.jpg" />
          </div>
        </div>

        <div className="modal-foot" style={{ marginTop: 4 }}>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? <span className="spinner" /> : editing ? "Save changes" : "Publish event"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Who registered ---------- */
function Registrations({ event, onClose }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/events/${event.id}/registrations`).then((d) => setList(d.registrations)).catch((err) => setError(err.message));
  }, [event.id]);

  return (
    <Modal title={`Registrations · ${event.title}`} onClose={onClose}>
      {error && <p className="alert alert-error">{error}</p>}
      {!list && !error && <div className="loading-block"><span className="spinner spinner-lg" /></div>}
      {list && list.length === 0 && <p className="muted">No one has registered yet.</p>}
      {list && list.length > 0 && (
        <div className="mini-list">
          {list.map((u) => (
            <div key={u.id}>
              <span className="avatar avatar-sm">{u.full_name.charAt(0).toUpperCase()}</span>
              <div className="grow"><b>{u.full_name}</b><small>{u.email} · {u.phone}</small></div>
              <span className={`badge badge-${u.role}`}>{u.role}</span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

/* ---------- Page ---------- */
export default function AdminEvents() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [when, setWhen] = useState("all");
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(params.get("new") ? {} : null); // {} = new, event = edit
  const [viewing, setViewing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLoading(true);
    api(`/api/events?when=${when}`)
      .then((d) => { setEvents(d.events); setError(""); })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [when]);

  function closeForm() {
    setEditing(null);
    if (params.get("new")) setParams({}, { replace: true });
  }

  function onSaved(ev, wasEdit) {
    setEvents((list) => (wasEdit ? list.map((x) => (x.id === ev.id ? ev : x)) : [ev, ...list]));
    closeForm();
  }

  async function changeStatus(ev, status) {
    try {
      const d = await api(`/api/events/${ev.id}/status`, { method: "PATCH", body: { status } });
      setEvents((list) => list.map((x) => (x.id === ev.id ? { ...x, status } : x)));
      toast(d.message);
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function remove() {
    setBusy(true);
    try {
      const d = await api(`/api/events/${confirm.id}`, { method: "DELETE" });
      setEvents((list) => list.filter((x) => x.id !== confirm.id));
      toast(d.message);
      setConfirm(null);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="toolbar">
        <div className="segmented" style={{ margin: 0, minWidth: 280 }}>
          {["all", "upcoming", "past"].map((w) => (
            <button key={w} className={when === w ? "active" : ""} onClick={() => setWhen(w)}>
              {w[0].toUpperCase() + w.slice(1)}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <button className="btn btn-primary" onClick={() => setEditing({})}>
          <Icon name="plus" size={18} /> New event
        </button>
      </div>

      {error && <p className="alert alert-error">{error}</p>}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>Event</th><th>When</th><th>Where</th><th>Registered</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan="6" className="center" style={{ padding: 40 }}><span className="spinner spinner-lg" /></td></tr>
            )}
            {!loading && events.length === 0 && (
              <tr>
                <td colSpan="6" className="center muted" style={{ padding: 48 }}>
                  No events yet. <button className="btn btn-ghost btn-xs" onClick={() => setEditing({})}>Create the first one</button>
                </td>
              </tr>
            )}
            {!loading && events.map((ev, i) => {
              const info = typeInfo(ev.type);
              const d = splitDate(ev.event_date);
              return (
                <tr key={ev.id} className="table-row-in" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
                  <td>
                    <div className={`cell-user t-${ev.type}`}>
                      <span className="avatar avatar-sm" style={{ background: "var(--type-soft)", color: "var(--type-color)" }}>
                        <Icon name={info.icon} size={16} />
                      </span>
                      <div>
                        <Link to={`/events/${ev.id}`} style={{ color: "var(--text)", fontWeight: 700 }}>{ev.title}</Link>
                        <small style={{ display: "block" }}>{info.label}</small>
                      </div>
                    </div>
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {d.long}<br /><small className="muted">{timeRange(ev)}</small>
                  </td>
                  <td>{ev.venue}<br /><small className="muted">{ev.city}, {ev.district}</small></td>
                  <td>
                    <button className="btn btn-ghost btn-xs" onClick={() => setViewing(ev)}>
                      <Icon name="users" size={14} /> {ev.registered_count}{ev.capacity ? ` / ${ev.capacity}` : ""}
                    </button>
                  </td>
                  <td>
                    <select
                      value={ev.status}
                      onChange={(e) => changeStatus(ev, e.target.value)}
                      aria-label="Status"
                      style={{ minHeight: 34, padding: "4px 34px 4px 10px", fontSize: "0.82rem", width: "auto" }}
                    >
                      <option value="upcoming">{isPast(ev) ? "Upcoming (date passed)" : "Upcoming"}</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </td>
                  <td>
                    <div className="actions">
                      <button className="btn btn-outline btn-xs" onClick={() => setEditing(ev)}>
                        <Icon name="edit" size={14} /> Edit
                      </button>
                      <button className="btn btn-danger btn-xs" onClick={() => setConfirm(ev)} aria-label={`Delete ${ev.title}`}>
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && <EventForm initial={editing} onSaved={onSaved} onClose={closeForm} />}
      {viewing && <Registrations event={viewing} onClose={() => setViewing(null)} />}
      {confirm && (
        <ConfirmDialog
          title="Delete this event?"
          text={`"${confirm.title}" and its ${confirm.registered_count} registration(s) will be removed permanently. To keep the record, mark it cancelled instead.`}
          busy={busy}
          onConfirm={remove}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  );
}
