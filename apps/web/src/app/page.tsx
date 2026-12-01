import CoverageStrip from "@/components/CoverageStrip";
import HeroTrace from "@/components/HeroTrace";
import Link from "next/link";

const signals = [
  {
    n: "01",
    title: "Reconstruct the past",
    body: "Move the snapshot cutoff and see precisely what was on record for a target date at that point in time.",
  },
  {
    n: "02",
    title: "Measure every revision",
    body: "Compare successive predictions, preserve missing-run gaps and follow the full forecast path.",
  },
  {
    n: "03",
    title: "Keep evidence in view",
    body: "Every value carries its source release and unit. Stability and observed accuracy stay separate.",
  },
];

export default function Home() {
  return (
    <main className="landing">
      <header className="landing-nav">
        <Link className="brand" href="/">
          <span className="brand-mark">
            <i />
            <i />
            <i />
          </span>
          <span>
            WAVE<span className="brand-light">TRACE</span>
            <small>FORECAST INTELLIGENCE</small>
          </span>
        </Link>
        <nav>
          <a href="#approach">Approach</a>
          <a href="#coverage">Data &amp; coverage</a>
          <Link href="/methodology">Methodology</Link>
        </nav>
        <Link className="nav-cta" href="/observatory">
          Open observatory <span>↗</span>
        </Link>
      </header>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="live-dot" /> SRI LANKA · MARINE FORECAST ARCHIVE
          </div>
          <h1>
            The ocean changes.
            <br />
            <em>So do its forecasts.</em>
          </h1>
          <p>
            Follow marine predictions from one snapshot to the next. Reconstruct
            what a model knew, measure how the forecast moved, and keep
            uncertainty visible.
          </p>
          <div className="hero-actions">
            <Link href="/observatory" className="button-primary">
              Explore the observatory <span>→</span>
            </Link>
            <Link href="/methodology" className="button-text">
              Understand the method <span>↗</span>
            </Link>
          </div>
          <div className="hero-note">
            <span className="note-line" /> SNAPSHOT-DATE RECONSTRUCTION{" "}
            <span className="note-sep">/</span> DAILY RESOLUTION
          </div>
        </div>
        <HeroTrace />
        <div className="hero-index">
          <span>01</span>
          <i /> FORECASTS IN MOTION
        </div>
      </section>
      <CoverageStrip />
      <section className="approach" id="approach">
        <div className="section-intro">
          <span className="micro-label">
            A DIFFERENT WAY TO READ A FORECAST
          </span>
          <h2>
            Every prediction is
            <br />
            part of a sequence.
          </h2>
          <p>
            A forecast is a statement made at a moment in time. WaveTrace puts
            those statements side by side so their evolution is measurable.
          </p>
        </div>
        <div className="approach-list">
          {signals.map((x) => (
            <article key={x.n}>
              <span className="approach-number">{x.n}</span>
              <div>
                <h3>{x.title}</h3>
                <p>{x.body}</p>
              </div>
              <span className="approach-arrow">↗</span>
            </article>
          ))}
        </div>
      </section>
      <section className="quote-band">
        <div className="quote-mark">“</div>
        <blockquote>
          Forecast revisions measure how predictions change. Forecast
          verification measures how predictions compare with an appropriate
          independent reference.
        </blockquote>
        <Link href="/methodology">
          Read the methodology <span>→</span>
        </Link>
      </section>
      <section className="bottom-cta">
        <div>
          <span className="micro-label">A LIVING RECORD OF UNCERTAINTY</span>
          <h2>Step inside the forecast.</h2>
          <p>
            Explore real daily marine forecast snapshots from Sri Lankan fishing
            harbours.
          </p>
        </div>
        <Link className="button-primary" href="/observatory">
          Open the observatory <span>→</span>
        </Link>
      </section>
      <footer className="landing-footer">
        <span>
          WAVETRACE <i>·</i> FORECAST INTELLIGENCE
        </span>
        <span>
          Data:{" "}
          <a href="https://huggingface.co/datasets/tharinduperera/sl-fisheries-weather-daily">
            Sri Lanka Fisheries Weather Daily
          </a>{" "}
          · Open-Meteo / ERA5 &amp; ECMWF · CC BY 4.0
        </span>
        <span>SNAPSHOT DATE ≠ PUBLICATION TIME</span>
      </footer>
    </main>
  );
}
