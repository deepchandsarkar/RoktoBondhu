const STEPS = [
  { title: "Create an account", text: "Sign up as a donor if you want to give blood, or as a seeker if you need it." },
  { title: "Find or request", text: "Search donors by blood group and location, or post a request for your patient." },
  { title: "A donor says yes", text: "Matching donors see the request and accept. Your phone number is shared only then." },
  { title: "Donate and save a life", text: "Meet at the hospital, donate safely, and keep your availability updated." },
];

export default function HowItWorks() {
  return (
    <div className="container page">
      <div className="page-heading">
        <h1>How It Works</h1>
        <p>Four simple steps from request to donation.</p>
      </div>

      <div className="steps">
        {STEPS.map((s, i) => (
          <div className="card step" key={s.title}>
            <span className="step-number">{i + 1}</span>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
