# the same block on the game title screens
import re as _re
_F='<footer class="site-footer"'
for game,before in (('lorenz','<p class="disclaimer">'),('tolerance',_F),('vector','<footer class="foot">'),('orbit','<footer class="foot">'),('enigma-machine',_F),('chernobyl-reactor-simulator',_F),('apollo-lunar-landing-game',_F)):
  f=S/game/'index.html'
  if not f.exists(): continue
  t=f.read_text()
  t=_re.sub(r'<section class="dexm-signup" data-signup.*?</form></section>','',t,flags=_re.S)
  if before not in t: continue
  if SIGNUP_LIVE: t=t.replace("form-action 'none'","form-action https://buttondown.com")
  f.write_text(t.replace(before,signup(game)+before,1))

# ---------- policies ----------
GH='<a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub\'s privacy statement</a>'
JD='<a href="https://www.jsdelivr.com/terms/privacy-policy">jsDelivr\'s privacy policy</a>'
CF='<a href="https://www.cloudflare.com/privacypolicy/">Cloudflare\'s privacy policy</a>'
ICO='<a href="https://ico.org.uk/make-a-complaint/">ico.org.uk</a>'
ML=f'<a href="mailto:{EMAIL}">{EMAIL}</a>'
doc('privacy','Privacy notice','PRIVACY','How dexmlabs.app handles personal data. No accounts, no ads, no cookies, and only cookieless visit counts from Cloudflare Web Analytics.',f'''
<h2>Who runs this site</h2>
<p>DEXM Labs runs dexmlabs.app and is the controller of any personal data handled through it under the UK GDPR and the Data Protection Act 2018. Write to {ML}.</p>
<h2>The short version</h2>
<p>There are no accounts and no ads, and no cookies are set. The only sign up is an optional email for when a new game comes out. This site counts visits with Cloudflare Web Analytics, which gives totals, not a record of you. Nothing you do in the games is sent to DEXM Labs.</p>
<h2>What stays in your browser</h2>
<p>Games on this site save progress, settings, best scores and streaks in your browser's localStorage, so you can pick up where you left off. Your <a href="../points/">points</a> are kept there too, and so is light or dark mode if you pick one. The site also remembers that you closed the storage notice. This data stays on your device and is never sent to DEXM Labs. See <a href="../cookies/">cookies and storage</a> for the details and how to clear it.</p>
<p>Vector and Orbit store completed run best scores, the selected mode and sound settings in your browser. They do not save unfinished runs. GRID stores the city you are running, and whether its sound is on. No game requires an account.</p>
<h2>Hosting: GitHub Pages</h2>
<p>The site is hosted on GitHub Pages, run by GitHub, Inc. When your browser asks for a page, GitHub receives your IP address and standard request details (such as browser type and the page requested), and may log them for security and to keep the service running. DEXM Labs does not get access to those logs. See {GH}.</p>
<h2>Visit counts: Cloudflare Web Analytics</h2>
<p>This site uses Cloudflare Web Analytics to see how many people visit and which pages they read. When a page loads, a small script from Cloudflare sends it the page address, the site you came from, basic browser details and how long the page took to load. It sets no cookies, does not use local storage and does not fingerprint your device, so it cannot follow you between visits or across sites.</p>
<p>DEXM Labs sees totals: page views, referring sites, country and browser or device type. Cloudflare, Inc. handles the request data, including your IP address, as processor for this site. The lawful basis is legitimate interests: knowing which pages get used so this site can improve them. If your browser or an ad blocker stops the script, the site works the same. See {CF}.</p>
<h2>three.js from jsDelivr</h2>
<p>Lorenz loads the three.js 3D library from the jsDelivr public CDN (cdn.jsdelivr.net). Your browser connects to it directly, so the CDN provider sees your IP address and request details in the normal way, as any website you load files from would. See {JD}.</p>
<h2>New game emails: Buttondown</h2>
<p>If you ask to be emailed when a new game comes out, the form sends your email address straight to Buttondown, which runs the list for this site as its processor. You confirm by email before anything else is sent, and every email has an unsubscribe link. The list is used only to send one email when a new game is out, and the address is never sold or shared for anything else. The lawful basis is your consent, which you can withdraw at any time by unsubscribing or by writing to {ML}. Buttondown's own <a href="https://buttondown.com/legal/privacy">privacy policy</a> covers how it holds the list. The form is a plain web form: no Buttondown script runs on this site.</p>
<h2>If you email this site</h2>
<p>If you write to {ML}, DEXM Labs uses your email address and message only to reply, and deletes them once they are no longer needed for that. The lawful basis is legitimate interests: answering the message you sent.</p>
<h2>Links to other sites</h2>
<p>Some links leave this site. They open only when you choose them, and once you are there the other site's privacy policy applies.</p>
<h2>Transfers outside the UK</h2>
<p>GitHub, jsDelivr, Cloudflare and Buttondown may process request data outside the UK, including in the United States, under their own safeguards.</p>
<h2>Your rights</h2>
<p>You have the right to ask for access to, correction of or deletion of your personal data, and to object to or restrict how it is used. This site holds almost nothing. The main cases are email and the new game list. Write to {ML}. If you are unhappy with how your data has been handled, you can complain to the Information Commissioner's Office at {ICO}.</p>
<h2>Changes</h2>
<p>If the site starts handling data in a new way, this notice and the cookies page are updated first.</p>
''',updated='7 December 2026')
doc('cookies','Cookies &amp; storage','COOKIES AND STORAGE','dexmlabs.app sets no cookies. Games keep progress and settings in your browser\'s localStorage. Here is what is stored and how to clear it.',f'''
<h2>No cookies</h2>
<p>No cookies are set on dexmlabs.app. There are no ad or tracking cookies. The visit counter, Cloudflare Web Analytics, works without cookies or browser storage.</p>
<h2>What is stored in your browser</h2>
<p>The site uses your browser's localStorage. It stays on your device and is not sent to DEXM Labs.</p>
<table><thead><tr><th>Key</th><th>What it does</th><th>How long</th></tr></thead><tbody>
<tr><td><code>lorenz:settings</code></td><td>Lorenz motion and 3D view settings</td><td>Until you clear it</td></tr>
<tr><td><code>lorenz:round:&lt;date&gt;</code></td><td>Your progress in a daily Lorenz round</td><td>The last 7 days are kept</td></tr>
<tr><td><code>lorenz:stats</code></td><td>Lorenz best score and streak</td><td>Until you clear it</td></tr>
<tr><td><code>lorenz:difficulty</code></td><td>Whether you play Lorenz in normal, hard or realistic mode</td><td>Until you clear it</td></tr>
<tr><td><code>lorenz:hard:round:&lt;date&gt;</code></td><td>Your progress in a daily Lorenz hard mode round, with your pins</td><td>The last 7 days are kept</td></tr>
<tr><td><code>lorenz:hard:stats</code></td><td>Lorenz hard mode best score and streak</td><td>Until you clear it</td></tr>
<tr><td><code>lorenz:real:round:&lt;date&gt;</code></td><td>Your progress in a daily Lorenz realistic mode round, with your pins</td><td>The last 7 days are kept</td></tr>
<tr><td><code>lorenz:real:stats</code></td><td>Lorenz realistic mode best score and streak</td><td>Until you clear it</td></tr>
<tr><td><code>lorenz:panels</code></td><td>Which Lorenz panels you've hidden</td><td>Until you clear it</td></tr>
<tr><td><code>tolerance:round:&lt;date&gt;</code></td><td>Your guesses in a daily Tolerance puzzle</td><td>Until you clear it</td></tr>
<tr><td><code>tolerance:stats</code></td><td>Your Tolerance results and streak</td><td>Until you clear it</td></tr>
<tr><td><code>flightpath:stats</code></td><td>Your Flight Path streak, best times and the last 60 days of daily times</td><td>Until you clear it</td></tr>
<tr><td><code>flightpath:seen</code></td><td>Whether you've seen how to play Flight Path</td><td>Until you clear it</td></tr>
<tr><td><code>flightpath:sound</code></td><td>Whether Flight Path sound is on</td><td>Until you clear it</td></tr>
<tr><td><code>flightpath:size</code></td><td>Your Flight Path practice grid size</td><td>Until you clear it</td></tr>
<tr><td><code>vector:settings</code></td><td>Your selected game mode and sound setting</td><td>Until you clear it</td></tr>
<tr><td><code>vector:stats</code></td><td>Completed-run best scores by mode, the most recent daily score and the number of completed runs</td><td>Until you clear it</td></tr>
<tr><td><code>orbit:settings</code></td><td>Your selected game mode and sound setting</td><td>Until you clear it</td></tr>
<tr><td><code>orbit:stats</code></td><td>Completed-run best scores by mode, the most recent daily score and the number of completed runs</td><td>Until you clear it</td></tr>
<tr><td><code>fom:tle:&lt;group&gt;</code></td><td>Satellite orbits downloaded from CelesTrak for What's Flying Over Me, so they are not fetched on every visit. Never your location</td><td>Replaced after six hours</td></tr>
<tr><td><code>forge-shift-v1</code></td><td>FORGE stars, daily result, sound and proving-ground records</td><td>Until you clear it</td></tr>
<tr><td><code>grid:power:v2</code></td><td>The city you are running in GRID: seed, day, policy and trust</td><td>Until you clear it</td></tr>
<tr><td><code>grid:sound</code></td><td>Whether GRID sound is on</td><td>Until you clear it</td></tr>
<tr><td><code>enigma:round:&lt;date&gt;</code></td><td>Your tries at a daily Enigma intercept</td><td>Until you clear it</td></tr>
<tr><td><code>enigma:stats</code></td><td>Your Enigma results and streak</td><td>Until you clear it</td></tr>
<tr><td><code>rbmk:stats</code></td><td>Your RBMK results and streak</td><td>Until you clear it</td></tr>
<tr><td><code>apollo:stats</code></td><td>Your Apollo results and streak</td><td>Until you clear it</td></tr>
<tr><td><code>apollo:reaches</code></td><td>The far landing sites you have marked, your softest touchdown and the furthest you have flown from the start</td><td>Until you clear it</td></tr>
<tr><td><code>booster:stats</code></td><td>Your Booster best scores and landings by level, the last level you picked and whether sound is on</td><td>Until you clear it</td></tr>
<tr><td><code>docking:stats</code></td><td>Your Docking Run best scores and dockings by run, the last run you picked, and whether sound, kill rotation and the keys overlay are on</td><td>Until you clear it</td></tr>
<tr><td><code>glider:stats</code></td><td>Your Glider Thermals best scores and grades by flight, the last flight you picked, the time speed, and whether sound and the autotrim are on</td><td>Until you clear it</td></tr>
<tr><td><code>glider:daily</code></td><td>Your one scored Glider Thermals Daily Drop result for each day</td><td>Until you clear it</td></tr>
<tr><td><code>callsign:collection</code></td><td>Your Callsign Catch cards, logbook, points and XP</td><td>Until you clear it</td></tr>
<tr><td><code>callsign:player</code></td><td>A random Callsign Catch player id, only sent if the optional leaderboard is ever switched on</td><td>Until you clear it</td></tr>
<tr><td><code>callsign:nick</code></td><td>The nickname you chose for the Callsign Catch leaderboard, if any</td><td>Until you clear it</td></tr>
<tr><td><code>sling:stats</code></td><td>Your Sling Load best scores and grades by job, the last job you picked, and whether sound, hover hold and the swing damper are on</td><td>Until you clear it</td></tr>
<tr><td><code>sling:daily</code></td><td>Your one scored Sling Load Daily Drop result for each day</td><td>Until you clear it</td></tr>
<tr><td><code>roadster:stats</code></td><td>Your Roadster Thrusters best scores and grades by level, the last level you picked, and whether sound is on</td><td>Until you clear it</td></tr>
<tr><td><code>roadster:daily</code></td><td>Your one scored Roadster Thrusters Daily Drop result for each day</td><td>Until you clear it</td></tr>
<tr><td><code>rocket:stats</code></td><td>Your Rocket Launch results and streak</td><td>Until you clear it</td></tr>
<tr><td><code>puzzle:stats</code></td><td>Your Today's Puzzle points, streak and history of solved days</td><td>Until you clear it</td></tr>
<tr><td><code>puzzle:nick</code></td><td>The nickname you chose for the Today's Puzzle top 10, if you sent a time</td><td>Until you clear it</td></tr>
<tr><td><code>scaleit:stats</code></td><td>Your Scale It scores, streak and whether sound is on</td><td>Until you clear it</td></tr>
<tr><td><code>voidfoundry:expedition</code></td><td>Your Void Foundry expedition in progress, including the field, machines, research and threats</td><td>Until you clear it</td></tr>
<tr><td><code>voidfoundry:settings</code></td><td>Void Foundry music, effects, visuals, reduced motion and the last choices you made</td><td>Until you clear it</td></tr>
<tr><td><code>voidfoundry:meta</code></td><td>Void Foundry milestones: unlocked reactors, machines, fields, core colours and achievements</td><td>Until you clear it</td></tr>
<tr><td><code>sinkhole:stats</code></td><td>Your Sinkhole best scores by mode, the last mode, city and skin you picked, and whether sound is on</td><td>Until you clear it</td></tr>
<tr><td><code>dexm:storage-note-dismissed</code></td><td>Hides the storage notice once you close it</td><td>Until you clear it</td></tr>
<tr><td><code>dexm:points</code></td><td>Your points: what you earned and spent, shared by every game</td><td>Until you clear it, last 200 lines</td></tr>
<tr><td><code>dexm:theme</code></td><td>Light or dark mode, if you picked one</td><td>Until you clear it</td></tr>
</tbody></table>
<h2>Why there's no consent banner</h2>
