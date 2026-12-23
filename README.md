# Mana Brawl

Open `index.html` in a browser to play. Standard Play supports best-of-three, best-of-five, single-round and endless matches with each fighter's original kit. Talents and purchasable power upgrades are available in Party Draft and Roguelike progression. Story Mode is a six-chapter campaign: you are the Broker, and every boss you beat signs a contract and becomes playable. Each boss has three star goals and works at any difficulty.

### Other Modes

- Quick Fight and Training with a configurable dummy, hitbox display and practice goals.
- Party Draft with talents, the round shop and surprise arena twists mid-fight.
- Roguelike with three lives and ten stages, including elites and bosses, and talent or relic rewards after every win.
- Boss Rush: five bosses in their home arenas, with a reward after each one.
- Survival: changing arenas, a boss every fifth wave and a reward every third.
- Daily Challenge: a new matchup, arena, modifier and goal each day, with streaks.
- Tag Team with three fighters per side, where tagging in pushes a nearby enemy back, and a four-fighter Tournament bracket.
- Online Private Room with direct browser-to-browser controls and arena streaming.

Achievements and fighter mastery are saved in your browser. Mastery levels and Story stars unlock cosmetic tints. Challenge results show the route, earned powers, and remaining lives. Tag Team displays the active fighter and reserve health, and match highlights can be paused, scrubbed, and played at different speeds.

### Controls

| Action | Player 1 | Player 2 |
| --- | --- | --- |
| Move | A / D | Left / Right |
| Jump / Drop | W / S | Up / Down |
| Abilities | F / G | K / L |
| Ultimate | R | O |

Double-tap either movement direction to dodge. In Tag Team, hold Down and both ability keys to switch to the next surviving fighter. The same actions work on a gamepad.

Press Escape or gamepad Start to pause and view the move list. Open Settings from the title screen or pause menu to change controls, audio, and visual preferences.

### Online private rooms

1. Both players open Other Modes and choose Online Private Room.
2. The host chooses Create Room, then shares the six-character code shown in the lobby.
3. The guest enters the code and chooses Join Room. Both players can see when the room fills and select their fighters.
4. The host selects the arena and timer, then starts the fight once both players are connected.

The guest uses Player 1 controls on their own device. Rooms use the game's Node.js server to exchange connection details and WebRTC for direct gameplay. Some network configurations require a relay service for internet play.

### Hosting on Render

Create a Node Web Service connected to the repository's main branch. Use `npm run build` as the Build Command and `npm start` as the Start Command. The server uses Render's assigned port. Online rooms require this server. Other modes can also be played from a static site.

For local play with room support, run `npm start` and open http://localhost:10000.

### Development

- `npm run build` refreshes asset URLs with content-based version numbers. Run this after editing JavaScript or CSS, before publishing.
- `npm test` runs gameplay regression tests using Node.js.
- `npm run simulate` plays every fighter against every other with AI on both sides, then lists win rates and any crashes. Use it after changing abilities or AI. Fighters that rely on single aimed shots (such as Sniper) score lower here than in human hands.
- `npm run check` verifies that the asset versions are up to date.
- Story chapters, boss order and dialogue are plain text at the top of `js/story.js`.
- Run `npm install` and `npx playwright install chromium` once, then `npm run test:browser` to run the headless browser smoke test. Set `MANABRAWL_TEST_ONLINE=1` in the environment to include a two-browser WebRTC room test.

## How to Host on GitHub Pages

1.  **Upload Files**: Upload all the files in this folder to a GitHub repository.
2.  **Settings**: Go to the repository **Settings**.
3.  **Pages**: On the left sidebar, click **Pages**.
4.  **Source**: Under **Build and deployment**, select **Main** (or **Master**) branch and `/ (root)` folder.
5.  **Save**: Click **Save**.
6.  **Wait**: Wait a minute or two, and GitHub will give you a link to your live game!

## Troubleshooting
-   If the game doesn't load immediately, refresh the page.
-   The game uses relative paths, so it should work automatically.
