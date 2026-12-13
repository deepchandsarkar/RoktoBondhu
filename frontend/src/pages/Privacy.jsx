import PageHeader from "../components/PageHeader.jsx";

export default function Privacy() {
  return (
    <>
      <PageHeader
        eyebrow="Privacy"
        title="Privacy Policy"
        text="How RoktoBondhu collects, uses and protects your information."
      />
      <div className="container page page-mid">
        <div className="card form reveal">
          <h2>What we collect</h2>
          <p>
            When you create an account we store your name, email address, phone number and
            account type. Donors also provide blood group, district and city. If you sign in
            with Google, Google shares your name and verified email address with us; we never
            see your Google password.
          </p>
          <h2>How we use it</h2>
          <p>
            Your information is used only to run RoktoBondhu: matching blood seekers with
            donors, showing emergency alerts to matching donors, and managing events.
            We do not sell your data or use it for advertising.
          </p>
          <h2>Who can see your phone number</h2>
          <p>
            A donor's phone number is hidden until they accept a blood request. In an
            emergency request, the seeker's phone number is shown to matching donors so
            they can call immediately. Blocked or unverified accounts never appear in
            donor search.
          </p>
          <h2>Your choices</h2>
          <p>
            Donors can switch their availability off at any time from their profile, which
            removes them from emergency alerts. To delete your account and data, contact us
            and we will remove it.
          </p>
          <h2>Contact</h2>
          <p>Questions about this policy: deepsarker049@gmail.com</p>
        </div>
      </div>
    </>
  );
}
