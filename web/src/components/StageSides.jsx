// Story panel beside the desktop window, in the manner of swypr's desktop-left: a big statement
// and faded ghost cards built from Mise's real data. Decorative only.
export default function StageSides() {
  return (
    <aside className="stage-side" aria-hidden="true">
      <p className="stage-eyebrow">Mise, for chicken shops</p>
      <h2 className="stage-statement">
        5 items. 1 message. <em>every morning.</em>
      </h2>
      <p className="stage-note">Wings, oil, chips, buns, boxes. What to order, how much, and from whom.</p>

      <div className="ghost-stack">
        <div className="ghost-card ghost-a">
          <span className="ghost-tag">Tonight</span>
          <strong>Ipswich v Aston Villa, 5:30pm</strong>
          <span>Wings and boxes +30%</span>
        </div>
        <div className="ghost-card ghost-b">
          <span className="ghost-tag">Found live by Parallel</span>
          <strong>JJ Foodservice wings £17.99</strong>
          <span>Delivered, per case</span>
        </div>
        <div className="ghost-card ghost-c">
          <span className="ghost-tag">Weather</span>
          <strong>Rain from 5pm</strong>
          <span>Everything +10%</span>
        </div>
        <div className="ghost-card ghost-d">
          <span className="ghost-tag">Group buy</span>
          <strong>Dave's Chicken joined the wings pool</strong>
          <span>3 cases, price drops for everyone</span>
        </div>
      </div>
    </aside>
  );
}
