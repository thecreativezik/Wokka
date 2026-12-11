/** An honest page for an area whose data doesn't exist yet: what it will show and what it needs. */
export function NotYet(props: {
  title: string;
  desc: string;
  needs: string;
  sections: [string, string][];
}) {
  return (
    <main className="pg">
      <div className="pg-head">
        <div>
          <h1>{props.title}</h1>
          <p>{props.desc}</p>
        </div>
      </div>
      <section className="card notyet" aria-label="Status">
        <div className="card-body">
          <span className="badge t-gray">Not connected yet</span>
          <p>{props.needs}</p>
        </div>
      </section>
      <div className="notyet-grid">
        {props.sections.map(([title, text]) => (
          <section className="card" key={title} aria-label={title}>
            <header>
              <h2>{title}</h2>
            </header>
            <p className="empty">{text}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
