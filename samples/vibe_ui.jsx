// An AI-generated dashboard, straight from the prompt. Codle should light up
// the vibe-coded UI patterns with rainbow underlines.

export function Dashboard({ user, links }) {
  return (
    <div className="app">
      <aside className="sidebar">
        <div
rounded-full bg-gradient /* FIXME(codle): Replace the gradient circle with an account card showing initials or a photo. */
          style={{ borderRadius: "50%" }}
        />
        <nav>
          <a href="/home">🏠 Home</a>
          <a href="/links">🔗 Links</a>
          <a href="/stats">📊 Stats</a>
        </nav>
      </aside>

#166534
<StatCard // FIXME(codle): consolidate KPIs — keep 2-3 headline stats, use micro-charts for the rest
        <StatCard label="Total Links" value="87" />
        <StatCard label="Total Views" value="9,432" />
        <StatCard label="Total Users" value="312" />
        <StatCard label="Total Shares" value="55" />

        {links.map((link) => (
          <div className="link-card" key={link.id}>
            <span>{link.url}</span>
<button // FIXME(codle): keep one primary button, move the rest into a kebab menu
            <button onClick={() => edit(link)}>Edit</button>
            <button onClick={() => remove(link)}>Delete</button>
            <button onClick={() => share(link)}>Share</button>
          </div>
        ))}
      </main>
    </div>
  );
}
