"""Builds the generated pages of dexmlabs.app into the repo root.

Run from anywhere:  python3 build/gen.py

Writes: index.html, the policy pages (privacy, cookies, terms, disclaimer, contact), 404.html,
robots.txt, sitemap.xml, llms.txt, the IndexNow key file, and the redirect pages under tools/ and
templates/ (those pages moved to https://e13ctr0n1c.github.io/).
Not written here: skywave/, lorenz/, tolerance/, flight-path/, vector/, orbit/, assets/, CNAME, README.md, except the new game signup block in
skywave/index.html and lorenz/index.html, in the section marked data-signup.
Every page carries the Cloudflare Web Analytics beacon (CFWA) once, just before </body>.
skywave/*.html and lorenz/*.html carry it by hand.
"""
from pathlib import Path
import shutil
S=Path(__file__).resolve().parent.parent
EMAIL='hello@dexmlabs.app'
# Buttondown username for the 'new game' email list. While it's the placeholder, the signup form is built but hidden.
BUTTONDOWN_USER='dexmlabs'
SIGNUP_LIVE=BUTTONDOWN_USER!='BUTTONDOWN_USER_TBD'
def signup(where):
  """A plain form that posts to Buttondown in a new tab. No script, no pixel."""
  return (f'<section class="dexm-signup" data-signup aria-labelledby="signup-h-{where}"{"" if SIGNUP_LIVE else " hidden"}>'
    f'<h2 id="signup-h-{where}">Email me when a new game comes out</h2><p>One email when a new game is out. Nothing else.</p>'
    f'<form action="https://buttondown.com/api/emails/embed-subscribe/{BUTTONDOWN_USER}" method="post" target="_blank" rel="noopener">'
    f'<label for="signup-email-{where}">Your email address</label><span class="dexm-signup-row">'
    f'<input type="email" name="email" id="signup-email-{where}" required autocomplete="email" spellcheck="false">'
    f'<button type="submit">Email me</button></span>'
    f'<small>You confirm by email first. Unsubscribe any time. Your address is held by Buttondown, never sold.</small></form></section>')
# IndexNow key (public by design). Search engines fetch <key>.txt to check pings for dexmlabs.app.
INDEXNOW_KEY='deec04819134d490fb0bce54af34ef6d'
# Cloudflare Web Analytics beacon (cookieless), exactly as Cloudflare gave it. The token is public.
CFWA="""<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "d2c23a1c7dbd41168e2a3d54c4a4dc40"}'></script><!-- End Cloudflare Web Analytics -->"""
MARK='<svg viewBox="0 0 32 32" aria-hidden="true"><rect class="frame" x="2.5" y="2.5" width="27" height="27" fill="none" stroke="#d6ff00" stroke-width="3"/><path d="M16 8a8 8 0 1 1 0 16a8 8 0 1 1 0-16z" fill="#d6ff00"/><rect x="6" y="15" width="20" height="2.4" fill="#0a0b09"/><rect x="14.8" y="5" width="2.4" height="5" fill="#0a0b09"/></svg>'
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from shared import THEME_SCRIPT,THEME_HASH,tools,shared_head
from makes_data import MODELS as MK_MODELS, C as MK_C
POL=[('privacy','Privacy'),('cookies','Cookies &amp; storage'),('terms','Terms'),('disclaimer','Disclaimer')]
def head(title,desc,path,r,og='https://dexmlabs.app/assets/og-image.png',ogalt='DEXM Labs'):
  url='https://dexmlabs.app/'+path
  return f'''<!doctype html>
<html lang="en-GB"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<script>{THEME_SCRIPT}</script>
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#0a0b09">
<meta property="og:type" content="website"><meta property="og:site_name" content="DEXM Labs">
<meta property="og:title" content="{title}"><meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}"><meta property="og:image" content="{og}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="{ogalt}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{title}"><meta name="twitter:description" content="{desc}"><meta name="twitter:image" content="{og}">
<link rel="icon" href="{r}assets/favicon.svg" type="image/svg+xml"><link rel="icon" href="{r}assets/favicon-32.png" sizes="32x32" type="image/png"><link rel="apple-touch-icon" href="{r}assets/apple-touch-icon.png">
<link rel="stylesheet" href="{r}assets/site.css">
{shared_head(r)}
<script src="{r}assets/storage-note.js" data-cookies="{r}cookies/" defer></script>
</head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap"><a class="brand" href="{r or './'}">{MARK}<span>DEXM LABS</span></a>{tools(r)}</div></header>
<div class="stripe" aria-hidden="true"></div>
'''
def foot(r, mail=True):
  links=''.join(f'<a href="{r}{p}/">{n}</a>' for p,n in POL)
  mail_html=f'<p><a href="mailto:{EMAIL}">{EMAIL}</a></p>' if mail else ''
  return f'''<footer class="foot"><div class="wrap"><nav aria-label="Policies">{links}</nav><div>{mail_html}<p>&copy; 2026 DEXM Labs</p></div></div></footer>
{CFWA}
</body></html>
'''
def doc(slug,title,label,desc,body,updated='7 October 2026'):
  if slug in ('privacy','cookies','disclaimer','points'): updated='7 December 2026'
  r='../'
  html=head(f'{title} / DEXM Labs',desc,slug+'/',r)+f'''<main id="main" class="doc"><div class="wrap"><article>
<p class="label acid">{label}</p>
<h1>{title}</h1>
<p class="updated">Last updated: {updated}</p>
{body}
</article></div></main>
'''+foot(r)
  (S/slug).mkdir(exist_ok=True);(S/slug/'index.html').write_text(html)


