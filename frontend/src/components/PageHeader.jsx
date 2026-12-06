import Icon from "./Icons.jsx";

// The same header band on every page, so all pages look like one site.
// <PageHeader eyebrow="Donors" title="Find a donor" text="...">{optional search bar etc.}</PageHeader>
export default function PageHeader({ eyebrow, title, text, icon, tone, children }) {
  return (
    <section className={`page-hero${tone === "emergency" ? " page-hero-emergency" : ""}`}>
      <div className="container">
        <div className="page-heading">
          {icon && (
            <div className="page-hero-icon">
              <Icon name={icon} size={24} strokeWidth={2} />
            </div>
          )}
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h1>{title}</h1>
          {text && <p>{text}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}
