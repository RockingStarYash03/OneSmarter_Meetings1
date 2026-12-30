/** Layout-only fixture: synthetic participant models, no media server or real camera. */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ConnectionQuality } from "livekit-client";
import type { Participant } from "livekit-client";
import { PersonTile } from "../../apps/web/src/features/live/MediaSurfaces";
import "../../apps/web/src/styles.css";
import "../../apps/web/src/live-room.css";

const people = Array.from({ length: 13 }, (_, index) => ({
  identity: "fixture_" + index,
  name: "Demo employee " + (index + 1),
  connectionQuality: ConnectionQuality.Good,
  getTrackPublication: () => undefined,
} as unknown as Participant));

function Fixture() {
  const [presenting, setPresenting] = useState(false);
  return <main className="live-workspace">
    <header className="live-header"><h1>Test-only gallery fixture</h1>
      <button className="button secondary" onClick={() => setPresenting(value => !value)}>{presenting ? "Gallery layout" : "Presentation layout"}</button>
    </header>
    <div className="live-main">
      <div className="live-content no-people">
        <section className="live-stage-panel">
          <div className="live-stage-top"><h2>{people.length} synthetic participants</h2></div>
          <div className={"live-stage " + (presenting ? "presenting" : "")}>
            {presenting && <div className="presentation-tile" style={{aspectRatio: "16 / 9"}}><p style={{color:"#fff"}}>Layout-only presentation preview</p></div>}
            <div className="live-gallery" data-size={people.length}>{people.map((person, index) =>
              <PersonTile key={person.identity} participant={person} local={index === 0} active={index === 1}/>)}
            </div>
          </div>
        </section>
      </div>
    </div>
  </main>;
}

createRoot(document.getElementById("root")!).render(<Fixture/>);