# ---------- homepage ----------
LORENZ_LINE='A daily cipher puzzle on the Lorenz SZ40/42 cipher machine that Bletchley Park called Tunny. Find the settings in the key book, set twelve wheels and decode the tape.'

# Homepage game cards, in sections. Strongest first in each section.
# (slug, thumb, tag, title, blurb, button, status) status: 'live' or 'beta'
GAME_SECTIONS=[
 ('physics','SIMULATORS','Physics &amp; Flight',[
  ('booster-landing-game','booster-landing-game','ROCKETRY','Booster','Land a slim DEXM Labs booster on a ship at sea, or catch a giant stainless one with the tower arms. Throttle, gimbal, grid fins, wind and swell. Fan-made.','Play Booster','live'),
  ('docking-run-game','docking-run-game','SPACE','Docking Run','Dock a crew capsule to a space station by hand, with real thrusters, real orbital mechanics and real docking limits. From 30 m out to a 2 km rendezvous.','Play Docking Run','live'),
  ('helicopter-sling-load-game','helicopter-sling-load-game','HEAVY LIFT','Sling Load','Fly a heavy lift helicopter with a load swinging on a rope. Set crates on the mark, an AC unit on a roof, a bridge on its piers, and put out a fire. A new job every day.','Play Sling Load','live'),
  ('apollo-lunar-landing-game','apollo-lunar-landing-game','SPACE','Apollo',"Fly the last 200 metres of an Apollo landing with real lunar gravity and a fuel gauge that won't wait. A new site every day.",'Play Apollo','live'),
  ('glider-thermals-game','glider-thermals-game','SOARING','Glider Thermals','Fly a sailplane with no engine on a summer evening. Circle in thermals with the birds, soar a ridge, climb in mountain wave and land out safely. A new task every day.','Play Glider Thermals','live')]),
 ('daily','ONE A DAY','Daily Puzzles',[
  ('skywave','skywave','HF RADIO','Skywave','A daily ham radio puzzle. Read the sun, pick the band and bounce your signal off the ionosphere to reach ten stations before the day runs out.','Play Skywave','live'),
  ('lorenz','lorenz','CIPHER','Lorenz',LORENZ_LINE,'Play Lorenz','live'),
  ('enigma-machine','enigma','CIPHER','Enigma','A working Enigma I simulator and a daily intercept. Set the rotors from the key sheet, find the smudged cable and read the message.','Play Enigma','live'),
  ('tolerance','tolerance','ENGINEERING','Tolerance','A daily engineering puzzle. One mechanism, six guesses at the output, and each one comes back higher, lower or within 5%.','Play Tolerance','live'),
  ('flight-path','flight-path','PATH PUZZLE','Flight Path','Fly one path through every square of the radar, past each numbered beacon in order. One answer, a new grid every day, harder by the weekend.','Play Flight Path','live')]),
 ('labs','WORK IN PROGRESS','Labs / Beta',[
  ('repurposed','repurposed','PUZZLE','Repurposed','A first person puzzle game in a facility that would rather you stayed put. Take over arms, drones, a crane and a wall climbing spider bot to get through. Two facilities so far.','See Repurposed','beta'),
  ('missions/mmx','mission-replays','MISSION REPLAYS','Mission Replays','Real space missions on a time slider. First up is MMX, the Japanese trip to the Mars moon Phobos and back, with real dates and the planned steps marked.','See the MMX replay','beta'),
  (None,None,None,'Next game','In development. Nothing to see yet.',None,'sealed')]),
 ('other','ODDS AND ENDS','Other',[
  ('callsign-catch','callsign-catch','PLANE SPOTTING','Callsign Catch',"Spot a plane on a tracker or overhead and type its callsign. If it's flying right now you catch its card. Rare jumbos, legendary one offs and a wanted plane every day.",'Play Callsign Catch','live'),
  ('vector','vector','AIR TRAFFIC CONTROL','Vector','An endless air traffic control game. Route arrivals, sequence the runway and keep aircraft safely separated as your sector gets busier.','Play Vector','live'),
  ('orbit','orbit','ORBITAL FLIGHT','Orbit','Fly an orbital tug. Shape your trajectory, match target orbits and deploy satellites before your propellant runs out.','Play Orbit','live'),
  ('flying-over-me','flying-over-me','LIVE SKY',"What's Flying Over Me?",'Tap once and see the planes above you right now on a green radar scope, with the satellites passing over and the next time you can spot the ISS.',"See what's overhead",'live'),
  ('chernobyl-reactor-simulator','chernobyl-reactor-simulator','REACTOR','RBMK','A simplified RBMK-1000 control desk. Hold power through a xenon pit or run the rundown test, and know when to press AZ-5.','Play RBMK','live')])]
