import Link from "next/link";

export default function Methodology() {
  return (
    <main className="method-page">
      <Link className="method-link" href="/observatory">
        ← Return to the observatory
      </Link>
      <div style={{ marginTop: 34 }}>
        <span className="micro-label">METHODS / VERSION 1.0</span>
        <h1>Read the history behind a forecast.</h1>
        <p>
          WaveTrace separates the time a forecast is for from the time its
          snapshot was recorded. This distinction makes forecast evolution
          measurable without suggesting more timing precision than the source
          provides.
        </p>
      </div>
      <div className="method-block">
        <h2>Snapshot dates</h2>
        <div>
          <p>
            A snapshot is a forecast record associated with a date-formatted
            source identifier. In this dataset, <code>snapshot_id</code> is a
            date. It is used as the archive snapshot date; the source does not
            provide a publication timestamp or exact model initialization time.
          </p>
          <p>
            Historical reconstructions are therefore snapshot-date based. They
            answer which dated snapshot is present in the archive at a cutoff,
            not exactly when a prediction became available during that day.
          </p>
        </div>
      </div>
      <div className="method-block">
        <h2>Target date &amp; lead</h2>
        <div>
          <p>
            The target date is the local calendar date the forecast describes.
            Snapshot-based lead time is computed in whole calendar days:
          </p>
          <p>
            <code>lead days = target date − snapshot date</code>
          </p>
          <p>
            Zero-day forecasts remain available and can be identified. Negative
            lead records are retained with a quality flag and excluded from
            prospective analyses by default. No hourly lead time is inferred.
          </p>
        </div>
      </div>
      <div className="method-block">
        <h2>Successive revisions</h2>
        <div>
          <p>
            Within a harbour, model, target date and variable, available records
            are ordered by snapshot date. Every neighboring pair is retained. A
            revision gap greater than one calendar day is explicitly identified
            as gap-spanning.
          </p>
          <p>
            <code>signed revision = new value − previous value</code>
            <br />
            <code>revision rate = signed revision ÷ snapshot gap days</code>
          </p>
          <p>
            For a historical cutoff, only snapshots on or before that date are
            eligible. Later snapshots cannot revise earlier reconstructed
            states.
          </p>
        </div>
      </div>
      <div className="method-block">
        <h2>Circular direction</h2>
        <div>
          <p>
            Angles are not linear values. Direction changes use the shortest
            signed angular difference:
          </p>
          <p>
            <code>((new − previous + 180) mod 360) − 180</code>
          </p>
          <p>
            The 350° → 10° example is a +20° angular revision. The upstream
            Open-Meteo convention reports wave directions as the direction waves
            come from, clockwise from north. Dominant daily direction is an
            angular summary, not a vector track.
          </p>
        </div>
      </div>
      <div className="method-block">
        <h2>Stability</h2>
        <div>
          <p>
            Revision magnitude describes how much a forecast changes.
            Target-level range, total absolute path, sign reversals and path
            efficiency describe different properties of that revision sequence.
            Sample counts accompany the metric.
          </p>
          <p>
            A stable prediction can still be wrong. The active release has one
            operational model, so between-model agreement and comparative model
            stability are not estimable.
          </p>
        </div>
      </div>
      <div className="method-block">
        <h2>Threshold scenarios</h2>
        <div>
          <p>
            Threshold crossings compare consecutive archived predictions against
            a user-defined value. Crossings are analytical scenario counts. They
            do not represent validated maritime safety categories, observed sea
            state, or harbour accessibility.
          </p>
        </div>
      </div>
      <div className="method-block">
        <h2>Independent verification</h2>
        <div>
          <p>
            <strong>
              Forecast revisions measure how predictions change. Forecast
              verification measures how predictions compare with an appropriate
              independent reference.
            </strong>
          </p>
          <p>
            The current source release contains no matched independent wave
            observations. Therefore MAE, RMSE, bias, correlation and
            threshold-event verification metrics are unavailable. Reanalysis or
            a later forecast snapshot is not presented as independent
            verification.
          </p>
          <p>
            Daily aggregate forecasts cannot establish hourly marine conditions
            or hourly accessibility. A compatible observation import needs
            station coordinates, timestamps, variable semantics, units, quality
            flags and source provenance.
          </p>
        </div>
      </div>
      <div className="method-block">
        <h2>Source &amp; scope</h2>
        <div>
          <p>
            <a
              className="method-link"
              href="https://huggingface.co/datasets/tharinduperera/sl-fisheries-weather-daily"
            >
              Sri Lanka Fisheries Weather Daily
            </a>
            , published by Tharindu Perera; data sourced from Open-Meteo (ERA5
            and ECMWF), declared CC BY 4.0. The current processed release is
            pinned to commit{" "}
            <code>04baf4a936fbae9934d047b77e1c715ed8a195c3</code>.
          </p>
          <p>
            It contains 5,936 operational marine forecast rows, 16 harbour
            sites, 54 snapshot dates, 976 target-date histories and one model.
            Marine reanalysis, recent marine estimates and weather data are
            excluded from the operational forecast workflow.
          </p>
        </div>
      </div>
      <Link className="button-primary" href="/observatory">
        Explore the forecast archive <span>→</span>
      </Link>
    </main>
  );
}
