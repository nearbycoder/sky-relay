import { github } from './shared'
const link = (file: string, title: string) => `<a href="${github}/blob/main/${file}">${title}</a>`
export const pages: Record<string, [string, string]> = {
  scores: [
    'Share a run',
    `<p>Choose Daily Network, Optimization, Speedrun or Minimalist from the game’s Modes menu. Complete the objective, then choose “Submit score” on the results screen.</p>
 <h3>Post to the community board</h3><p>The button prepares a public GitHub issue containing the challenge, date and score. Review it, add an optional screenshot and submit using your GitHub account. Leave the first two lines intact so the board can read the score.</p>
 <p>Choose “Load community scores” to see self-reported entries from the latest 100 public issues alongside runs on this device. Daily Network resets at midnight UTC. A GitHub account is only needed to post a public result.</p>`,
  ],
  updates: [
    'Flight log',
    `<h3>0.1 · First flight</h3><p>Mica can now travel from the wind farm to the Singularity in one continuous journey. Routes fork at stations, hidden workshops hold permanent upgrades and faster recordings can improve a whole line of couriers.</p>
 <p>Includes eight districts, a spatial editor, infrastructure blueprints, eight modes and offline production. Read the ${link('CHANGELOG.md', 'release notes')}.</p>`,
  ],
  roadmap: [
    'On the horizon',
    `<h3>Flight tuning</h3><p>Collect feedback on camera comfort, early delivery times and the cost of bringing each district online. Broaden hardware and controller testing.</p>
 <h3>More ways to explore</h3><p>Expand the secret workshops, experiment with new machine types and add more ways to specialize a fleet. See the ${link('ROADMAP.md', 'public roadmap')} or <a href="${github}/issues/new/choose">share an idea</a>.</p>`,
  ],
  tech: [
    'Under the hood',
    `<h3>Blood in the browser</h3><p>The <a href="https://blood-lang.org/">Blood</a> core runs through WebAssembly. It handles 120 Hz movement, platform collision, world layout, courier path sampling, production math and save checksums.</p>
 <h3>Made from code</h3><p><a href="https://github.com/anomalyco/bloodshot">Bloodshot</a> builds the original models and renders the opening sequence. The TypeScript browser layer draws the world with Three.js on WebGPU or WebGL 2. Explore the ${link('docs/architecture.md', 'engine guide')}.</p>`,
  ],
  credits: [
    'Credits & licenses',
    `<p>Sky Relay was created by the Sky Relay contributors. Original characters, machines and the rendered trailer opening were built with Bloodshot. The illustrated cover was created with ImageGen. The instrumental score was created with Sound.</p>
 <p>Project code is available under the ${link('LICENSE', 'MIT License')}. Original artwork, audio and films are shared under the ${link('ASSETS.md', 'asset license')}.</p><p>With Three.js, Lucide, Archivo, Plus Jakarta Sans and Barlow Condensed. See ${link('THIRD_PARTY.md', 'third-party credits')} and ${link('docs/art-direction.md', 'art and sound notes')}.</p>`,
  ],
  privacy: [
    'Your saves',
    `<p>The game runs without an account or analytics. Saves and preferences live in this browser. Clearing site storage removes them. Export a file from Saves to keep a separate copy.</p>
 <h3>Optional cloud folder</h3><p>In supporting browsers you can link a fresh file in a synchronized folder. The game updates that file during this session. Import it on a second device to continue. Your chosen storage provider handles syncing.</p>
 <h3>Online services</h3><p>GitHub Pages serves the site. Loading the public board contacts the GitHub API. Only a score you choose to submit becomes a public issue. See <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub’s privacy statement</a>.</p>
 <h3>This website</h3><p>This website counts visitors, page views and clicks on Play. The counter stores nothing in your browser. It keeps the page, the site you came from, your country and your kind of browser and device. The server turns your IP address and full browser name into a code that changes every day, and keeps neither of them.</p>`,
  ],
  help: [
    'Pilot controls',
    `<p>Move with <kbd>WASD</kbd>. Drag or use the arrow keys to turn the camera. Jump with <kbd>Space</kbd> and hold for height. <kbd>R</kbd> returns to the last station and <kbd>Z</kbd> recenters the camera.</p>
 <h3>Build your network</h3><p>Cross a glowing ring to record a route. Spend Energy with <kbd>U</kbd>, assign couriers with <kbd>C</kbd>, and open the map with <kbd>M</kbd>. Press <kbd>N</kbd> for logistics and <kbd>B</kbd> to place infrastructure.</p>
 <p>Use <kbd>Esc</kbd> to find settings, key bindings, saves and other modes. On a controller, use the left stick to move, the right stick to look and A to jump. On touchscreens, use the virtual stick, drag to look and hold the gold arrow to jump.</p>`,
  ],
}