# Home page cards only. Eight games, plus Skywave and What's Flying Over Me, which stay put.
# Every other entry above remains a live page. A rebuild must not put its card back here.
HOME_SLUGS={
 'apollo-lunar-landing-game', # Apollo
 'booster-landing-game',      # Booster Catch, the booster landing game (Ship Catch is a mode in it)
 'callsign-catch',            # Callsign Catch
 'lorenz',                    # Lorenz
 'orbit',                     # Orbit
 'vector',                    # Air Traffic Control (the card title is Vector)
 'missions/mmx',              # Mission Replay
 'repurposed',                # Repurposed, the public page, not the hidden play-test build
 'skywave',
 'flying-over-me',
}
def on_home(g):
  return g[0] in HOME_SLUGS
GAMES=[g for _,_,_,gs in GAME_SECTIONS for g in gs if on_home(g)]
LIVE=len(GAMES)
def game_card(g):
  slug,thumb,tag,title,blurb,btn,status=g
  if status=='sealed':
    return f'''<article class="card sealed">
<div class="plate-head"><span class="label status"><span class="dot off" aria-hidden="true"></span>IN DEVELOPMENT</span></div>
<div class="thumb" aria-hidden="true"><span>SEALED</span></div>
<div class="card-body"><h3>{title}</h3><p>{blurb}</p></div>
</article>
'''
  st='<span class="label acid status" style="border:2px solid var(--acid);padding:3px 8px;letter-spacing:.16em">BETA</span>' if status=='beta' else '<span class="label acid status"><span class="dot" aria-hidden="true"></span>LIVE</span>'
  return f'''<article class="card">
<div class="plate-head">{st}<span class="label">{tag}</span></div>
<a class="thumb" href="{slug}/" tabindex="-1" aria-hidden="true"><img src="assets/{thumb}-thumb.webp" width="480" height="300" alt="" loading="lazy" decoding="async"></a>
<div class="card-body"><h3>{title}</h3><p>{blurb}</p><a class="btn" href="{slug}/">{btn}</a></div>
</article>
'''
CHEV='<svg class="sec-chev" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square"/></svg>'
def games_html():
  # Each category is a button and a grid. The page ships them open, so with no JS nothing is hidden.
  # assets/games-collapse.js closes them on load and opens the one named in the URL hash.
  out=[]
  for sid,label,name,gs in GAME_SECTIONS:
    shown=[g for g in gs if on_home(g)]
    if not shown: continue
    n=len(shown)
    out.append(f'''<div class="game-sec" id="games-{sid}" role="group" aria-labelledby="games-{sid}-h">
<h3 class="sec-title"><button type="button" class="sec-toggle" id="games-{sid}-h" aria-expanded="true" aria-controls="games-{sid}-grid"><span class="sec-text"><span class="label acid">{label}</span><span class="sec-h">{name}</span></span><span class="label sec-count">{n} {'GAME' if n==1 else 'GAMES'}</span>{CHEV}</button></h3>
<div class="grid" id="games-{sid}-grid">
'''+''.join(game_card(g) for g in shown)+'</div>\n</div>\n')
  return ''.join(out)
GAMES_HTML=games_html()
import json as _json
SHOW=[('callsign-catch','Callsign Catch'),('apollo-lunar-landing-game','Apollo'),('repurposed','Repurposed')]
GAMES_LD=_json.dumps({"@context":"https://schema.org","@type":"ItemList","@id":"https://dexmlabs.app/#games","name":"DEXM Labs","itemListOrder":"https://schema.org/ItemListOrderAscending","numberOfItems":len(SHOW),"itemListElement":[{"@type":"ListItem","position":i+1,"name":n,"url":f"https://dexmlabs.app/{s}/"} for i,(s,n) in enumerate(SHOW)]},separators=(',',':'))
def gate_card(slug, name, lead=False):
  cls='gate-lead' if lead else 'gate-card'
  return f'''<a class="{cls}" href="{slug}/"><img src="assets/{slug}-thumb.webp" width="960" height="600" alt=""><span class="gate-name">{name}</span></a>'''
home=head('DEXM Labs','DEXM Labs','','').replace('</head>','<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","@id":"https://dexmlabs.app/#site","url":"https://dexmlabs.app/","name":"DEXM Labs","inLanguage":"en-GB"}</script>\n<script type="application/ld+json">'+GAMES_LD+'</script>\n</head>',1)+f'''<main id="main">
<section class="gate" aria-label="DEXM Labs"><div class="wrap">
{gate_card(*SHOW[0], True)}
<div class="gate-row">
{gate_card(*SHOW[1])}
{gate_card(*SHOW[2])}
</div>
</div></section>
</main>
'''+foot('', mail=False)
(S/'index.html').write_text(home)