export default function About() {
  return (
    <div className="about-page">

      <section className="about-hero container">

        {/* Left Content */}
        <div className="about-content">
          <span className="about-eyebrow">
            OUR STORY · OUR MISSION
          </span>

          <h1>
            Together, we can
            make every drop
            <span> count.</span>
          </h1>

          <p className="about-description">
            RoktoBondhu connects blood donors with people
            who need help. We believe finding a willing blood
            donor should never depend on luck or endless
            phone calls.
          </p>

          <p className="about-description">
            Our mission is to build a community where
            helping someone becomes easier, faster,
            and more accessible.
          </p>

          <a href="/find-donors" className="about-button">
            Find a donor <span>→</span>
          </a>

          <div className="about-footer-text">
            EVERY DONATION MATTERS · EVERY LIFE COUNTS
          </div>
        </div>

        {/* Right Image */}
        <div className="about-visual">
          <div className="about-image-wrapper">
            <img
              src="https://images.unsplash.com/photo-1531206715517-5c0ba140b2b8?w=1000"
              alt="Community volunteers working together"
            />
          </div>

          <div className="about-image-label">
            <span className="about-label-dot"></span>
            Together for humanity
          </div>
        </div>

      </section>

      {/* Mission Section */}
      <section className="about-mission container">

        <div className="about-mission-card">
          <span>01</span>
          <h3>Connect</h3>
          <p>
            Helping seekers find available blood donors
            based on blood group and location.
          </p>
        </div>

        <div className="about-mission-card">
          <span>02</span>
          <h3>Support</h3>
          <p>
            Making it easier for donors to receive and
            respond to blood donation requests.
          </p>
        </div>

        <div className="about-mission-card">
          <span>03</span>
          <h3>Protect</h3>
          <p>
            Keeping donor contact information private
            until a request is accepted.
          </p>
        </div>

      </section>

      {/* Disclaimer */}
      <section className="about-disclaimer container">
        <p>
          RoktoBondhu is a community connection platform,
          not a medical service. Always donate and receive
          blood through a licensed hospital or blood bank.
        </p>
      </section>

    </div>
  );
}