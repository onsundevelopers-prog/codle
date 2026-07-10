// An AI-generated dashboard, straight from the prompt. Codle should light up
// the vibe-coded UI patterns with rainbow underlines.

export function Dashboard({ user, links }) {
  return (
    <div className="app">
      <aside className="sidebar">
        <div
          className="avatar rounded-full bg-gradient-to-br from-pink-500 to-violet-500"
          style={{ borderRadius: "50%" }}
        />
        <nav>
          <a href="/home">🏠 Home</a>
          <a href="/links">🔗 Links</a>
          <a href="/stats">📊 Stats</a>
        </nav>
      </aside>

      <main style={{ color: "#ff00ff", background: "#39ff14" }}>
        <StatCard label="Total Clicks" value="1,204" />
        <StatCard label="Total Links" value="87" />
        <StatCard label="Total Views" value="9,432" />
        <StatCard label="Total Users" value="312" />
        <StatCard label="Total Shares" value="55" />

        {links.map((link) => (
          <div className="link-card" key={link.id}>
            <span>{link.url}</span>
            <button onClick={() => copy(link)}>Copy</button>
            <button onClick={() => edit(link)}>Edit</button>
            <button onClick={() => remove(link)}>Delete</button>
            <button onClick={() => share(link)}>Share</button>
          </div>
        ))}
      </main>
    </div>
  );
}
